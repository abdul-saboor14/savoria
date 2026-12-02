import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProfileUpdateRequest = {
  userId?: unknown;
  name?: unknown;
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

export async function PATCH(request: NextRequest) {
  // ================================================
  // 1. VERIFY MAIN ADMIN
  // ================================================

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
      {
        error: "Main Administrator access required.",
      },
      403
    );
  }

  // ================================================
  // 2. VALIDATE REQUEST
  // ================================================

  let body: ProfileUpdateRequest;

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
    Array.isArray(body)
  ) {
    return respond(
      { error: "Invalid profile update request." },
      400
    );
  }

  if (
    typeof body.userId !== "string" ||
    !body.userId.trim() ||
    body.userId.length > 256
  ) {
    return respond(
      { error: "Valid staff ID required." },
      400
    );
  }

  if (
    typeof body.name !== "string" ||
    body.name.trim().length < 2 ||
    body.name.trim().length > 100
  ) {
    return respond(
      {
        error:
          "Staff name must contain 2–100 characters.",
      },
      400
    );
  }

  const userId = body.userId.trim();
  const name = body.name.trim();

  // ================================================
  // 3. PREVENT MAIN ADMIN MODIFICATION
  // ================================================

  if (userId === session.user.id) {
    return respond(
      {
        error:
          "Use your own account settings to change your administrator profile.",
      },
      403
    );
  }

  try {
    const result = await db.execute(sql`
      SELECT id, role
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

    // Only actual staff accounts can be edited.
    // Administrator and customer accounts are
    // excluded from this endpoint.

    if (
      target.role !== "menu_editor" &&
      target.role !== "waiter"
    ) {
      return respond(
        {
          error:
            "This account cannot be modified through Staff Management.",
        },
        403
      );
    }

    // ==============================================
    // 4. UPDATE THROUGH BETTER AUTH
    // ==============================================
    //
    // Only the name field is submitted.
    //
    // Role, email, password, banned status,
    // and other account fields are not modified.
    // ==============================================

    await auth.api.adminUpdateUser({
      body: {
        userId,
        data: {
          name,
        },
      },
      headers: requestHeaders,
    });

    return respond(
      {
        message: "Staff profile updated successfully.",
        user: {
          id: userId,
          name,
        },
      },
      200
    );
  } catch {
    console.error("Staff profile update failed.");

    return respond(
      {
        error:
          "Unable to update staff profile. Please try again.",
      },
      500
    );
  }
}