import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OrderItemInput = {
  menu_item_id: number;
  quantity: number;
};

type CheckoutInput = {
  checkout_key: string;
  reservation_id: number;
  items: OrderItemInput[];
  notes: string;
};

type ValidationResult =
  | {
      valid: true;
      data: CheckoutInput;
    }
  | {
      valid: false;
      error: string;
    };

type ExistingOrderRow = {
  id: unknown;
  reservation_id: unknown;
  total: unknown;
  status: unknown;
  notes: unknown;
  created_at: unknown;
  items: unknown;
};

function errorResponse(message: string, status: number) {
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

async function getCustomerSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session || session.user.role !== "user") {
    return null;
  }

  return session;
}

function isPositiveInteger(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0
  );
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

function validateCheckout(
  value: unknown
): ValidationResult {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {
      valid: false,
      error: "Invalid checkout information.",
    };
  }

  const body = value as Record<string, unknown>;

  if (!isUuid(body.checkout_key)) {
    return {
      valid: false,
      error: "A valid checkout key is required.",
    };
  }

  if (!isPositiveInteger(body.reservation_id)) {
    return {
      valid: false,
      error: "Please select a valid reservation.",
    };
  }

  if (!Array.isArray(body.items)) {
    return {
      valid: false,
      error: "Your order must contain a list of dishes.",
    };
  }

  if (
    body.items.length === 0 ||
    body.items.length > 20
  ) {
    return {
      valid: false,
      error: "Select between 1 and 20 different dishes.",
    };
  }

  const items: OrderItemInput[] = [];
  const seen = new Set<number>();

  for (const entry of body.items) {
    if (
      !entry ||
      typeof entry !== "object" ||
      Array.isArray(entry)
    ) {
      return {
        valid: false,
        error: "An order item is invalid.",
      };
    }

    const item = entry as Record<string, unknown>;

    const menuItemId =
      item.menu_item_id ?? item.id;

    if (!isPositiveInteger(menuItemId)) {
      return {
        valid: false,
        error: "An invalid menu item was selected.",
      };
    }

    if (
      !isPositiveInteger(item.quantity) ||
      item.quantity > 99
    ) {
      return {
        valid: false,
        error:
          "Each dish must have a quantity between 1 and 99.",
      };
    }

    if (seen.has(menuItemId)) {
      return {
        valid: false,
        error:
          "Duplicate dishes must be combined into one cart item.",
      };
    }

    seen.add(menuItemId);

    items.push({
      menu_item_id: menuItemId,
      quantity: item.quantity,
    });
  }

  if (
    body.notes !== undefined &&
    typeof body.notes !== "string"
  ) {
    return {
      valid: false,
      error: "Order instructions must contain text.",
    };
  }

  const notes =
    typeof body.notes === "string"
      ? body.notes.trim()
      : "";

  if (notes.length > 1000) {
    return {
      valid: false,
      error:
        "Order instructions cannot exceed 1000 characters.",
    };
  }

  return {
    valid: true,
    data: {
      checkout_key: body.checkout_key.toLowerCase(),
      reservation_id: body.reservation_id,
      items,
      notes,
    },
  };
}

function getDatabaseCode(
  error: unknown
): string | undefined {
  if (
    error === null ||
    typeof error !== "object"
  ) {
    return undefined;
  }

  const value = error as {
    code?: unknown;
    cause?: unknown;
  };

  if (typeof value.code === "string") {
    return value.code;
  }

  if (value.cause && value.cause !== error) {
    return getDatabaseCode(value.cause);
  }

  return undefined;
}

function getDatabaseMessage(error: unknown): string {
  if (
    error === null ||
    typeof error !== "object"
  ) {
    return "";
  }

  const value = error as {
    message?: unknown;
    cause?: unknown;
  };

  if (typeof value.message === "string") {
    const causeMessage =
      value.cause && value.cause !== error
        ? getDatabaseMessage(value.cause)
        : "";

    return `${value.message} ${causeMessage}`;
  }

  return "";
}

function databaseErrorResponse(error: unknown) {
  const code = getDatabaseCode(error);

  const message = getDatabaseMessage(error);

  if (
    code === "P0001" &&
    /reservation/i.test(message)
  ) {
    return errorResponse(
      "The selected reservation is no longer eligible for preordering.",
      409
    );
  }

  if (code === "23503") {
    return errorResponse(
      "A referenced reservation or menu item could not be found.",
      409
    );
  }

  if (code === "23514") {
    return errorResponse(
      "The order does not satisfy the restaurant's validation rules.",
      400
    );
  }

  console.error("Savoria orders error:", error);

  return errorResponse(
    "Unable to process your order. Please try again.",
    500
  );
}

function normalizeItems(value: unknown): OrderItemInput[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => ({
    menu_item_id: Number(item.menu_item_id),
    quantity: Number(item.quantity),
  }));
}

function sameOrderItems(
  first: OrderItemInput[],
  second: OrderItemInput[]
) {
  if (first.length !== second.length) {
    return false;
  }

  const sortItems = (items: OrderItemInput[]) =>
    [...items].sort(
      (a, b) =>
        a.menu_item_id - b.menu_item_id
    );

  const a = sortItems(first);
  const b = sortItems(second);

  return a.every(
    (item, index) =>
      item.menu_item_id === b[index].menu_item_id &&
      item.quantity === b[index].quantity
  );
}

async function findExistingCheckout(
  customerId: string,
  checkoutKey: string
): Promise<ExistingOrderRow | null> {
  const result = await db.execute(sql`
    SELECT
      o.id,
      o.reservation_id,
      o.total,
      o.status,
      o.notes,
      o.created_at,

      COALESCE(
        (
          SELECT JSONB_AGG(
            JSONB_BUILD_OBJECT(
              'menu_item_id', oi.menu_item_id,
              'quantity', oi.quantity
            )
            ORDER BY oi.menu_item_id
          )

          FROM restaurant_order_items oi

          WHERE oi.order_id = o.id
        ),
        '[]'::jsonb
      ) AS items

    FROM restaurant_orders o

    WHERE o.customer_id = ${customerId}
      AND o.checkout_key = ${checkoutKey}::uuid

    LIMIT 1
  `);

  if (result.rows.length === 0) {
    return null;
  }

  return result.rows[0] as ExistingOrderRow;
}

function existingCheckoutResponse(
  order: ExistingOrderRow,
  checkout: CheckoutInput
) {
  const sameReservation =
    Number(order.reservation_id) ===
    checkout.reservation_id;

  const sameNotes =
    String(order.notes ?? "") === checkout.notes;

  const sameItems = sameOrderItems(
    normalizeItems(order.items),
    checkout.items
  );

  if (!sameReservation || !sameNotes || !sameItems) {
    return errorResponse(
      "This checkout key has already been used for a different order. Start a new checkout attempt.",
      409
    );
  }

  return NextResponse.json(
    {
      message:
        "This checkout was already processed. Returning the existing order.",

      duplicate: true,

      order: {
        id: order.id,
        reservation_id: order.reservation_id,
        total: order.total,
        status: order.status,
        created_at: order.created_at,
      },

      orderId: order.id,
      reservationId: order.reservation_id,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

// ======================================================
// GET — CUSTOMER ORDER HISTORY
// ======================================================
//
// Customers can only view their own orders.
//
// Order history includes:
// - Order status and total
// - Reservation information
// - Assigned table name when available
// - Stored order items and their original prices
// ======================================================

export async function GET() {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return errorResponse(
        "Customer authentication required.",
        401
      );
    }

    const customerId = session.user.id;

    const result = await db.execute(sql`
      SELECT
        o.id,
        o.customer_id,
        o.reservation_id,
        o.status,
        o.total,
        o.notes,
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
    `);

    return NextResponse.json(
      {
        orders: result.rows,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return databaseErrorResponse(error);
  }
}

// ======================================================
// POST — CREATE A SECURE CUSTOMER PREORDER
// ======================================================
//
// Required checkout information:
//
// {
//   "checkout_key": "UUID",
//   "reservation_id": 123,
//   "items": [
//     { "menu_item_id": 1, "quantity": 2 }
//   ],
//   "notes": "Optional kitchen instructions"
// }
//
// SECURITY:
// - Customer-only access
// - Mandatory checkout UUID
// - Idempotent retries
// - Reservation ownership validation
// - Confirmed future reservation required
// - Database-controlled menu prices
// - Published and available dishes only
// - Atomic creation of order and items
// ======================================================

export async function POST(request: NextRequest) {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return errorResponse(
        "Please sign in as a customer to place an order.",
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

    const validation = validateCheckout(body);

    if (!validation.valid) {
      return errorResponse(validation.error, 400);
    }

    const checkout = validation.data;

    const customerId = session.user.id;

    // --------------------------------------------------
    // 1. CHECK WHETHER THIS CHECKOUT ALREADY EXISTS
    // --------------------------------------------------
    //
    // A retry must return the original order rather than
    // creating another one.
    //
    // This check also works after menu prices change,
    // because it compares the original requested items.
    // --------------------------------------------------

    const existing = await findExistingCheckout(
      customerId,
      checkout.checkout_key
    );

    if (existing) {
      return existingCheckoutResponse(
        existing,
        checkout
      );
    }

    // --------------------------------------------------
    // 2. PREPARE THE VERIFIED REQUEST
    // --------------------------------------------------

    const requestedItems = JSON.stringify(
      checkout.items
    );

    const requestedCount = checkout.items.length;

    // --------------------------------------------------
    // 3. ATOMICALLY CREATE ORDER AND ORDER ITEMS
    // --------------------------------------------------
    //
    // The database:
    //
    // - Verifies reservation ownership
    // - Confirms reservation is future and confirmed
    // - Reads current menu prices
    // - Rejects unavailable dishes
    // - Calculates the actual total
    // - Inserts the checkout key
    //
    // ON CONFLICT DO NOTHING prevents duplicate insertion
    // even when two requests arrive simultaneously.
    //
    // Order items are inserted in the same SQL statement.
    // If item insertion fails, the whole statement fails.
    // --------------------------------------------------

    const result = await db.execute(sql`
      WITH requested_items AS MATERIALIZED (

        SELECT
          item.menu_item_id,
          item.quantity

        FROM JSONB_TO_RECORDSET(
          ${requestedItems}::jsonb
        ) AS item(
          menu_item_id BIGINT,
          quantity INTEGER
        )

      ),

      selected_reservation AS MATERIALIZED (

        SELECT
          r.id

        FROM restaurant_reservations r

        WHERE r.id = ${checkout.reservation_id}

          AND r.customer_id = ${customerId}

          AND r.status = 'confirmed'

          AND (
            r.reservation_date +
            r.reservation_time
          ) > (
            NOW() AT TIME ZONE
            'Asia/Karachi'
          )

        FOR SHARE

      ),

      priced_items AS MATERIALIZED (

        SELECT
          m.id AS menu_item_id,
          m.name AS item_name,
          ri.quantity,
          m.price::numeric AS unit_price,

          (
            m.price::numeric *
            ri.quantity
          ) AS line_total

        FROM requested_items ri

        INNER JOIN menu_items m
          ON m.id = ri.menu_item_id

        WHERE m.is_available = TRUE
          AND m.is_published = TRUE
          AND m.price IS NOT NULL
          AND m.price::numeric > 0

      ),

      order_totals AS MATERIALIZED (

        SELECT
          COUNT(*)::integer AS item_count,

          COALESCE(
            SUM(line_total),
            0
          )::numeric AS order_total

        FROM priced_items

      ),

      created_order AS (

        INSERT INTO restaurant_orders (
          customer_id,
          reservation_id,
          status,
          total,
          notes,
          checkout_key,
          created_at,
          updated_at
        )

        SELECT
          ${customerId},
          sr.id,
          'pending',
          totals.order_total,
          ${checkout.notes},
          ${checkout.checkout_key}::uuid,
          NOW(),
          NOW()

        FROM selected_reservation sr

        CROSS JOIN order_totals totals

        WHERE totals.item_count =
          ${requestedCount}

          AND totals.order_total > 0

        ON CONFLICT (
          customer_id,
          checkout_key
        )

        WHERE checkout_key IS NOT NULL

        DO NOTHING

        RETURNING
          id,
          reservation_id,
          total,
          status,
          created_at

      ),

      created_items AS (

        INSERT INTO restaurant_order_items (
          order_id,
          menu_item_id,
          item_name,
          quantity,
          unit_price
        )

        SELECT
          o.id,
          pi.menu_item_id,
          pi.item_name,
          pi.quantity,
          pi.unit_price

        FROM created_order o

        CROSS JOIN priced_items pi

        RETURNING id

      )

      SELECT
        o.id,
        o.reservation_id,
        o.total,
        o.status,
        o.created_at,

        (
          SELECT COUNT(*)::integer
          FROM created_items
        ) AS saved_item_count

      FROM created_order o
    `);

    // --------------------------------------------------
    // 4. HANDLE SUCCESSFUL ORDER CREATION
    // --------------------------------------------------

    if (result.rows.length > 0) {
      const order = result.rows[0];

      if (
        Number(order.saved_item_count) !==
        requestedCount
      ) {
        console.error(
          "Unexpected saved item count:",
          order
        );

        return errorResponse(
          "Order item verification failed. Please check your order history before trying again.",
          500
        );
      }

      return NextResponse.json(
        {
          message:
            "Your preorder was placed successfully.",

          duplicate: false,

          order: {
            id: order.id,
            reservation_id:
              order.reservation_id,
            total: order.total,
            status: order.status,
            created_at: order.created_at,
          },

          orderId: order.id,
          reservationId:
            order.reservation_id,
        },
        {
          status: 201,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // --------------------------------------------------
    // 5. HANDLE SIMULTANEOUS CHECKOUT REQUESTS
    // --------------------------------------------------
    //
    // Another request may have committed the same checkout
    // key while this request was processing.
    //
    // PostgreSQL's unique index resolves the conflict.
    // A fresh SELECT can then retrieve the winning order.
    // --------------------------------------------------

    const concurrentOrder =
      await findExistingCheckout(
        customerId,
        checkout.checkout_key
      );

    if (concurrentOrder) {
      return existingCheckoutResponse(
        concurrentOrder,
        checkout
      );
    }

    // --------------------------------------------------
    // 6. HANDLE INVALID RESERVATION OR CART
    // --------------------------------------------------

    return errorResponse(
      "Unable to place your preorder. Make sure your selected reservation is confirmed and upcoming, and all selected dishes are currently available.",
      409
    );
  } catch (error) {
    return databaseErrorResponse(error);
  }
}