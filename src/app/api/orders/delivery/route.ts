import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

import {
  getDeliveryPolicy,
  validateDeliveryRequest,
} from "@/lib/delivery-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OrderItemInput = {
  menu_item_id: number;
  quantity: number;
};

type DeliveryCheckout = {
  checkout_key: string;
  delivery_date: string;
  delivery_time: string;
  notes: string;
  items: OrderItemInput[];
};

type DeliveryAddress = {
  recipient_name: string;
  phone_number: string;
  address_line_1: string;
  address_line_2: string | null;
  area: string;
  city: string;
  postal_code: string | null;
  delivery_instructions: string | null;
};

type ExistingOrder = {
  id: unknown;
  fulfillment_type: unknown;
  reservation_id: unknown;
  delivery_date: unknown;
  delivery_time: unknown;
  delivery_address_snapshot: unknown;
  delivery_fee: unknown;
  total: unknown;
  status: unknown;
  notes: unknown;
  created_at: unknown;
  items: unknown;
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

function fail(message: string, status: number) {
  return respond({ error: message }, status);
}

function positiveInteger(
  value: unknown
): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0
  );
}

function validUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

function validDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  );
}

function validTime(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{2}:\d{2}$/.test(value) &&
    Number(value.slice(0, 2)) <= 23 &&
    Number(value.slice(3, 5)) <= 59
  );
}

function validateCheckout(value: unknown):
  | { valid: true; data: DeliveryCheckout }
  | { valid: false; error: string } {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {
      valid: false,
      error: "Invalid delivery checkout request.",
    };
  }

  const body = value as Record<string, unknown>;

  if (!validUuid(body.checkout_key)) {
    return {
      valid: false,
      error: "A valid checkout key is required.",
    };
  }

  const deliveryDate =
    body.delivery_date ?? body.deliveryDate;

  const deliveryTime =
    body.delivery_time ?? body.deliveryTime;

  if (
    !validDate(deliveryDate) ||
    !validTime(deliveryTime)
  ) {
    return {
      valid: false,
      error: "Choose a valid delivery date and time.",
    };
  }

  if (
    !Array.isArray(body.items) ||
    body.items.length < 1 ||
    body.items.length > 20
  ) {
    return {
      valid: false,
      error: "Choose between 1 and 20 dishes.",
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

    if (
      !positiveInteger(menuItemId) ||
      !positiveInteger(item.quantity) ||
      item.quantity > 99
    ) {
      return {
        valid: false,
        error: "Invalid dish or quantity.",
      };
    }

    if (seen.has(menuItemId)) {
      return {
        valid: false,
        error: "Duplicate dishes must be combined.",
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
      error: "Instructions cannot exceed 1000 characters.",
    };
  }

  return {
    valid: true,
    data: {
      checkout_key: body.checkout_key.toLowerCase(),
      delivery_date: deliveryDate,
      delivery_time: deliveryTime,
      notes,
      items,
    },
  };
}

function normalizedItems(
  value: unknown
): OrderItemInput[] {
  if (!Array.isArray(value)) return [];

  return value.map((item) => ({
    menu_item_id: Number(item.menu_item_id),
    quantity: Number(item.quantity),
  }));
}

function sameItems(
  first: OrderItemInput[],
  second: OrderItemInput[]
) {
  if (first.length !== second.length) return false;

  const sortItems = (items: OrderItemInput[]) =>
    [...items].sort(
      (a, b) => a.menu_item_id - b.menu_item_id
    );

  const a = sortItems(first);
  const b = sortItems(second);

  return a.every(
    (item, index) =>
      item.menu_item_id === b[index].menu_item_id &&
      item.quantity === b[index].quantity
  );
}

function existingDate(value: unknown) {
  if (typeof value === "string") {
    return value.slice(0, 10);
  }

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return "";
}

function existingTime(value: unknown) {
  if (typeof value === "string") {
    return value.slice(0, 5);
  }

  return "";
}

async function findExisting(
  customerId: string,
  checkoutKey: string
): Promise<ExistingOrder | null> {
  const result = await db.execute(sql`
    SELECT
      o.id,
      o.fulfillment_type,
      o.reservation_id,
      o.delivery_date,

      TO_CHAR(
        o.delivery_time,
        'HH24:MI'
      ) AS delivery_time,

      o.delivery_address_snapshot,
      o.delivery_fee,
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

  return (
    (result.rows[0] as ExistingOrder | undefined) ??
    null
  );
}

function existingResponse(
  order: ExistingOrder,
  checkout: DeliveryCheckout
) {
  const matches =
    order.fulfillment_type === "delivery" &&
    order.reservation_id === null &&
    existingDate(order.delivery_date) ===
      checkout.delivery_date &&
    existingTime(order.delivery_time) ===
      checkout.delivery_time &&
    String(order.notes ?? "") === checkout.notes &&
    sameItems(
      normalizedItems(order.items),
      checkout.items
    );

  if (!matches) {
    return fail(
      "This checkout key belongs to a different order. Start a new checkout attempt.",
      409
    );
  }

  return respond({
    message: "This checkout was already processed.",
    duplicate: true,
    order: {
      id: order.id,
      fulfillment_type: "delivery",
      reservation_id: null,
      delivery_date: existingDate(
        order.delivery_date
      ),
      delivery_time: existingTime(
        order.delivery_time
      ),
      delivery_fee: order.delivery_fee,
      total: order.total,
      status: order.status,
      created_at: order.created_at,
    },
    orderId: order.id,
  });
}

async function getCustomerAddress(
  customerId: string
): Promise<DeliveryAddress | null> {
  const result = await db.execute(sql`
    SELECT
      recipient_name,
      phone_number,
      address_line_1,
      address_line_2,
      area,
      city,
      postal_code,
      delivery_instructions

    FROM customer_delivery_addresses

    WHERE customer_id = ${customerId}

    LIMIT 1
  `);

  const address = result.rows[0];

  if (!address) return null;

  return {
    recipient_name: String(
      address.recipient_name ?? ""
    ).trim(),

    phone_number: String(
      address.phone_number ?? ""
    ).trim(),

    address_line_1: String(
      address.address_line_1 ?? ""
    ).trim(),

    address_line_2:
      address.address_line_2 == null
        ? null
        : String(address.address_line_2),

    area: String(address.area ?? "").trim(),

    city: String(address.city ?? "").trim(),

    postal_code:
      address.postal_code == null
        ? null
        : String(address.postal_code),

    delivery_instructions:
      address.delivery_instructions == null
        ? null
        : String(address.delivery_instructions),
  };
}

function databaseCode(error: unknown): string {
  if (!error || typeof error !== "object") {
    return "";
  }

  const value = error as {
    code?: unknown;
    cause?: unknown;
  };

  if (typeof value.code === "string") {
    return value.code;
  }

  if (value.cause && value.cause !== error) {
    return databaseCode(value.cause);
  }

  return "";
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (
      !session ||
      (session.user.role ?? "user") !== "user"
    ) {
      return fail(
        "Please sign in as a customer to order.",
        401
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return fail("Invalid JSON request.", 400);
    }

    const validation = validateCheckout(body);

    if (!validation.valid) {
      return fail(validation.error, 400);
    }

    const checkout = validation.data;
    const customerId = session.user.id;

    // 1. Resolve previously completed checkouts
    // before checking today's delivery availability.

    const previous = await findExisting(
      customerId,
      checkout.checkout_key
    );

    if (previous) {
      return existingResponse(previous, checkout);
    }

    // 2. Read delivery configuration.
    // Missing or disabled configuration fails closed.

    const policy = getDeliveryPolicy();

    if (!policy.enabled) {
      return fail(
        "Home delivery is currently unavailable.",
        503
      );
    }

    // 3. Retrieve address from the authenticated
    // customer's saved account settings.

    const address = await getCustomerAddress(
      customerId
    );

    if (!address) {
      return fail(
        "Save a delivery address in Account Settings before ordering.",
        400
      );
    }

    if (
      !address.recipient_name ||
      !address.phone_number ||
      !address.address_line_1 ||
      !address.area ||
      !address.city
    ) {
      return fail(
        "Please complete your saved delivery address.",
        400
      );
    }

    // 4. Validate location, operating hours,
    // and scheduled delivery time.

    const deliveryCheck = validateDeliveryRequest(
      {
        city: address.city,
        area: address.area,
      },
      {
        delivery_date: checkout.delivery_date,
        delivery_time: checkout.delivery_time,
      },
      policy
    );

    if (!deliveryCheck.ok) {
      return fail(deliveryCheck.error, 400);
    }

    const deliveryFee = deliveryCheck.deliveryFee;

    // 5. Prepare a copy of the address.
    // Future account edits won't change this order.

    const addressSnapshot = JSON.stringify(address);

    const requestedItems = JSON.stringify(
      checkout.items
    );

    const requestedCount = checkout.items.length;

    // 6. Create the order and all its items within
    // one database statement.
    //
    // Menu prices are read from Neon.
    // The client cannot supply trusted prices.
    //
    // Delivery fee is included exactly once:
    //
    // total = dish subtotal + delivery fee
    //
    // The unique checkout key prevents duplicates.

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

      priced_items AS MATERIALIZED (
        SELECT
          m.id AS menu_item_id,
          m.name AS item_name,
          ri.quantity,
          m.price::numeric AS unit_price,

          (
            m.price::numeric * ri.quantity
          ) AS line_total

        FROM requested_items ri

        INNER JOIN menu_items m
          ON m.id = ri.menu_item_id

        WHERE m.is_available = TRUE
          AND m.is_published = TRUE
          AND m.price IS NOT NULL
          AND m.price::numeric > 0
      ),

      totals AS MATERIALIZED (
        SELECT
          COUNT(*)::integer AS item_count,
          COALESCE(
            SUM(line_total),
            0
          )::numeric AS subtotal

        FROM priced_items
      ),

      created_order AS (
        INSERT INTO restaurant_orders (
          customer_id,
          reservation_id,
          fulfillment_type,
          delivery_date,
          delivery_time,
          delivery_address_snapshot,
          delivery_fee,
          status,
          total,
          notes,
          checkout_key,
          created_at,
          updated_at
        )

        SELECT
          ${customerId},
          NULL,
          'delivery',
          ${checkout.delivery_date}::date,
          ${checkout.delivery_time}::time,
          ${addressSnapshot}::jsonb,
          ${deliveryFee}::numeric,
          'pending',
          (
            totals.subtotal +
            ${deliveryFee}::numeric
          ),
          ${checkout.notes},
          ${checkout.checkout_key}::uuid,
          NOW(),
          NOW()

        FROM totals

        WHERE totals.item_count =
          ${requestedCount}

          AND totals.subtotal > 0

        ON CONFLICT (
          customer_id,
          checkout_key
        )

        WHERE checkout_key IS NOT NULL

        DO NOTHING

        RETURNING
          id,
          fulfillment_type,
          reservation_id,
          delivery_date,

          TO_CHAR(
            delivery_time,
            'HH24:MI'
          ) AS delivery_time,

          delivery_fee,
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
        o.fulfillment_type,
        o.reservation_id,
        o.delivery_date,
        o.delivery_time,
        o.delivery_fee,
        o.total,
        o.status,
        o.created_at,

        (
          SELECT COUNT(*)::integer
          FROM created_items
        ) AS saved_item_count

      FROM created_order o
    `);

    // 7. Success

    if (result.rows.length > 0) {
      const order = result.rows[0];

      if (
        Number(order.saved_item_count) !==
        requestedCount
      ) {
        console.error(
          "Unexpected delivery order item count:",
          order
        );

        return fail(
          "Order verification failed. Check your order history before trying again.",
          500
        );
      }

      return respond(
        {
          message:
            "Your delivery order was placed successfully.",
          duplicate: false,
          order: {
            id: order.id,
            fulfillment_type: "delivery",
            reservation_id: null,
            delivery_date: existingDate(
              order.delivery_date
            ),
            delivery_time: order.delivery_time,
            delivery_fee: order.delivery_fee,
            total: order.total,
            status: order.status,
            created_at: order.created_at,
          },
          orderId: order.id,
        },
        201
      );
    }

    // 8. Handle two simultaneous submissions
    // sharing the same checkout key.

    const concurrent = await findExisting(
      customerId,
      checkout.checkout_key
    );

    if (concurrent) {
      return existingResponse(
        concurrent,
        checkout
      );
    }

    return fail(
      "Unable to place the delivery order. Check that your selected dishes are available and try again.",
      409
    );
  } catch (error) {
    const code = databaseCode(error);

    if (code === "23514") {
      return fail(
        "The order does not meet the restaurant's validation rules.",
        400
      );
    }

    if (code === "23503") {
      return fail(
        "A selected menu item or customer record is no longer available.",
        409
      );
    }

    if (code === "23505") {
      return fail(
        "This checkout may already have been processed. Check your order history.",
        409
      );
    }

    console.error(
      "Savoria delivery checkout error:",
      error
    );

    return fail(
      "Unable to process your delivery order. Please try again.",
      500
    );
  }
}