import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StaffRole = "menu_editor" | "waiter";

type CreateStaffInput = {
  name?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
};

function respond(
  data: Record<string, unknown>,
  status: number
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

function isStaffRole(value: unknown): value is StaffRole {
  return value === "menu_editor" || value === "waiter";
}

export async function POST(request: NextRequest) {
  // 1. Verify the authenticated user on the server.

  const requestHeaders = await headers();

  const session = await auth.api.getSession({
    headers: requestHeaders,
  });

  if (!session) {
    return respond(
      { error: "Authentication required." },
      401
    );
  }

  if (session.user.role !== "admin") {
    return respond(
      { error: "Main Administrator access required." },
      403
    );
  }

  // 2. Read and validate the request.

  let input: CreateStaffInput;

  try {
    input = await request.json();
  } catch {
    return respond(
      { error: "Invalid JSON request." },
      400
    );
  }

  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  ) {
    return respond(
      { error: "Invalid account details." },
      400
    );
  }

  const { name, email, password, role } = input;

  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 100
  ) {
    return respond(
      {
        error:
          "Staff name must contain 2–100 characters.",
      },
      400
    );
  }

  if (
    typeof email !== "string" ||
    email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      email.trim()
    )
  ) {
    return respond(
      { error: "Enter a valid email address." },
      400
    );
  }

  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128
  ) {
    return respond(
      {
        error:
          "Temporary password must contain 12–128 characters.",
      },
      400
    );
  }

  if (!isStaffRole(role)) {
    return respond(
      {
        error:
          "Only Menu Editor and Waiter accounts can be created.",
      },
      400
    );
  }

  // 3. Create the account using Better Auth.
  //
  // Better Auth handles password hashing and
  // credential storage.
  //
  // The role is explicitly restricted above.
  // No role supplied by the browser can create
  // an administrator account.

  try {
    const result = await auth.api.createUser({
      body: {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
      },
      headers: requestHeaders,
    });

    if (!result?.user?.id) {
      return respond(
        { error: "Unable to create staff account." },
        500
      );
    }

    return respond(
      {
        message: "Staff account created successfully.",
        user: {
          id: result.user.id,
          name: result.user.name,
          email: result.user.email,
          role,
        },
      },
      201
    );
  } catch (error) {
    // Do not expose password data, SQL details,
    // or internal authentication errors.

    const status =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
        ? error.statusCode
        : 500;

    if (status === 400 || status === 409 || status === 422) {
      return respond(
        {
          error:
            "Unable to create this account. The email may already be registered or the account details may be invalid.",
        },
        status
      );
    }

    console.error("Staff account creation failed.");

    return respond(
      {
        error:
          "Unable to create staff account. Please try again.",
      },
      500
    );
  }
}