import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StaffRole = "admin" | "menu_editor";

type MenuInput = {
  id?: unknown;
  name?: unknown;
  description?: unknown;
  category?: unknown;
  price?: unknown;
  image_url?: unknown;
  is_available?: unknown;
  is_published?: unknown;
};

async function getRole(): Promise<string> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  return session?.user.role ?? "user";
}

function isMenuStaff(role: string): role is StaffRole {
  return role === "admin" || role === "menu_editor";
}

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function validId(value: unknown): number | null {
  if (
    typeof value !== "number" &&
    (typeof value !== "string" || !/^[1-9]\d*$/.test(value))
  ) {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validPrice(value: unknown): boolean {
  if (value === null) return true;

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 99999999.99
  ) {
    return false;
  }

  const cents = value * 100;

  return (
    Math.abs(cents - Math.round(cents)) <
    0.000001
  );
}

function hasField(
  body: MenuInput,
  field: keyof MenuInput
): boolean {
  return Object.prototype.hasOwnProperty.call(
    body,
    field
  );
}

async function readBody(
  request: NextRequest
): Promise<MenuInput | null> {
  try {
    const value: unknown = await request.json();

    if (
      value === null ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      return null;
    }

    return value as MenuInput;
  } catch {
    return null;
  }
}

function validateMenuFields(
  body: MenuInput
): string | null {
  if (
    hasField(body, "name") &&
    (
      typeof body.name !== "string" ||
      !body.name.trim() ||
      body.name.trim().length > 150
    )
  ) {
    return "Invalid dish name.";
  }

  if (
    hasField(body, "description") &&
    (
      typeof body.description !== "string" ||
      body.description.length > 5000
    )
  ) {
    return "Invalid description.";
  }

  if (
    hasField(body, "category") &&
    (
      typeof body.category !== "string" ||
      !body.category.trim() ||
      body.category.length > 100
    )
  ) {
    return "Invalid category.";
  }

  if (
    hasField(body, "image_url") &&
    body.image_url !== null &&
    (
      typeof body.image_url !== "string" ||
      body.image_url.length > 2000 ||
      (
        body.image_url !== "" &&
        !/^https:\/\/.+/i.test(body.image_url)
      )
    )
  ) {
    return "A valid HTTPS image URL is required.";
  }

  if (
    hasField(body, "price") &&
    !validPrice(body.price)
  ) {
    return "Invalid dish price.";
  }

  if (
    hasField(body, "is_available") &&
    typeof body.is_available !== "boolean"
  ) {
    return "Invalid availability value.";
  }

  if (
    hasField(body, "is_published") &&
    typeof body.is_published !== "boolean"
  ) {
    return "Invalid publication value.";
  }

  return null;
}

function validateEditorPermissions(
  body: MenuInput
): string | null {
  if (hasField(body, "price")) {
    return "Menu Editors cannot change dish prices.";
  }

  if (hasField(body, "is_published")) {
    return "Menu Editors cannot change publication status.";
  }

  if (hasField(body, "is_available")) {
    return "Menu Editors cannot change dish availability.";
  }

  return null;
}

// =====================================================
// GET — PUBLIC MENU / STAFF MENU
// =====================================================
//
// Customers and waiters see published, available,
// priced dishes.
//
// Admins and editors can also see draft dishes.
// =====================================================

export async function GET() {
  try {
    const role = await getRole();

    const result = isMenuStaff(role)
      ? await db.execute(sql`
          SELECT *
          FROM menu_items
          ORDER BY created_at DESC
          LIMIT 200
        `)
      : await db.execute(sql`
          SELECT *
          FROM menu_items
          WHERE is_published = TRUE
            AND is_available = TRUE
            AND price IS NOT NULL
          ORDER BY category, name
          LIMIT 200
        `);

    return NextResponse.json({
      items: result.rows,
    });
  } catch (err) {
    console.error("Menu retrieval failed", err);

    return error("Unable to load menu.", 500);
  }
}

// =====================================================
// POST — CREATE DISH
// =====================================================
//
// Admin:
// - Full dish creation
// - Can set prices
// - Can set availability
// - Can publish dishes
//
// Menu Editor:
// - Can create dishes
// - Price is always null
// - Dish remains unpublished
// - Availability uses the server default
//
// Waiter / Customer:
// - No creation permission
// =====================================================

export async function POST(request: NextRequest) {
  try {
    const role = await getRole();

    if (!isMenuStaff(role)) {
      return error("Staff access required.", 403);
    }

    const body = await readBody(request);

    if (!body) {
      return error("Invalid JSON request body.", 400);
    }

    if (
      typeof body.name !== "string" ||
      !body.name.trim()
    ) {
      return error("A valid dish name is required.", 400);
    }

    const validationError = validateMenuFields(body);

    if (validationError) {
      return error(validationError, 400);
    }

    if (role === "menu_editor") {
      const permissionError =
        validateEditorPermissions(body);

      if (permissionError) {
        return error(permissionError, 403);
      }
    }

    const name = body.name.trim();

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : "";

    const category =
      typeof body.category === "string"
        ? body.category.trim()
        : "Main Course";

    const imageUrl =
      typeof body.image_url === "string" &&
      body.image_url.trim()
        ? body.image_url.trim()
        : null;

    const price =
      role === "admin" &&
      typeof body.price === "number"
        ? body.price
        : null;

    const isAvailable =
      role === "admin" &&
      typeof body.is_available === "boolean"
        ? body.is_available
        : true;

    const isPublished =
      role === "admin" &&
      body.is_published === true;

    if (isPublished && price === null) {
      return error(
        "Set a price before publishing a dish.",
        400
      );
    }

    const result = await db.execute(sql`
      INSERT INTO menu_items (
        name,
        description,
        category,
        image_url,
        price,
        is_available,
        is_published
      )
      VALUES (
        ${name},
        ${description},
        ${category},
        ${imageUrl},
        ${price},
        ${isAvailable},
        ${isPublished}
      )
      RETURNING *
    `);

    return NextResponse.json(
      {
        message: "Dish created successfully.",
        item: result.rows[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Menu creation failed", err);

    return error("Unable to create dish.", 500);
  }
}

// =====================================================
// PATCH — UPDATE DISH
// =====================================================
//
// Admin:
// - Can edit all supported dish fields
//
// Menu Editor:
// - Can edit names, descriptions, categories,
//   and image URLs
// - Cannot modify prices
// - Cannot modify publication status
// - Cannot modify availability
//
// Authorization is checked before modifying data.
// =====================================================

export async function PATCH(request: NextRequest) {
  try {
    const role = await getRole();

    if (!isMenuStaff(role)) {
      return error("Staff access required.", 403);
    }

    const body = await readBody(request);

    if (!body) {
      return error("Invalid JSON request body.", 400);
    }

    const id = validId(body.id);

    if (id === null) {
      return error("A valid dish ID is required.", 400);
    }

    const validationError = validateMenuFields(body);

    if (validationError) {
      return error(validationError, 400);
    }

    if (role === "menu_editor") {
      const permissionError =
        validateEditorPermissions(body);

      if (permissionError) {
        return error(permissionError, 403);
      }
    }

    const existing = await db.execute(sql`
      SELECT *
      FROM menu_items
      WHERE id = ${id}
      LIMIT 1
    `);

    if (existing.rows.length === 0) {
      return error("Dish not found.", 404);
    }

    const old = existing.rows[0];

    const name =
      typeof body.name === "string"
        ? body.name.trim()
        : String(old.name);

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : String(old.description ?? "");

    const category =
      typeof body.category === "string"
        ? body.category.trim()
        : String(old.category);

    const imageUrl =
      body.image_url === undefined
        ? old.image_url
        : typeof body.image_url === "string"
          ? body.image_url.trim() || null
          : null;

    const price =
      role === "admin" &&
      body.price !== undefined
        ? body.price
        : old.price;

    const isAvailable =
      role === "admin" &&
      body.is_available !== undefined
        ? body.is_available
        : old.is_available;

    const isPublished =
      role === "admin" &&
      body.is_published !== undefined
        ? body.is_published
        : old.is_published;

    if (isPublished && price === null) {
      return error(
        "Set a price before publishing a dish.",
        400
      );
    }

    const result = await db.execute(sql`
      UPDATE menu_items
      SET
        name = ${name},
        description = ${description},
        category = ${category},
        image_url = ${imageUrl},
        price = ${price},
        is_available = ${isAvailable},
        is_published = ${isPublished},
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `);

    if (result.rows.length === 0) {
      return error("Dish not found.", 404);
    }

    return NextResponse.json({
      message: "Dish updated successfully.",
      item: result.rows[0],
    });
  } catch (err) {
    console.error("Menu update failed", err);

    return error("Unable to update dish.", 500);
  }
}

// =====================================================
// DELETE — DELETE DISH
// =====================================================
//
// Admin:
// - Can delete any dish
//
// Menu Editor:
// - Can delete unpublished dishes only
//
// Waiter / Customer:
// - Cannot delete dishes
// =====================================================

export async function DELETE(request: NextRequest) {
  try {
    const role = await getRole();

    if (!isMenuStaff(role)) {
      return error("Staff access required.", 403);
    }

    const body = await readBody(request);

    if (!body) {
      return error("Invalid JSON request body.", 400);
    }

    const id = validId(body.id);

    if (id === null) {
      return error("A valid dish ID is required.", 400);
    }

    const result =
      role === "admin"
        ? await db.execute(sql`
            DELETE FROM menu_items
            WHERE id = ${id}
            RETURNING id
          `)
        : await db.execute(sql`
            DELETE FROM menu_items
            WHERE id = ${id}
              AND is_published = FALSE
            RETURNING id
          `);

    if (result.rows.length === 0) {
      return error(
        "Dish not found or you cannot delete it.",
        404
      );
    }

    return NextResponse.json({
      message: "Dish deleted successfully.",
    });
  } catch (err) {
    console.error("Menu deletion failed", err);

    return error("Unable to delete dish.", 500);
  }
}