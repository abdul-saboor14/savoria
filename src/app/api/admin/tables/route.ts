import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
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

function isPositiveId(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0
  );
}

function isValidCapacity(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= 20
  );
}

function isValidTableName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length >= 2 &&
    value.trim().length <= 100
  );
}

function getDatabaseErrorCode(
  error: unknown
): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  const current = error as {
    code?: unknown;
    cause?: unknown;
  };

  if (typeof current.code === "string") {
    return current.code;
  }

  if (current.cause && current.cause !== error) {
    return getDatabaseErrorCode(current.cause);
  }

  return undefined;
}

async function readBody(
  request: NextRequest
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();

    if (
      body === null ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return null;
    }

    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

// GET — List physical restaurant tables.
// Includes the number of upcoming confirmed bookings.

export async function GET() {
  try {
    const session = await getAdminSession();

    if (!session) {
      return errorResponse(
        "Administrator access required.",
        403
      );
    }

    const result = await db.execute(sql`
      SELECT
        t.id,
        t.table_name,
        t.seating_capacity,
        t.is_active,
        t.created_at,
        t.updated_at,

        (
          SELECT COUNT(*)::integer
          FROM restaurant_reservations r
          WHERE r.table_id = t.id
            AND r.status = 'confirmed'
            AND (
              r.reservation_date +
              r.reservation_time +
              INTERVAL '90 minutes'
            ) > (
              NOW() AT TIME ZONE 'Asia/Karachi'
            )
        ) AS upcoming_bookings

      FROM restaurant_tables t

      ORDER BY
        t.seating_capacity ASC,
        t.table_name ASC,
        t.id ASC
    `);

    const tables = result.rows;

    const statistics = {
      total: tables.length,

      active: tables.filter(
        (table) => table.is_active === true
      ).length,

      inactive: tables.filter(
        (table) => table.is_active === false
      ).length,

      totalSeats: tables.reduce(
        (sum, table) =>
          sum +
          (table.is_active === true
            ? Number(table.seating_capacity)
            : 0),
        0
      ),

      upcomingBookings: tables.reduce(
        (sum, table) =>
          sum + Number(table.upcoming_bookings ?? 0),
        0
      ),
    };

    return NextResponse.json({
      tables,
      statistics,
    });
  } catch (error) {
    console.error(
      "Restaurant table retrieval failed:",
      error
    );

    return errorResponse(
      "Unable to retrieve restaurant tables.",
      500
    );
  }
}

// POST — Create a new physical restaurant table.

export async function POST(request: NextRequest) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return errorResponse(
        "Administrator access required.",
        403
      );
    }

    const body = await readBody(request);

    if (!body) {
      return errorResponse(
        "Invalid table details.",
        400
      );
    }

    if (!isValidTableName(body.table_name)) {
      return errorResponse(
        "Table name must contain between 2 and 100 characters.",
        400
      );
    }

    if (!isValidCapacity(body.seating_capacity)) {
      return errorResponse(
        "Seating capacity must be between 1 and 20.",
        400
      );
    }

    const isActive = body.is_active ?? true;

    if (typeof isActive !== "boolean") {
      return errorResponse(
        "Table availability must be true or false.",
        400
      );
    }

    const tableName = body.table_name.trim();
    const capacity = body.seating_capacity;

    const result = await db.execute(sql`
      INSERT INTO restaurant_tables (
        table_name,
        seating_capacity,
        is_active
      )

      VALUES (
        ${tableName},
        ${capacity},
        ${isActive}
      )

      RETURNING
        id,
        table_name,
        seating_capacity,
        is_active,
        created_at,
        updated_at
    `);

    return NextResponse.json(
      {
        message: "Restaurant table created successfully.",
        table: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    const code = getDatabaseErrorCode(error);

    if (code === "23505") {
      return errorResponse(
        "A restaurant table with this name already exists.",
        409
      );
    }

    if (code === "23514") {
      return errorResponse(
        "Table details violate the seating capacity rules.",
        400
      );
    }

    console.error(
      "Restaurant table creation failed:",
      error
    );

    return errorResponse(
      "Unable to create restaurant table.",
      500
    );
  }
}

// PATCH — Update a table's name, capacity, or active status.
//
// Upcoming confirmed bookings are protected.
// A table cannot be made too small or deactivated
// while confirmed bookings still require it.

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return errorResponse(
        "Administrator access required.",
        403
      );
    }

    const body = await readBody(request);

    if (!body) {
      return errorResponse(
        "Invalid table update request.",
        400
      );
    }

    if (!isPositiveId(body.id)) {
      return errorResponse(
        "A valid table ID is required.",
        400
      );
    }

    const id = body.id;

    const hasName = Object.prototype.hasOwnProperty.call(
      body,
      "table_name"
    );

    const hasCapacity = Object.prototype.hasOwnProperty.call(
      body,
      "seating_capacity"
    );

    const hasActive = Object.prototype.hasOwnProperty.call(
      body,
      "is_active"
    );

    if (!hasName && !hasCapacity && !hasActive) {
      return errorResponse(
        "Provide at least one table field to update.",
        400
      );
    }

    if (hasName && !isValidTableName(body.table_name)) {
      return errorResponse(
        "Table name must contain between 2 and 100 characters.",
        400
      );
    }

    if (
      hasCapacity &&
      !isValidCapacity(body.seating_capacity)
    ) {
      return errorResponse(
        "Seating capacity must be between 1 and 20.",
        400
      );
    }

    if (
      hasActive &&
      typeof body.is_active !== "boolean"
    ) {
      return errorResponse(
        "Table availability must be true or false.",
        400
      );
    }

    const tableName = hasName
      ? (body.table_name as string).trim()
      : null;

    const capacity = hasCapacity
      ? (body.seating_capacity as number)
      : null;

    const isActive = hasActive
      ? (body.is_active as boolean)
      : null;

    const result = await db.execute(sql`
      UPDATE restaurant_tables AS t

      SET
        table_name = COALESCE(
          ${tableName}::text,
          t.table_name
        ),

        seating_capacity = COALESCE(
          ${capacity}::integer,
          t.seating_capacity
        ),

        is_active = COALESCE(
          ${isActive}::boolean,
          t.is_active
        ),

        updated_at = NOW()

      WHERE t.id = ${id}

        AND NOT EXISTS (
          SELECT 1

          FROM restaurant_reservations r

          WHERE r.table_id = t.id
            AND r.status = 'confirmed'

            AND (
              r.reservation_date +
              r.reservation_time +
              INTERVAL '90 minutes'
            ) > (
              NOW() AT TIME ZONE 'Asia/Karachi'
            )

            AND (
              COALESCE(
                ${capacity}::integer,
                t.seating_capacity
              ) < r.guest_count

              OR COALESCE(
                ${isActive}::boolean,
                t.is_active
              ) = FALSE
            )
        )

      RETURNING
        t.id,
        t.table_name,
        t.seating_capacity,
        t.is_active,
        t.created_at,
        t.updated_at
    `);

    if (result.rows.length === 0) {
      return errorResponse(
        "Table not found, or this change would affect an upcoming confirmed reservation. Review the table's bookings first.",
        409
      );
    }

    return NextResponse.json({
      message: "Restaurant table updated successfully.",
      table: result.rows[0],
    });
  } catch (error) {
    const code = getDatabaseErrorCode(error);

    if (code === "23505") {
      return errorResponse(
        "Another restaurant table already uses this name.",
        409
      );
    }

    if (code === "23514") {
      return errorResponse(
        "Table capacity must be between 1 and 20.",
        400
      );
    }

    console.error(
      "Restaurant table update failed:",
      error
    );

    return errorResponse(
      "Unable to update restaurant table.",
      500
    );
  }
}

// DELETE — Remove an unused restaurant table.
//
// Tables referenced by any reservation are preserved.
// An administrator can deactivate tables instead.

export async function DELETE(request: NextRequest) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return errorResponse(
        "Administrator access required.",
        403
      );
    }

    const body = await readBody(request);

    if (!body || !isPositiveId(body.id)) {
      return errorResponse(
        "A valid table ID is required.",
        400
      );
    }

    const id = body.id;

    const result = await db.execute(sql`
      DELETE FROM restaurant_tables t

      WHERE t.id = ${id}

        AND NOT EXISTS (
          SELECT 1

          FROM restaurant_reservations r

          WHERE r.table_id = t.id
        )

      RETURNING
        t.id,
        t.table_name
    `);

    if (result.rows.length === 0) {
      return errorResponse(
        "Table not found, or it has reservation history. Deactivate the table instead of deleting it.",
        409
      );
    }

    return NextResponse.json({
      message: "Restaurant table deleted successfully.",
      table: result.rows[0],
    });
  } catch (error) {
    const code = getDatabaseErrorCode(error);

    if (code === "23503") {
      return errorResponse(
        "This table has reservation history and cannot be deleted.",
        409
      );
    }

    console.error(
      "Restaurant table deletion failed:",
      error
    );

    return errorResponse(
      "Unable to delete restaurant table.",
      500
    );
  }
}