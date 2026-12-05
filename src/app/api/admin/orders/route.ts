import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

import {
  hasRestaurantPermission,
  canChangeOrderStatus,
} from "@/lib/staff-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "completed"
  | "cancelled";

const VALID_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "preparing",
  "completed",
  "cancelled",
];

function errorResponse(
  message: string,
  status: number
) {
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

function isValidId(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0
  );
}

function isOrderStatus(
  value: unknown
): value is OrderStatus {
  return (
    typeof value === "string" &&
    VALID_STATUSES.includes(value as OrderStatus)
  );
}

async function getStaffSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return null;
  }

  if (
    !hasRestaurantPermission(
      session.user.role,
      "orders:view_all"
    )
  ) {
    return null;
  }

  return session;
}

function databaseMessage(error: unknown): string {
  if (
    !error ||
    typeof error !== "object"
  ) {
    return "";
  }

  const value = error as {
    message?: unknown;
    cause?: unknown;
  };

  const message =
    typeof value.message === "string"
      ? value.message
      : "";

  const cause =
    value.cause && value.cause !== error
      ? databaseMessage(value.cause)
      : "";

  return `${message} ${cause}`;
}

function handleDatabaseError(error: unknown) {
  const message = databaseMessage(error);

  if (
    /cancelled reservation|cancelled food orders|reservation cancellation/i.test(
      message
    )
  ) {
    return errorResponse(
      "The order cannot be updated because its reservation or order status prevents this action.",
      409
    );
  }

  console.error(
    "Savoria Admin Orders API error:",
    error
  );

  return errorResponse(
    "Unable to complete the order operation.",
    500
  );
}

// =====================================================
// GET — ALL RESTAURANT ORDERS
// =====================================================
//
// Main Admin and authorised Waiters can view orders.
//
// Both fulfillment types are supported:
//
// delivery:
// - Scheduled delivery date/time
// - Saved delivery address snapshot
//
// dine_in:
// - Reservation date/time
// - Guest count
// - Assigned restaurant table
//
// All order prices and customer information
// come directly from the database.
// =====================================================

export async function GET() {
  try {
    const session = await getStaffSession();

    if (!session) {
      return errorResponse(
        "Restaurant order staff access required.",
        403
      );
    }

    const result = await db.execute(sql`
      SELECT
        o.id,
        o.customer_id,
        o.reservation_id,

        o.fulfillment_type,

        o.status,
        o.total,
        o.notes,

        o.delivery_date,

        TO_CHAR(
          o.delivery_time,
          'HH24:MI'
        ) AS delivery_time,

        o.delivery_address_snapshot,

        o.created_at,
        o.updated_at,

        u.name AS customer_name,
        u.email AS customer_email,

        r.reservation_date,

        TO_CHAR(
          r.reservation_time,
          'HH24:MI'
        ) AS reservation_time,

        r.guest_count,
        r.status AS reservation_status,

        t.id AS table_id,
        t.table_name,
        t.seating_capacity AS table_capacity,

        COALESCE(
          (
            SELECT JSONB_AGG(
              JSONB_BUILD_OBJECT(
                'id', oi.id,
                'menu_item_id', oi.menu_item_id,
                'name', oi.item_name,
                'item_name', oi.item_name,
                'quantity', oi.quantity,
                'unit_price', oi.unit_price
              )
              ORDER BY oi.id
            )

            FROM restaurant_order_items oi

            WHERE oi.order_id = o.id
          ),
          '[]'::jsonb
        ) AS items

      FROM restaurant_orders o

      LEFT JOIN "user" u
        ON u.id = o.customer_id

      LEFT JOIN restaurant_reservations r
        ON r.id = o.reservation_id

      LEFT JOIN restaurant_tables t
        ON t.id = r.table_id

      ORDER BY
        CASE
          WHEN o.status IN (
            'pending',
            'confirmed',
            'preparing'
          )
          THEN 0
          ELSE 1
        END,

        o.created_at DESC,
        o.id DESC

      LIMIT 500
    `);

    return NextResponse.json(
      {
        orders: result.rows,

        permissions: {
          can_manage:
            hasRestaurantPermission(
              session.user.role,
              "orders:manage"
            ),

          can_mark_completed:
            hasRestaurantPermission(
              session.user.role,
              "orders:mark_completed"
            ),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return handleDatabaseError(error);
  }
}

// =====================================================
// PATCH — UPDATE ORDER STATUS
// =====================================================
//
// Main Admin:
//
// pending -> confirmed
// pending -> cancelled
// confirmed -> preparing
// confirmed -> cancelled
// preparing -> completed
//
// Waiter:
//
// preparing -> completed ONLY
//
// These rules apply to BOTH delivery and dine-in.
//
// Completed and cancelled orders are terminal.
// =====================================================

export async function PATCH(
  request: NextRequest
) {
  try {
    const session = await getStaffSession();

    if (!session) {
      return errorResponse(
        "Restaurant order staff access required.",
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
        "Invalid order update.",
        400
      );
    }

    const input = body as Record<string, unknown>;

    const orderId = input.id ?? input.order_id;

    if (!isValidId(orderId)) {
      return errorResponse(
        "A valid order ID is required.",
        400
      );
    }

    if (!isOrderStatus(input.status)) {
      return errorResponse(
        "Invalid order status.",
        400
      );
    }

    const nextStatus = input.status;
    const role = session.user.role;

    const isAdmin =
      hasRestaurantPermission(
        role,
        "orders:manage"
      );

    const isWaiter =
      role === "waiter" &&
      hasRestaurantPermission(
        role,
        "orders:mark_completed"
      );

    if (!isAdmin && !isWaiter) {
      return errorResponse(
        "You do not have permission to change orders.",
        403
      );
    }

    // The actual status is checked inside SQL
    // to prevent stale browser updates.
    //
    // Delivery orders have no reservation.
    // Dine-in orders must not have a cancelled
    // reservation.

    const result = await db.execute(sql`
      UPDATE restaurant_orders o

      SET
        status = ${nextStatus},
        updated_at = NOW()

      WHERE o.id = ${orderId}

        AND (
          (
            ${isAdmin}::boolean = TRUE

            AND (
              (
                o.status = 'pending'
                AND ${nextStatus} IN (
                  'confirmed',
                  'cancelled'
                )
              )

              OR (
                o.status = 'confirmed'
                AND ${nextStatus} IN (
                  'preparing',
                  'cancelled'
                )
              )

              OR (
                o.status = 'preparing'
                AND ${nextStatus} = 'completed'
              )
            )
          )

          OR (
            ${isWaiter}::boolean = TRUE
            AND o.status = 'preparing'
            AND ${nextStatus} = 'completed'
          )
        )

        AND (
          o.reservation_id IS NULL

          OR EXISTS (
            SELECT 1
            FROM restaurant_reservations r
            WHERE r.id = o.reservation_id
              AND r.status <> 'cancelled'
          )
        )

      RETURNING
        id,
        customer_id,
        reservation_id,
        fulfillment_type,
        status,
        total,
        notes,
        delivery_date,

        TO_CHAR(
          delivery_time,
          'HH24:MI'
        ) AS delivery_time,

        created_at,
        updated_at
    `);

    if (result.rows.length === 0) {
      return errorResponse(
        "Order not found, its status does not allow this change, or its linked reservation is cancelled.",
        409
      );
    }

    const order = result.rows[0];

    // Match the shared staff permissions policy.

    if (
      nextStatus === "completed" &&
      !canChangeOrderStatus(
        role,
        "preparing",
        nextStatus
      )
    ) {
      console.error(
        "Order permission policy mismatch:",
        {
          role,
          orderId,
          nextStatus,
        }
      );
    }

    return NextResponse.json(
      {
        message:
          "Order status updated successfully.",
        order,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return handleDatabaseError(error);
  }
}