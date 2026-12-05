import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AddressInput = {
  recipient_name: string;
  phone_number: string;
  address_line_1: string;
  address_line_2: string;
  area: string;
  city: string;
  postal_code: string;
  delivery_instructions: string;
};

function response(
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

async function getCustomerSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (
    !session ||
    (session.user.role ?? "user") !== "user"
  ) {
    return null;
  }

  return session;
}

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function readString(
  input: Record<string, unknown>,
  key: keyof AddressInput,
  maximum: number
): string | null {
  const value = input[key];

  if (typeof value !== "string") {
    return null;
  }

  const cleaned = value.trim();

  if (cleaned.length > maximum) {
    return null;
  }

  return cleaned;
}

function validateAddress(
  body: unknown
):
  | { valid: true; address: AddressInput }
  | { valid: false; error: string } {
  if (!isRecord(body)) {
    return {
      valid: false,
      error: "Invalid address information.",
    };
  }

  const recipient_name = readString(
    body,
    "recipient_name",
    150
  );

  const phone_number = readString(
    body,
    "phone_number",
    25
  );

  const address_line_1 = readString(
    body,
    "address_line_1",
    250
  );

  const address_line_2 = readString(
    body,
    "address_line_2",
    250
  );

  const area = readString(body, "area", 150);
  const city = readString(body, "city", 150);

  const postal_code = readString(
    body,
    "postal_code",
    20
  );

  const delivery_instructions = readString(
    body,
    "delivery_instructions",
    500
  );

  if (recipient_name === null || recipient_name.length < 2) {
    return {
      valid: false,
      error: "Recipient name must contain 2–150 characters.",
    };
  }

  if (
    phone_number === null ||
    !/^\+?[0-9][0-9\s()-]{5,23}$/.test(phone_number) ||
    phone_number.replace(/\D/g, "").length < 7
  ) {
    return {
      valid: false,
      error: "Enter a valid contact phone number.",
    };
  }

  if (
    address_line_1 === null ||
    address_line_1.length < 5
  ) {
    return {
      valid: false,
      error: "Enter your house number and street address.",
    };
  }

  if (address_line_2 === null) {
    return {
      valid: false,
      error: "Additional address details are too long.",
    };
  }

  if (area === null || area.length < 2) {
    return {
      valid: false,
      error: "Enter your area or neighbourhood.",
    };
  }

  if (city === null || city.length < 2) {
    return {
      valid: false,
      error: "Enter your delivery city.",
    };
  }

  if (postal_code === null) {
    return {
      valid: false,
      error: "Postal code is too long.",
    };
  }

  if (delivery_instructions === null) {
    return {
      valid: false,
      error: "Delivery instructions are too long.",
    };
  }

  return {
    valid: true,
    address: {
      recipient_name,
      phone_number,
      address_line_1,
      address_line_2,
      area,
      city,
      postal_code,
      delivery_instructions,
    },
  };
}

// =====================================================
// GET — RETRIEVE CUSTOMER'S SAVED ADDRESS
// =====================================================

export async function GET() {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return response(
        {
          error:
            "Customer authentication is required.",
        },
        401
      );
    }

    const result = await db.execute(sql`
      SELECT
        id,
        recipient_name,
        phone_number,
        address_line_1,
        address_line_2,
        area,
        city,
        postal_code,
        delivery_instructions,
        created_at,
        updated_at
      FROM customer_delivery_addresses
      WHERE customer_id = ${session.user.id}
      LIMIT 1
    `);

    return response({
      address: result.rows[0] ?? null,
    });
  } catch (error) {
    console.error(
      "Customer delivery address retrieval failed:",
      error
    );

    return response(
      {
        error: "Unable to load your saved address.",
      },
      500
    );
  }
}

// =====================================================
// PUT — SAVE OR UPDATE DEFAULT DELIVERY ADDRESS
// =====================================================

export async function PUT(request: NextRequest) {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return response(
        {
          error:
            "Customer authentication is required.",
        },
        401
      );
    }

    // Avoid processing excessively large payloads.
    const rawBody = await request.text();

    if (rawBody.length > 10000) {
      return response(
        {
          error: "Address information is too large.",
        },
        413
      );
    }

    let body: unknown;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return response(
        {
          error: "Invalid JSON request.",
        },
        400
      );
    }

    const validation = validateAddress(body);

    if (!validation.valid) {
      return response(
        {
          error: validation.error,
        },
        400
      );
    }

    const address = validation.address;

    // One address per customer.
    //
    // ON CONFLICT updates the existing address.
    // The authenticated customer ID is used,
    // so one customer cannot modify another
    // customer's saved address.

    const result = await db.execute(sql`
      INSERT INTO customer_delivery_addresses (
        customer_id,
        recipient_name,
        phone_number,
        address_line_1,
        address_line_2,
        area,
        city,
        postal_code,
        delivery_instructions,
        created_at,
        updated_at
      )
      VALUES (
        ${session.user.id},
        ${address.recipient_name},
        ${address.phone_number},
        ${address.address_line_1},
        ${address.address_line_2 || null},
        ${address.area},
        ${address.city},
        ${address.postal_code || null},
        ${address.delivery_instructions || null},
        NOW(),
        NOW()
      )
      ON CONFLICT (customer_id)
      DO UPDATE SET
        recipient_name = EXCLUDED.recipient_name,
        phone_number = EXCLUDED.phone_number,
        address_line_1 = EXCLUDED.address_line_1,
        address_line_2 = EXCLUDED.address_line_2,
        area = EXCLUDED.area,
        city = EXCLUDED.city,
        postal_code = EXCLUDED.postal_code,
        delivery_instructions =
          EXCLUDED.delivery_instructions,
        updated_at = NOW()
      RETURNING
        id,
        recipient_name,
        phone_number,
        address_line_1,
        address_line_2,
        area,
        city,
        postal_code,
        delivery_instructions,
        created_at,
        updated_at
    `);

    return response({
      message: "Delivery address saved successfully.",
      address: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Customer delivery address update failed:",
      error
    );

    return response(
      {
        error:
          "Unable to save your delivery address.",
      },
      500
    );
  }
}