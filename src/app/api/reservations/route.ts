import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESTAURANT_TIMEZONE = "Asia/Karachi";

function errorResponse(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status }
  );
}

async function getCustomerSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session || (session.user.role ?? "user") !== "user") {
    return null;
  }

  return session;
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string") return false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);

  if (year < 2026 || year > 2100) {
    return false;
  }

  const date = new Date(
    Date.UTC(year, month - 1, day)
  );

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isValidTime(value: unknown): value is string {
  if (typeof value !== "string") return false;

  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

// GET — Customer views their own table reservations.
export async function GET() {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return errorResponse(
        "Please sign in with a customer account.",
        401
      );
    }

    const result = await db.execute(sql`
      SELECT
        id,
        reservation_date,
        reservation_time,
        guest_count,
        status,
        special_requests,
        created_at,
        updated_at

      FROM restaurant_reservations

      WHERE customer_id = ${session.user.id}

      ORDER BY
        reservation_date DESC,
        reservation_time DESC,
        id DESC

      LIMIT 100
    `);

    return NextResponse.json({
      reservations: result.rows,
    });
  } catch (error) {
    console.error(
      "Reservation retrieval failed:",
      error
    );

    return errorResponse(
      "Unable to retrieve your reservations.",
      500
    );
  }
}

// POST — Customer requests a table reservation.
export async function POST(request: NextRequest) {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return errorResponse(
        "Customer login is required to reserve a table.",
        401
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
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return errorResponse(
        "Invalid reservation details.",
        400
      );
    }

    const input = body as Record<string, unknown>;

    const reservationDate = input.reservation_date;
    const reservationTime = input.reservation_time;
    const guestCount = input.guest_count;
    const specialRequests = input.special_requests ?? "";

    if (!isValidDate(reservationDate)) {
      return errorResponse(
        "Please provide a valid date in YYYY-MM-DD format.",
        400
      );
    }

    if (!isValidTime(reservationTime)) {
      return errorResponse(
        "Please provide a valid time in HH:MM format.",
        400
      );
    }

    if (
      typeof guestCount !== "number" ||
      !Number.isSafeInteger(guestCount) ||
      guestCount < 1 ||
      guestCount > 20
    ) {
      return errorResponse(
        "Guest count must be between 1 and 20.",
        400
      );
    }

    if (
      typeof specialRequests !== "string" ||
      specialRequests.length > 1000
    ) {
      return errorResponse(
        "Special requests must be 1000 characters or fewer.",
        400
      );
    }

    const cleanRequests = specialRequests.trim();

    // Check for an existing active reservation at
    // the exact same date and time for this customer.
    //
    // This prevents accidental duplicate submissions.
    // It does not represent restaurant-wide table capacity.

    const result = await db.execute(sql`
      INSERT INTO restaurant_reservations (
        customer_id,
        reservation_date,
        reservation_time,
        guest_count,
        status,
        special_requests
      )

      SELECT
        ${session.user.id},
        ${reservationDate}::date,
        ${reservationTime}::time,
        ${guestCount},
        'pending',
        ${cleanRequests}

      WHERE
        (
          ${reservationDate}::date +
          ${reservationTime}::time
        ) >
        (
          NOW() AT TIME ZONE
          ${RESTAURANT_TIMEZONE}
        ) + INTERVAL '15 minutes'

        AND (
          ${reservationDate}::date +
          ${reservationTime}::time
        ) <=
        (
          NOW() AT TIME ZONE
          ${RESTAURANT_TIMEZONE}
        ) + INTERVAL '90 days'

        AND NOT EXISTS (
          SELECT 1
          FROM restaurant_reservations r

          WHERE r.customer_id = ${session.user.id}

            AND r.reservation_date =
              ${reservationDate}::date

            AND r.reservation_time =
              ${reservationTime}::time

            AND r.status IN (
              'pending',
              'confirmed'
            )
        )

      RETURNING
        id,
        reservation_date,
        reservation_time,
        guest_count,
        status,
        special_requests,
        created_at
    `);

    if (result.rows.length === 0) {
      return errorResponse(
        "Reservation cannot be created. Choose a future date within 90 days, or check whether you already have a booking at this time.",
        409
      );
    }

    return NextResponse.json(
      {
        message:
          "Reservation request submitted successfully.",
        reservation: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "Reservation creation failed:",
      error
    );

    return errorResponse(
      "Unable to create your reservation.",
      500
    );
  }
}

// DELETE — Customer cancels their own reservation.
export async function DELETE(request: NextRequest) {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return errorResponse(
        "Customer login is required.",
        401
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
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return errorResponse(
        "Invalid cancellation request.",
        400
      );
    }

    const input = body as Record<string, unknown>;
    const id = Number(input.id);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      return errorResponse(
        "Invalid reservation ID.",
        400
      );
    }

    const result = await db.execute(sql`
      UPDATE restaurant_reservations

      SET
        status = 'cancelled',
        updated_at = NOW()

      WHERE id = ${id}
        AND customer_id = ${session.user.id}

        AND status IN (
          'pending',
          'confirmed'
        )

        AND (
          reservation_date +
          reservation_time
        ) >
        (
          NOW() AT TIME ZONE
          ${RESTAURANT_TIMEZONE}
        )

      RETURNING
        id,
        reservation_date,
        reservation_time,
        guest_count,
        status,
        updated_at
    `);

    if (result.rows.length === 0) {
      return errorResponse(
        "Reservation not found or cancellation is no longer allowed.",
        409
      );
    }

    return NextResponse.json({
      message: "Reservation cancelled successfully.",
      reservation: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Reservation cancellation failed:",
      error
    );

    return errorResponse(
      "Unable to cancel your reservation.",
      500
    );
  }
}