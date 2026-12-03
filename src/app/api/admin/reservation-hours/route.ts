import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type WindowInput = {
  weekday: number;
  window_name: string;
  opens_at: string;
  closes_at: string;
  is_active: boolean;
};

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function requireAdmin() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session || session.user.role !== "admin") {
    return null;
  }

  return session;
}

function validId(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0
  );
}

function validWeekday(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 6
  );
}

function validTime(value: unknown): value is string {
  if (typeof value !== "string") return false;

  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(
    value
  );

  return match !== null;
}

function validName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length >= 2 &&
    value.trim().length <= 100
  );
}

function validWindow(value: unknown):
  | { valid: true; window: WindowInput }
  | { valid: false; error: string } {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {
      valid: false,
      error: "Invalid reservation window information.",
    };
  }

  const body = value as Record<string, unknown>;

  if (!validWeekday(body.weekday)) {
    return {
      valid: false,
      error: "Select a valid day of the week.",
    };
  }

  if (!validName(body.window_name)) {
    return {
      valid: false,
      error: "Window name must contain 2–100 characters.",
    };
  }

  if (
    !validTime(body.opens_at) ||
    !validTime(body.closes_at)
  ) {
    return {
      valid: false,
      error: "Use valid 24-hour times in HH:MM format.",
    };
  }

  if (body.closes_at <= body.opens_at) {
    return {
      valid: false,
      error:
        "Closing time must be later than opening time.",
    };
  }

  if (
    body.is_active !== undefined &&
    typeof body.is_active !== "boolean"
  ) {
    return {
      valid: false,
      error: "Active status must be true or false.",
    };
  }

  return {
    valid: true,
    window: {
      weekday: body.weekday,
      window_name: body.window_name.trim(),
      opens_at: body.opens_at,
      closes_at: body.closes_at,
      is_active: body.is_active ?? true,
    },
  };
}

async function readBody(
  request: NextRequest
): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();

    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      return null;
    }

    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function databaseCode(error: unknown): string | undefined {
  if (
    typeof error !== "object" ||
    error === null
  ) {
    return undefined;
  }

  const object = error as {
    code?: unknown;
    cause?: unknown;
  };

  if (typeof object.code === "string") {
    return object.code;
  }

  if (object.cause && object.cause !== error) {
    return databaseCode(object.cause);
  }

  return undefined;
}

function handleDatabaseError(error: unknown) {
  const code = databaseCode(error);

  if (code === "23505") {
    return errorResponse(
      "A reservation window already exists with these hours on this day.",
      409
    );
  }

  if (code === "23514" || code === "22007") {
    return errorResponse(
      "Invalid reservation hours. Review the selected times.",
      400
    );
  }

  console.error(
    "Reservation hours operation failed:",
    error
  );

  return errorResponse(
    "Unable to complete the reservation schedule operation.",
    500
  );
}

// ===================================================
// GET — LIST RESERVATION WINDOWS
// ===================================================

export async function GET() {
  try {
    const session = await requireAdmin();

    if (!session) {
      return errorResponse(
        "Main Administrator access required.",
        403
      );
    }

    const result = await db.execute(sql`
      SELECT
        id,
        weekday,
        window_name,
        TO_CHAR(opens_at, 'HH24:MI') AS opens_at,
        TO_CHAR(closes_at, 'HH24:MI') AS closes_at,
        is_active,
        created_at,
        updated_at

      FROM restaurant_reservation_windows

      ORDER BY
        weekday ASC,
        opens_at ASC,
        id ASC
    `);

    const windows = result.rows;

    return NextResponse.json({
      windows,

      statistics: {
        total: windows.length,

        active: windows.filter(
          (window) => window.is_active === true
        ).length,

        inactive: windows.filter(
          (window) => window.is_active === false
        ).length,

        configuredDays: new Set(
          windows
            .filter(
              (window) => window.is_active === true
            )
            .map((window) => Number(window.weekday))
        ).size,
      },
    });
  } catch (error) {
    return handleDatabaseError(error);
  }
}

// ===================================================
// POST — CREATE RESERVATION WINDOW
// ===================================================

export async function POST(request: NextRequest) {
  try {
    const session = await requireAdmin();

    if (!session) {
      return errorResponse(
        "Main Administrator access required.",
        403
      );
    }

    const body = await readBody(request);
    const validation = validWindow(body);

    if (!validation.valid) {
      return errorResponse(validation.error, 400);
    }

    const window = validation.window;

    const result = await db.execute(sql`
      INSERT INTO restaurant_reservation_windows (
        weekday,
        window_name,
        opens_at,
        closes_at,
        is_active,
        created_at,
        updated_at
      )

      VALUES (
        ${window.weekday},
        ${window.window_name},
        ${window.opens_at}::time,
        ${window.closes_at}::time,
        ${window.is_active},
        NOW(),
        NOW()
      )

      RETURNING
        id,
        weekday,
        window_name,
        TO_CHAR(opens_at, 'HH24:MI') AS opens_at,
        TO_CHAR(closes_at, 'HH24:MI') AS closes_at,
        is_active,
        created_at,
        updated_at
    `);

    return NextResponse.json(
      {
        message:
          "Reservation window created successfully.",
        window: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    return handleDatabaseError(error);
  }
}

// ===================================================
// PATCH — UPDATE RESERVATION WINDOW
// ===================================================
//
// This update refuses to invalidate an existing
// future pending or confirmed reservation.
//
// Existing bookings must remain covered by at least
// one active reservation window.
//
// Changes are evaluated in the same SQL statement.
// ===================================================

export async function PATCH(request: NextRequest) {
  try {
    const session = await requireAdmin();

    if (!session) {
      return errorResponse(
        "Main Administrator access required.",
        403
      );
    }

    const body = await readBody(request);

    if (!body || !validId(body.id)) {
      return errorResponse(
        "A valid reservation window ID is required.",
        400
      );
    }

    const id = body.id;

    const hasWeekday = Object.prototype.hasOwnProperty.call(
      body,
      "weekday"
    );

    const hasName = Object.prototype.hasOwnProperty.call(
      body,
      "window_name"
    );

    const hasOpens = Object.prototype.hasOwnProperty.call(
      body,
      "opens_at"
    );

    const hasCloses = Object.prototype.hasOwnProperty.call(
      body,
      "closes_at"
    );

    const hasActive = Object.prototype.hasOwnProperty.call(
      body,
      "is_active"
    );

    if (
      !hasWeekday &&
      !hasName &&
      !hasOpens &&
      !hasCloses &&
      !hasActive
    ) {
      return errorResponse(
        "Provide at least one field to update.",
        400
      );
    }

    if (
      (hasWeekday && !validWeekday(body.weekday)) ||
      (hasName && !validName(body.window_name)) ||
      (hasOpens && !validTime(body.opens_at)) ||
      (hasCloses && !validTime(body.closes_at)) ||
      (hasActive && typeof body.is_active !== "boolean")
    ) {
      return errorResponse(
        "Invalid reservation window details.",
        400
      );
    }

    const weekday = hasWeekday
      ? (body.weekday as number)
      : null;

    const name = hasName
      ? (body.window_name as string).trim()
      : null;

    const opens = hasOpens
      ? (body.opens_at as string)
      : null;

    const closes = hasCloses
      ? (body.closes_at as string)
      : null;

    const active = hasActive
      ? (body.is_active as boolean)
      : null;

    const result = await db.execute(sql`
      WITH candidate AS MATERIALIZED (
        SELECT
          w.id,

          COALESCE(
            ${weekday}::integer,
            w.weekday
          ) AS weekday,

          COALESCE(
            ${name}::text,
            w.window_name
          ) AS window_name,

          COALESCE(
            ${opens}::time,
            w.opens_at
          ) AS opens_at,

          COALESCE(
            ${closes}::time,
            w.closes_at
          ) AS closes_at,

          COALESCE(
            ${active}::boolean,
            w.is_active
          ) AS is_active

        FROM restaurant_reservation_windows w

        WHERE w.id = ${id}
      ),

      safe_candidate AS MATERIALIZED (
        SELECT c.*

        FROM candidate c

        WHERE c.closes_at > c.opens_at

          AND NOT EXISTS (
            SELECT 1

            FROM restaurant_reservations r

            WHERE r.status IN (
              'pending',
              'confirmed'
            )

              AND (
                r.reservation_date +
                r.reservation_time
              ) > (
                NOW() AT TIME ZONE
                'Asia/Karachi'
              )

              AND NOT EXISTS (
                SELECT 1

                FROM restaurant_reservation_windows other

                WHERE other.id <> c.id
                  AND other.is_active = TRUE

                  AND other.weekday =
                    EXTRACT(
                      DOW FROM r.reservation_date
                    )::integer

                  AND r.reservation_time >=
                    other.opens_at

                  AND (
                    r.reservation_date +
                    r.reservation_time +
                    INTERVAL '90 minutes'
                  ) <= (
                    r.reservation_date +
                    other.closes_at
                  )
              )

              AND NOT (
                c.is_active = TRUE

                AND c.weekday =
                  EXTRACT(
                    DOW FROM r.reservation_date
                  )::integer

                AND r.reservation_time >=
                  c.opens_at

                AND (
                  r.reservation_date +
                  r.reservation_time +
                  INTERVAL '90 minutes'
                ) <= (
                  r.reservation_date +
                  c.closes_at
                )
              )
          )
      )

      UPDATE restaurant_reservation_windows w

      SET
        weekday = c.weekday,
        window_name = c.window_name,
        opens_at = c.opens_at,
        closes_at = c.closes_at,
        is_active = c.is_active,
        updated_at = NOW()

      FROM safe_candidate c

      WHERE w.id = c.id

      RETURNING
        w.id,
        w.weekday,
        w.window_name,
        TO_CHAR(w.opens_at, 'HH24:MI') AS opens_at,
        TO_CHAR(w.closes_at, 'HH24:MI') AS closes_at,
        w.is_active,
        w.created_at,
        w.updated_at
    `);

    if (result.rows.length === 0) {
      return errorResponse(
        "Window not found, invalid hours, or this change would leave an upcoming reservation outside the booking schedule.",
        409
      );
    }

    return NextResponse.json({
      message:
        "Reservation window updated successfully.",
      window: result.rows[0],
    });
  } catch (error) {
    return handleDatabaseError(error);
  }
}

// ===================================================
// DELETE — REMOVE RESERVATION WINDOW
// ===================================================
//
// Refuses removal when an upcoming reservation
// would lose its remaining schedule coverage.
// ===================================================

export async function DELETE(request: NextRequest) {
  try {
    const session = await requireAdmin();

    if (!session) {
      return errorResponse(
        "Main Administrator access required.",
        403
      );
    }

    const body = await readBody(request);

    if (!body || !validId(body.id)) {
      return errorResponse(
        "A valid reservation window ID is required.",
        400
      );
    }

    const id = body.id;

    const result = await db.execute(sql`
      DELETE FROM restaurant_reservation_windows w

      WHERE w.id = ${id}

        AND NOT EXISTS (
          SELECT 1

          FROM restaurant_reservations r

          WHERE r.status IN (
            'pending',
            'confirmed'
          )

            AND (
              r.reservation_date +
              r.reservation_time
            ) > (
              NOW() AT TIME ZONE
              'Asia/Karachi'
            )

            AND NOT EXISTS (
              SELECT 1

              FROM restaurant_reservation_windows other

              WHERE other.id <> w.id
                AND other.is_active = TRUE

                AND other.weekday =
                  EXTRACT(
                    DOW FROM r.reservation_date
                  )::integer

                AND r.reservation_time >=
                  other.opens_at

                AND (
                  r.reservation_date +
                  r.reservation_time +
                  INTERVAL '90 minutes'
                ) <= (
                  r.reservation_date +
                  other.closes_at
                )
            )
        )

      RETURNING
        id,
        window_name,
        weekday
    `);

    if (result.rows.length === 0) {
      return errorResponse(
        "Window not found, or deleting it would invalidate upcoming reservations.",
        409
      );
    }

    return NextResponse.json({
      message:
        "Reservation window deleted successfully.",
      window: result.rows[0],
    });
  } catch (error) {
    return handleDatabaseError(error);
  }
}