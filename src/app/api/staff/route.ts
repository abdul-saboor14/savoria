import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AssignableRole = "user" | "menu_editor" | "waiter";

function errorResponse(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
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

function roleLabel(role: AssignableRole): string {
  switch (role) {
    case "menu_editor":
      return "Menu Editor";
    case "waiter":
      return "Waiter";
    default:
      return "Customer";
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return "Unknown error";
}

// =====================================================
// GET — LIST RESTAURANT STAFF
// =====================================================
//
// Main Admin only.
//
// Returns:
// - Main Administrators
// - Menu Editors
// - Waiters
//
// Customer accounts are not included in the staff list.
// An administrator can assign a staff role using the
// customer's registered email address.
// =====================================================

export async function GET() {
  try {
    const session = await getAdminSession();

    if (!session) {
      return errorResponse(
        "Main Administrator access required.",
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
          WHEN 'waiter' THEN 2
          ELSE 3
        END,
        created_at DESC
    `);

    const staff = result.rows;

    return NextResponse.json(
      {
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
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Staff retrieval failed:",
      error
    );

    return errorResponse(
      "Unable to retrieve staff accounts.",
      500
    );
  }
}

// =====================================================
// PATCH — ASSIGN OR CHANGE STAFF ROLE
// =====================================================
//
// Main Admin only.
//
// Supported changes:
//
// Customer -> Menu Editor
// Customer -> Waiter
//
// Menu Editor -> Waiter
// Waiter -> Menu Editor
//
// Menu Editor -> Customer
// Waiter -> Customer
//
// Administrator accounts are protected.
//
// A registered account is required before assigning
// a staff role.
// =====================================================

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return errorResponse(
        "Main Administrator access required.",
        403
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "Invalid JSON request.",
        400
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return errorResponse(
        "Invalid staff update request.",
        400
      );
    }

    const input = body as Record<string, unknown>;

    const email = input.email;
    const nextRole = input.role;

    // ---------------------------------------------
    // VALIDATE ACCOUNT EMAIL
    // ---------------------------------------------

    if (
      typeof email !== "string" ||
      email.trim().length < 3 ||
      email.trim().length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        email.trim()
      )
    ) {
      return errorResponse(
        "A valid registered account email is required.",
        400
      );
    }

    // ---------------------------------------------
    // VALIDATE ASSIGNABLE ROLE
    // ---------------------------------------------

    if (!isAssignableRole(nextRole)) {
      return errorResponse(
        "Only Customer, Menu Editor, and Waiter roles can be assigned here.",
        400
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    // ---------------------------------------------
    // FIND EXISTING USER
    // ---------------------------------------------

    const userResult = await db.execute(sql`
      SELECT
        id,
        name,
        email,
        role

      FROM "user"

      WHERE LOWER(email) = ${cleanEmail}

      LIMIT 1
    `);

    if (userResult.rows.length === 0) {
      return errorResponse(
        "No Savoria account exists with this email. The person must register before you can assign a staff role.",
        404
      );
    }

    const target = userResult.rows[0];

    const targetId = String(target.id);

    // ---------------------------------------------
    // PROTECT CURRENT ADMINISTRATOR
    // ---------------------------------------------

    if (targetId === session.user.id) {
      return errorResponse(
        "You cannot modify your own administrator role.",
        403
      );
    }

    // ---------------------------------------------
    // PROTECT ALL ADMINISTRATOR ACCOUNTS
    // ---------------------------------------------

    const currentRole =
      target.role ?? "user";

    if (
      currentRole !== "user" &&
      currentRole !== "menu_editor" &&
      currentRole !== "waiter"
    ) {
      return errorResponse(
        "This account has a protected role and cannot be modified here.",
        403
      );
    }

    // ---------------------------------------------
    // NO CHANGE REQUIRED
    // ---------------------------------------------

    if (currentRole === nextRole) {
      return NextResponse.json({
        message:
          "This account already has the selected role.",

        user: {
          id: targetId,
          name: target.name,
          email: target.email,
          role: currentRole,
        },
      });
    }

    // ---------------------------------------------
    // CHANGE ROLE USING BETTER AUTH
    // ---------------------------------------------
    //
    // Better Auth enforces its own role-management
    // permissions.
    //
    // Only an authenticated Main Admin can reach
    // this operation.
    // ---------------------------------------------

    await auth.api.setRole({
      body: {
        userId: targetId,
        role: nextRole,
      },

      headers: await headers(),
    });

    // ---------------------------------------------
    // REVOKE THE TARGET USER'S ACTIVE SESSIONS
    // ---------------------------------------------
    //
    // A user must sign in again after a role change.
    //
    // If revocation fails, the API reports that the
    // role may already have changed. It must not
    // falsely report a complete success.
    // ---------------------------------------------

    try {
      await auth.api.revokeUserSessions({
        body: {
          userId: targetId,
        },

        headers: await headers(),
      });
    } catch (revokeError) {
      console.error(
        "Staff role changed but session revocation failed:",
        revokeError
      );

      return NextResponse.json(
        {
          error:
            "The staff role was updated, but existing sessions could not be revoked. Review this account before continuing.",

          roleChanged: true,
        },
        {
          status: 500,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // ---------------------------------------------
    // RETURN SUCCESS
    // ---------------------------------------------

    const roleName = roleLabel(nextRole);

    return NextResponse.json(
      {
        message:
          nextRole === "user"
            ? "Staff access removed successfully. The account is now a Customer."
            : `${roleName} role assigned successfully.`,

        user: {
          id: targetId,
          name: target.name,
          email: target.email,
          role: nextRole,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Staff role update failed:",
      getErrorMessage(error),
      error
    );

    return errorResponse(
      "Unable to update the staff member's role.",
      500
    );
  }
}