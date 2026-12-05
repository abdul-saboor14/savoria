import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

// =====================================================
// GET — CUSTOMER ORDER HISTORY
// =====================================================
//
// Returns only orders owned by the signed-in customer.
//
// Delivery:
// - Delivery date and time
// - Address snapshot saved with the order
//
// Dine-in:
// - Reservation number
// - Reservation date and time
// - Assigned table
//
// Both:
// - Order status
// - Ordered dishes
// - Original prices
// - Order total
// =====================================================

export async function GET() {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (
      !session ||
      (session.user.role ?? "user") !== "user"
    ) {
      return respond(
        {
          error:
            "Please sign in with your customer account.",
        },
        401
      );
    }

    const customerId = session.user.id;

    const result = await db.execute(sql`
      SELECT
        o.id,
        o.customer_id,

        o.fulfillment_type,
        o.reservation_id,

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

        r.reservation_date,

        TO_CHAR(
          r.reservation_time,
          'HH24:MI'
        ) AS reservation_time,

        r.guest_count,
        r.status AS reservation_status,

        t.table_name,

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

      LEFT JOIN restaurant_reservations r
        ON r.id = o.reservation_id

      LEFT JOIN restaurant_tables t
        ON t.id = r.table_id

      WHERE o.customer_id = ${customerId}

      ORDER BY
        o.created_at DESC,
        o.id DESC

      LIMIT 200
    `);

    const orders = result.rows;

    const statistics = {
      total: orders.length,

      delivery: orders.filter(
        (order) =>
          order.fulfillment_type === "delivery"
      ).length,

      dine_in: orders.filter(
        (order) =>
          order.fulfillment_type !== "delivery"
      ).length,

      pending: orders.filter(
        (order) => order.status === "pending"
      ).length,

      in_progress: orders.filter(
        (order) =>
          order.status === "confirmed" ||
          order.status === "preparing"
      ).length,

      completed: orders.filter(
        (order) => order.status === "completed"
      ).length,

      cancelled: orders.filter(
        (order) => order.status === "cancelled"
      ).length,
    };

    return respond({
      orders,
      statistics,
    });
  } catch (error) {
    console.error(
      "Customer order history retrieval failed:",
      error
    );

    return respond(
      {
        error:
          "Unable to retrieve your order history.",
      },
      500
    );
  }
}