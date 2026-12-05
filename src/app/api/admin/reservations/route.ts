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

  return session?.user.role === "admin"
    ? session
    : null;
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

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return "Unknown database error";
}

// =====================================================
// GET — ALL RESERVATIONS AND RESTAURANT TABLES
// =====================================================

export async function GET() {
  try {
    const session = await getAdminSession();

    if (!session) {
      return respond(
        { error: "Administrator access required." },
        403
      );
    }

    // Read all reservations with their assigned
    // tables and customer information.

    const reservationResult = await db.execute(sql`
      SELECT
        r.id,
        r.customer_id,
        r.reservation_date,

        TO_CHAR(
          r.reservation_time,
          'HH24:MI'
        ) AS reservation_time,

        r.guest_count,
        r.status,
        r.special_requests,
        r.table_id,
        r.created_at,
        r.updated_at,

        u.name AS customer_name,
        u.email AS customer_email,

        t.table_name,
        t.seating_capacity AS table_capacity

      FROM restaurant_reservations r

      LEFT JOIN "user" u
        ON u.id = r.customer_id

      LEFT JOIN restaurant_tables t
        ON t.id = r.table_id

      ORDER BY
        CASE
          WHEN r.status IN ('pending', 'confirmed')
          THEN 0
          ELSE 1
        END,
        r.reservation_date ASC,
        r.reservation_time ASC,
        r.id DESC

      LIMIT 500
    `);

    // The Admin Reservations page requires a
    // "tables" array to populate table selection.

    const tableResult = await db.execute(sql`
      SELECT
        id,
        table_name,
        seating_capacity,
        is_active

      FROM restaurant_tables

      ORDER BY
        seating_capacity ASC,
        table_name ASC,
        id ASC
    `);

    const reservations = reservationResult.rows;
    const tables = tableResult.rows;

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

    return respond({
      reservations,
      tables,
      statistics,
    });
  } catch (error) {
    console.error(
      "Admin reservation retrieval failed:",
      getErrorMessage(error)
    );

    return respond(
      {
        error:
          "Unable to retrieve restaurant reservations.",
      },
      500
    );
  }
}

// =====================================================
// PATCH — CONFIRM, COMPLETE OR CANCEL RESERVATIONS
// =====================================================

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return respond(
        { error: "Administrator access required." },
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
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return respond(
        { error: "Invalid reservation update." },
        400
      );
    }

    const input = body as Record<string, unknown>;

    const id = Number(input.id);
    const nextStatus = input.status;

    if (!Number.isSafeInteger(id) || id <= 0) {
      return respond(
        { error: "Invalid reservation ID." },
        400
      );
    }

    if (!isReservationStatus(nextStatus)) {
      return respond(
        { error: "Invalid reservation status." },
        400
      );
    }

    // Confirmation must include a physical table.

    let tableId: number | null = null;

    if (nextStatus === "confirmed") {
      if (
        typeof input.table_id !== "number" ||
        !Number.isSafeInteger(input.table_id) ||
        input.table_id <= 0
      ) {
        return respond(
          {
            error:
              "Select a valid restaurant table before confirming the reservation.",
          },
          400
        );
      }

      tableId = input.table_id;
    }

    // Select an eligible table, checking capacity,
    // active status and overlapping bookings.
    //
    // Existing confirmed bookings block the table
    // for 90 minutes from their reservation start.

    const result = await db.execute(sql`
      WITH selected_reservation AS MATERIALIZED (
        SELECT
          id,
          reservation_date,
          reservation_time,
          guest_count

        FROM restaurant_reservations

        WHERE id = ${id}
          AND status = CASE
            WHEN ${nextStatus} = 'confirmed'
              THEN 'pending'
            ELSE 'confirmed'
          END
      ),

      eligible_table AS MATERIALIZED (
        SELECT t.id
        FROM restaurant_tables t

        INNER JOIN selected_reservation sr
          ON TRUE

        WHERE t.id = ${tableId}
          AND t.is_active = TRUE
          AND t.seating_capacity >= sr.guest_count

          AND NOT EXISTS (
            SELECT 1
            FROM restaurant_reservations other

            WHERE other.table_id = t.id
              AND other.id <> sr.id
              AND other.status = 'confirmed'

              AND (
                other.reservation_date +
                other.reservation_time
              ) < (
                sr.reservation_date +
                sr.reservation_time +
                INTERVAL '90 minutes'
              )

              AND (
                other.reservation_date +
                other.reservation_time +
                INTERVAL '90 minutes'
              ) > (
                sr.reservation_date +
                sr.reservation_time
              )
          )

        FOR UPDATE OF t
      ),

      updated AS (
        UPDATE restaurant_reservations r

        SET
          status = ${nextStatus},

          table_id = CASE
            WHEN ${nextStatus} = 'confirmed'
              THEN ${tableId}
            ELSE r.table_id
          END,

          updated_at = NOW()

        WHERE r.id = ${id}

          AND (
            (
              r.status = 'pending'
              AND ${nextStatus} IN (
                'confirmed',
                'cancelled'
              )
            )

            OR (
              r.status = 'confirmed'
              AND ${nextStatus} IN (
                'completed',
                'cancelled'
              )
            )
          )

          AND (
            ${nextStatus} <> 'confirmed'

            OR EXISTS (
              SELECT 1
              FROM eligible_table
            )
          )

          AND (
            ${nextStatus} <> 'confirmed'

            OR (
              r.reservation_date +
              r.reservation_time
            ) > (
              NOW() AT TIME ZONE 'Asia/Karachi'
            )
          )

          AND (
            ${nextStatus} <> 'completed'

            OR (
              r.reservation_date +
              r.reservation_time
            ) <= (
              NOW() AT TIME ZONE 'Asia/Karachi'
            )
          )

        RETURNING
          r.id,
          r.customer_id,
          r.reservation_date,
          r.reservation_time,
          r.guest_count,
          r.status,
          r.special_requests,
          r.table_id,
          r.created_at,
          r.updated_at
      )

      SELECT
        u.id,
        u.customer_id,
        u.reservation_date,

        TO_CHAR(
          u.reservation_time,
          'HH24:MI'
        ) AS reservation_time,

        u.guest_count,
        u.status,
        u.special_requests,
        u.table_id,
        u.created_at,
        u.updated_at,

        t.table_name,
        t.seating_capacity AS table_capacity

      FROM updated u

      LEFT JOIN restaurant_tables t
        ON t.id = u.table_id
    `);

    if (result.rows.length === 0) {
      return respond(
        {
          error:
            "Reservation could not be updated. Check its status, date, table capacity and availability, then refresh.",
        },
        409
      );
    }

    return respond({
      message:
        `Reservation ${nextStatus} successfully.`,
      reservation: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Admin reservation update failed:",
      getErrorMessage(error)
    );

    return respond(
      {
        error:
          "Unable to update reservation. Please check the booking and try again.",
      },
      500
    );
  }
}