import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RestaurantSettings = {
  restaurant_name: string;
  tagline: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  opening_hours: string;
};

const DEFAULT_SETTINGS: RestaurantSettings = {
  restaurant_name: "Savoria",
  tagline: "Beautiful food. Wonderful moments.",
  contact_email: "",
  contact_phone: "",
  address: "",
  opening_hours: "",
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

  if (!session || session.user.role !== "admin") {
    return null;
  }

  return session;
}

function isValidEmail(value: string) {
  if (value.length === 0) {
    return true;
  }

  return (
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

function isValidPhone(value: string) {
  if (value.length === 0) {
    return true;
  }

  return (
    value.length <= 30 &&
    /^\+?[0-9()\s-]{7,30}$/.test(value)
  );
}

function validateSettings(
  value: unknown
):
  | {
      valid: true;
      settings: RestaurantSettings;
    }
  | {
      valid: false;
      error: string;
    } {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {
      valid: false,
      error: "Invalid restaurant settings.",
    };
  }

  const input = value as Record<string, unknown>;

  const fields: (keyof RestaurantSettings)[] = [
    "restaurant_name",
    "tagline",
    "contact_email",
    "contact_phone",
    "address",
    "opening_hours",
  ];

  for (const field of fields) {
    if (typeof input[field] !== "string") {
      return {
        valid: false,
        error: `The ${field} field must contain text.`,
      };
    }
  }

  const settings: RestaurantSettings = {
    restaurant_name: (
      input.restaurant_name as string
    ).trim(),

    tagline: (
      input.tagline as string
    ).trim(),

    contact_email: (
      input.contact_email as string
    ).trim().toLowerCase(),

    contact_phone: (
      input.contact_phone as string
    ).trim(),

    address: (
      input.address as string
    ).trim(),

    opening_hours: (
      input.opening_hours as string
    ).trim(),
  };

  if (
    settings.restaurant_name.length < 2 ||
    settings.restaurant_name.length > 150
  ) {
    return {
      valid: false,
      error:
        "Restaurant name must contain between 2 and 150 characters.",
    };
  }

  if (settings.tagline.length > 250) {
    return {
      valid: false,
      error: "Tagline cannot exceed 250 characters.",
    };
  }

  if (!isValidEmail(settings.contact_email)) {
    return {
      valid: false,
      error: "Please enter a valid contact email.",
    };
  }

  if (!isValidPhone(settings.contact_phone)) {
    return {
      valid: false,
      error: "Please enter a valid contact phone number.",
    };
  }

  if (settings.address.length > 500) {
    return {
      valid: false,
      error: "Address cannot exceed 500 characters.",
    };
  }

  if (settings.opening_hours.length > 1000) {
    return {
      valid: false,
      error:
        "Opening hours cannot exceed 1000 characters.",
    };
  }

  return {
    valid: true,
    settings,
  };
}

// ==================================================
// GET — READ RESTAURANT SETTINGS
// ==================================================
//
// Main Admin access only.
//
// Returns saved settings or sensible defaults
// when no configuration record exists yet.
// ==================================================

export async function GET() {
  try {
    const session = await getAdminSession();

    if (!session) {
      return errorResponse(
        "Main Administrator access required.",
        403
      );
    }

    const result = await db.execute(sql`
      SELECT
        id,
        restaurant_name,
        tagline,
        contact_email,
        contact_phone,
        address,
        opening_hours,
        updated_at

      FROM restaurant_settings

      WHERE id = 1

      LIMIT 1
    `);

    if (result.rows.length === 0) {
      return NextResponse.json({
        settings: {
          id: 1,
          ...DEFAULT_SETTINGS,
          updated_at: null,
        },
        configured: false,
      });
    }

    const saved = result.rows[0];

    return NextResponse.json({
      settings: {
        id: 1,

        restaurant_name:
          saved.restaurant_name ??
          DEFAULT_SETTINGS.restaurant_name,

        tagline:
          saved.tagline ??
          DEFAULT_SETTINGS.tagline,

        contact_email:
          saved.contact_email ?? "",

        contact_phone:
          saved.contact_phone ?? "",

        address:
          saved.address ?? "",

        opening_hours:
          saved.opening_hours ?? "",

        updated_at: saved.updated_at,
      },
      configured: true,
    });
  } catch (error) {
    console.error(
      "Restaurant settings retrieval failed:",
      error
    );

    return errorResponse(
      "Unable to retrieve restaurant settings.",
      500
    );
  }
}

// ==================================================
// PATCH — SAVE RESTAURANT SETTINGS
// ==================================================
//
// Main Admin access only.
//
// Validates the complete settings form.
// Creates the singleton settings row if needed.
// Updates the existing row otherwise.
// ==================================================

export async function PATCH(
  request: NextRequest
) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return errorResponse(
        "Main Administrator access required.",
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

    const validation = validateSettings(body);

    if (!validation.valid) {
      return errorResponse(
        validation.error,
        400
      );
    }

    const settings = validation.settings;

    const result = await db.execute(sql`
      INSERT INTO restaurant_settings (
        id,
        restaurant_name,
        tagline,
        contact_email,
        contact_phone,
        address,
        opening_hours,
        updated_at
      )

      VALUES (
        1,
        ${settings.restaurant_name},
        ${settings.tagline},
        ${settings.contact_email},
        ${settings.contact_phone},
        ${settings.address},
        ${settings.opening_hours},
        NOW()
      )

      ON CONFLICT (id)

      DO UPDATE SET
        restaurant_name =
          EXCLUDED.restaurant_name,

        tagline =
          EXCLUDED.tagline,

        contact_email =
          EXCLUDED.contact_email,

        contact_phone =
          EXCLUDED.contact_phone,

        address =
          EXCLUDED.address,

        opening_hours =
          EXCLUDED.opening_hours,

        updated_at = NOW()

      RETURNING
        id,
        restaurant_name,
        tagline,
        contact_email,
        contact_phone,
        address,
        opening_hours,
        updated_at
    `);

    if (result.rows.length === 0) {
      return errorResponse(
        "Restaurant settings could not be saved.",
        500
      );
    }

    return NextResponse.json({
      message:
        "Restaurant settings saved successfully.",

      settings: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Restaurant settings update failed:",
      error
    );

    return errorResponse(
      "Unable to save restaurant settings.",
      500
    );
  }
}