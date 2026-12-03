import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ReservationStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled";

const allowedTransitions: Record<
  ReservationStatus,
  readonly ReservationStatus[]
> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

function errorResponse(
  message: string,
  status: number
) {
  return NextResponse.json(
    { error: message },
    { status }
  );
}

async function getAdminSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return null;
  }

  if (session.user.role !== "admin") {
    return null;
  }

  return session;
}

function isReservationStatus(
  value: unknown
): value is ReservationStatus {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(
      allowedTransitions,
      value
    )
  );
}

// GET — Retrieve restaurant reservations.
// Only the Main Admin can access this endpoint.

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
        r.id,
        r.customer_id,
        r.reservation_date,
        r.reservation_time,
        r.guest_count,
        r.status,
        r.special_requests,
        r.created_at,
        r.updated_at,

        u.name AS customer_name,
        u.email AS customer_email

      FROM restaurant_reservations r

      LEFT JOIN "user" u
        ON u.id = r.customer_id

      ORDER BY
        CASE
          WHEN r.status IN ('pending', 'confirmed')
            THEN 0
          ELSE 1
        END,
        r.reservation_date ASC,
        r.reservation_time ASC,
        r.id DESC

      LIMIT 200
    `);

    const reservations = result.rows;

    const statistics = {
      total: reservations.length,

      pending: reservations.filter(
        (item) => item.status === "pending"
      ).length,

      confirmed: reservations.filter(
        (item) => item.status === "confirmed"
      ).length,

      completed: reservations.filter(
        (item) => item.status === "completed"
      ).length,

      cancelled: reservations.filter(
        (item) => item.status === "cancelled"
      ).length,
    };

    return NextResponse.json({
      reservations,
      statistics,
    });
  } catch (error) {
    console.error(
      "Admin reservation retrieval failed:",
      error
    );

    return errorResponse(
      "Unable to retrieve restaurant reservations.",
      500
    );
  }
}

// PATCH — Update reservation status.
// Only valid status transitions are permitted.

export async function PATCH(
  request: NextRequest
) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return errorResponse(
        "Administrator access required.",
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
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return errorResponse(
        "Invalid reservation update request.",
        400
      );
    }

    const input = body as Record<
      string,
      unknown
    >;

    const id = Number(input.id);
    const nextStatus = input.status;

    if (
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      return errorResponse(
        "Invalid reservation ID.",
        400
      );
    }

    if (!isReservationStatus(nextStatus)) {
      return errorResponse(
        "Invalid reservation status.",
        400
      );
    }

    // Allow only valid state changes.
    // The condition is part of the SQL UPDATE,
    // preventing conflicting changes from
    // bypassing the reservation workflow.

    const result = await db.execute(sql`
      UPDATE restaurant_reservations

      SET
        status = ${nextStatus},
        updated_at = NOW()

      WHERE id = ${id}

        AND (
          (
            status = 'pending'
            AND ${nextStatus} IN (
              'confirmed',
              'cancelled'
            )
          )

          OR (
            status = 'confirmed'
            AND ${nextStatus} IN (
              'completed',
              'cancelled'
            )
          )
        )

        AND (
          ${nextStatus} <> 'confirmed'

          OR (
            reservation_date + reservation_time
          ) > (
            NOW() AT TIME ZONE
            'Asia/Karachi'
          )
        )

        AND (
          ${nextStatus} <> 'completed'

          OR (
            reservation_date + reservation_time
          ) <= (
            NOW() AT TIME ZONE
            'Asia/Karachi'
          )
        )

      RETURNING
        id,
        customer_id,
        reservation_date,
        reservation_time,
        guest_count,
        status,
        special_requests,
        created_at,
        updated_at
    `);

    if (result.rows.length === 0) {
      return errorResponse(
        "Reservation not found, or this status change is not allowed. Refresh reservations and try again.",
        409
      );
    }

    return NextResponse.json({
      message:
        "Reservation status updated successfully.",
      reservation: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Admin reservation update failed:",
      error
    );

    return errorResponse(
      "Unable to update the reservation.",
      500
    );
  }
}