import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(
  data: Record<string, unknown>,
  status: number
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

function validPassword(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 12 &&
    value.length <= 128
  );
}

async function getAdmin() {
  const requestHeaders = await headers();

  const session = await auth.api.getSession({
    headers: requestHeaders,
  });

  return {
    requestHeaders,
    session,
  };
}

// ==================================================
// PATCH — MAIN ADMIN CHANGES OWN PASSWORD
// ==================================================

export async function PATCH(request: NextRequest) {
  const { requestHeaders, session } = await getAdmin();

  if (!session) {
    return reply(
      { error: "Authentication required." },
      401
    );
  }

  if (session.user.role !== "admin") {
    return reply(
      { error: "Main Admin access required." },
      403
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return reply(
      { error: "Invalid request." },
      400
    );
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return reply(
      { error: "Invalid request data." },
      400
    );
  }

  const data = body as Record<string, unknown>;

  const currentPassword = data.currentPassword;
  const newPassword = data.newPassword;

  if (
    typeof currentPassword !== "string" ||
    currentPassword.length === 0
  ) {
    return reply(
      { error: "Current password is required." },
      400
    );
  }

  if (!validPassword(newPassword)) {
    return reply(
      {
        error:
          "New password must contain 12–128 characters.",
      },
      400
    );
  }

  if (currentPassword === newPassword) {
    return reply(
      {
        error:
          "New password must differ from the current password.",
      },
      400
    );
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      },
      headers: requestHeaders,
    });

    return reply(
      {
        message:
          "Administrator password changed successfully. Other active sessions have been revoked.",
      },
      200
    );
  } catch (error) {
    console.error(
      "Administrator password change failed:",
      error instanceof Error ? error.name : "Unknown error"
    );

    return reply(
      {
        error:
          "Password change failed. Check your current password and try again.",
      },
      400
    );
  }
}

// ==================================================
// POST — MAIN ADMIN RESETS STAFF PASSWORD
// ==================================================

export async function POST(request: NextRequest) {
  const { requestHeaders, session } = await getAdmin();

  if (!session) {
    return reply(
      { error: "Authentication required." },
      401
    );
  }

  if (session.user.role !== "admin") {
    return reply(
      { error: "Main Admin access required." },
      403
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return reply(
      { error: "Invalid request." },
      400
    );
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return reply(
      { error: "Invalid request data." },
      400
    );
  }

  const data = body as Record<string, unknown>;
  const userId = data.userId;
  const newPassword = data.newPassword;

  if (
    typeof userId !== "string" ||
    userId.length === 0 ||
    userId.length > 256
  ) {
    return reply(
      { error: "Valid staff ID is required." },
      400
    );
  }

  if (!validPassword(newPassword)) {
    return reply(
      {
        error:
          "Staff password must contain 12–128 characters.",
      },
      400
    );
  }

  if (userId === session.user.id) {
    return reply(
      {
        error:
          "Use the administrator password-change form for your own account.",
      },
      403
    );
  }

  try {
    // Check the target account before resetting it.

    const result = await db.execute(sql`
      SELECT id, role
      FROM "user"
      WHERE id = ${userId}
      LIMIT 1
    `);

    const target = result.rows[0];

    if (!target) {
      return reply(
        { error: "Staff account not found." },
        404
      );
    }

    // This endpoint must never reset customer
    // or other administrator passwords.

    if (
      target.role !== "menu_editor" &&
      target.role !== "waiter"
    ) {
      return reply(
        {
          error:
            "Only Menu Editor and Waiter passwords can be reset here.",
        },
        403
      );
    }

    // Revoke existing staff sessions first.
    // If password update subsequently fails,
    // the employee must log in again with
    // their existing password.

    await auth.api.revokeUserSessions({
      body: { userId },
      headers: requestHeaders,
    });

    // Better Auth securely hashes and stores
    // the newly assigned password.

    await auth.api.setUserPassword({
      body: {
        userId,
        newPassword,
      },
      headers: requestHeaders,
    });

    return reply(
      {
        message:
          "Staff password reset successfully. Existing sessions have been revoked.",
      },
      200
    );
  } catch (error) {
    console.error(
      "Staff password reset failed:",
      error instanceof Error ? error.name : "Unknown error"
    );

    return reply(
      {
        error:
          "Unable to reset staff password. Please review the account and try again.",
      },
      500
    );
  }
}