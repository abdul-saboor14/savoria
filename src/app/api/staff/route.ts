import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AssignableRole = "user" | "menu_editor" | "waiter";
type StaffRole = "menu_editor" | "waiter";
type StaffAction = "suspend" | "reactivate";

function respond(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

async function getAdminSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session || session.user.role !== "admin") {
    return null;
  }

  return session;
}

function isAssignableRole(
  value: unknown
): value is AssignableRole {
  return (
    value === "user" ||
    value === "menu_editor" ||
    value === "waiter"
  );
}

function isStaffRole(value: unknown): value is StaffRole {
  return value === "menu_editor" || value === "waiter";
}

function isStaffAction(
  value: unknown
): value is StaffAction {
  return value === "suspend" || value === "reactivate";
}

async function findAccountByEmail(email: string) {
  const result = await db.execute(sql`
    SELECT
      id,
      name,
      email,
      role,
      banned
    FROM "user"
    WHERE LOWER(email) = ${email}
    LIMIT 1
  `);

  return result.rows[0] ?? null;
}

async function findAccountById(id: string) {
  const result = await db.execute(sql`
    SELECT
      id,
      name,
      email,
      role,
      banned
    FROM "user"
    WHERE id = ${id}
    LIMIT 1
  `);

  return result.rows[0] ?? null;
}

// =====================================================
// GET — STAFF DIRECTORY
// =====================================================

export async function GET() {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return respond(
        { error: "Main Administrator access required." },
        403
      );
    }

    const result = await db.execute(sql`
      SELECT
        id,
        name,
        email,
        role,
        email_verified,
        banned,
        ban_reason,
        created_at
      FROM "user"
      WHERE role IN (
        'admin',
        'menu_editor',
        'waiter'
      )
      ORDER BY
        CASE role
          WHEN 'admin' THEN 0
          WHEN 'menu_editor' THEN 1
          ELSE 2
        END,
        created_at DESC
    `);

    const staff = result.rows;

    return respond({
      staff,
      statistics: {
        total: staff.length,
        admins: staff.filter(
          (person) => person.role === "admin"
        ).length,
        editors: staff.filter(
          (person) => person.role === "menu_editor"
        ).length,
        waiters: staff.filter(
          (person) => person.role === "waiter"
        ).length,
        suspended: staff.filter(
          (person) => person.banned === true
        ).length,
      },
    });
  } catch {
    console.error("Staff directory retrieval failed.");

    return respond(
      { error: "Unable to retrieve staff accounts." },
      500
    );
  }
}

// =====================================================
// PATCH — CHANGE STAFF ROLE
// =====================================================
//
// Compatible with the existing Staff Management UI.
//
// Main Admin only.
// Administrator accounts cannot be modified.
//
// Supported:
// menu_editor -> waiter
// waiter -> menu_editor
// staff -> user (existing removal behaviour)
// =====================================================

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return respond(
        { error: "Main Administrator access required." },
        403
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return respond(
        { error: "Invalid JSON request." },
        400
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return respond(
        { error: "Invalid request." },
        400
      );
    }

    const input = body as Record<string, unknown>;

    if (
      typeof input.email !== "string" ||
      input.email.trim().length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        input.email.trim()
      )
    ) {
      return respond(
        { error: "Valid account email required." },
        400
      );
    }

    if (!isAssignableRole(input.role)) {
      return respond(
        { error: "Invalid staff role." },
        400
      );
    }

    const email = input.email.trim().toLowerCase();
    const nextRole = input.role;

    const target = await findAccountByEmail(email);

    if (!target) {
      return respond(
        { error: "Account not found." },
        404
      );
    }

    const userId = String(target.id);
    const currentRole = target.role ?? "user";

    if (
      userId === admin.user.id ||
      currentRole === "admin"
    ) {
      return respond(
        { error: "Administrator accounts are protected." },
        403
      );
    }

    if (!isAssignableRole(currentRole)) {
      return respond(
        { error: "This account has a protected role." },
        403
      );
    }

    if (currentRole === nextRole) {
      return respond({
        message: "Account already has this role.",
      });
    }

    await auth.api.setRole({
      body: {
        userId,
        role: nextRole,
      },
      headers: await headers(),
    });

    try {
      await auth.api.revokeUserSessions({
        body: { userId },
        headers: await headers(),
      });
    } catch {
      console.error("Role changed; session revocation failed.");

      return respond(
        {
          error:
            "The role changed, but session revocation failed. Review the account immediately.",
          roleChanged: true,
        },
        500
      );
    }

    return respond({
      message:
        nextRole === "user"
          ? "Staff role removed. Account converted to Customer."
          : "Staff role updated successfully.",
    });
  } catch {
    console.error("Staff role update failed.");

    return respond(
      { error: "Unable to update staff role." },
      500
    );
  }
}

// =====================================================
// POST — SUSPEND OR REACTIVATE STAFF
// =====================================================
//
// Body:
// {
//   "userId": "...",
//   "action": "suspend" | "reactivate"
// }
//
// Only Main Admin may perform this action.
//
// Suspended users cannot sign in.
// Better Auth revokes their current sessions.
//
// No permanent account deletion occurs.
// =====================================================

export async function POST(request: NextRequest) {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return respond(
        { error: "Main Administrator access required." },
        403
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return respond(
        { error: "Invalid JSON request." },
        400
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return respond(
        { error: "Invalid request." },
        400
      );
    }

    const input = body as Record<string, unknown>;

    if (
      typeof input.userId !== "string" ||
      !input.userId.trim() ||
      input.userId.length > 256
    ) {
      return respond(
        { error: "Valid staff ID required." },
        400
      );
    }

    if (!isStaffAction(input.action)) {
      return respond(
        { error: "Invalid account action." },
        400
      );
    }

    const userId = input.userId;
    const action = input.action;

    const target = await findAccountById(userId);

    if (!target) {
      return respond(
        { error: "Staff account not found." },
        404
      );
    }

    // Protect the Main Admin and all administrator
    // accounts from suspension via this endpoint.

    if (
      userId === admin.user.id ||
      !isStaffRole(target.role)
    ) {
      return respond(
        { error: "This account cannot be modified." },
        403
      );
    }

    const alreadySuspended = target.banned === true;

    if (action === "suspend") {
      if (alreadySuspended) {
        return respond({
          message: "Staff account is already suspended.",
        });
      }

      await auth.api.banUser({
        body: {
          userId,
          banReason: "Suspended by Main Administrator",
        },
        headers: await headers(),
      });

      return respond({
        message:
          "Staff account suspended. Existing sessions have been revoked.",
      });
    }

    if (!alreadySuspended) {
      return respond({
        message: "Staff account is already active.",
      });
    }

    await auth.api.unbanUser({
      body: { userId },
      headers: await headers(),
    });

    return respond({
      message:
        "Staff account reactivated successfully.",
    });
  } catch {
    console.error("Staff account status update failed.");

    return respond(
      {
        error:
          "Unable to change staff account status.",
      },
      500
    );
  }
}