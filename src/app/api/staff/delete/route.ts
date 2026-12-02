import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type DeleteRequest = {
  userId?: unknown;
  confirmEmail?: unknown;
};

function respond(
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

export async function DELETE(request: NextRequest) {
  // 1. Authenticate the Main Administrator.

  const requestHeaders = await headers();

  const session = await auth.api.getSession({
    headers: requestHeaders,
  });

  if (!session) {
    return respond(
      { error: "Authentication required." },
      401
    );
  }

  if (session.user.role !== "admin") {
    return respond(
      { error: "Main Administrator access required." },
      403
    );
  }

  // 2. Validate the deletion request.

  let body: DeleteRequest;

  try {
    body = await request.json();
  } catch {
    return respond(
      { error: "Invalid JSON request." },
      400
    );
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    typeof body.userId !== "string" ||
    !body.userId.trim() ||
    body.userId.length > 256 ||
    typeof body.confirmEmail !== "string"
  ) {
    return respond(
      { error: "Invalid account deletion request." },
      400
    );
  }

  const userId = body.userId.trim();
  const confirmEmail = body.confirmEmail
    .trim()
    .toLowerCase();

  // Never permit the current administrator
  // to delete their own account.

  if (userId === session.user.id) {
    return respond(
      { error: "You cannot delete your own account." },
      403
    );
  }

  try {
    // 3. Retrieve the target account.

    const result = await db.execute(sql`
      SELECT
        id,
        name,
        email,
        role,
        banned
      FROM "user"
      WHERE id = ${userId}
      LIMIT 1
    `);

    const target = result.rows[0];

    if (!target) {
      return respond(
        { error: "Staff account not found." },
        404
      );
    }

    // Only Menu Editors and Waiters can be deleted.
    // Main Admin and customer accounts are protected.

    if (
      target.role !== "menu_editor" &&
      target.role !== "waiter"
    ) {
      return respond(
        {
          error:
            "Only Menu Editor and Waiter accounts can be deleted.",
        },
        403
      );
    }

    // The employee must be suspended first.

    if (target.banned !== true) {
      return respond(
        {
          error:
            "Suspend the employee before deleting their account.",
        },
        409
      );
    }

    // Require exact email confirmation.

    if (
      String(target.email).toLowerCase() !==
      confirmEmail
    ) {
      return respond(
        {
          error:
            "Email confirmation does not match this account.",
        },
        400
      );
    }

    // 4. Protect historical restaurant records.
    //
    // Check both restaurant orders and reservations
    // before allowing deletion.

    const history = await db.execute(sql`
      SELECT
        (
          SELECT COUNT(*)
          FROM restaurant_orders
          WHERE customer_id = ${userId}
        ) AS order_count,
        (
          SELECT COUNT(*)
          FROM restaurant_reservations
          WHERE customer_id = ${userId}
        ) AS reservation_count
    `);

    const counts = history.rows[0];

    const orderCount = Number(
      counts?.order_count ?? 0
    );

    const reservationCount = Number(
      counts?.reservation_count ?? 0
    );

    if (orderCount > 0 || reservationCount > 0) {
      return respond(
        {
          error:
            "This account has restaurant history and cannot be permanently deleted. Keep it suspended instead.",
        },
        409
      );
    }

    // 5. Revoke active sessions.
    //
    // We explicitly revoke sessions before removal.

    await auth.api.revokeUserSessions({
      body: { userId },
      headers: requestHeaders,
    });

    // 6. Permanently remove the account using
    // Better Auth, not a manual SQL DELETE.
    //
    // The Admin plugin handles its authentication
    // records and associated account credentials.
    //
    // Database-level foreign keys can still prevent
    // removal, which is safer than forcing deletion.

    await auth.api.removeUser({
      body: { userId },
      headers: requestHeaders,
    });

    return respond(
      {
        message:
          "Staff account permanently deleted successfully.",
      },
      200
    );
  } catch {
    console.error("Staff account deletion failed.");

    return respond(
      {
        error:
          "Account deletion failed. The account may be linked to other records or its status may have changed. Review the account before retrying.",
      },
      500
    );
  }
}