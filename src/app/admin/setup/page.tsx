import Link from "next/link";
import { redirect } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  ArrowRight,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  UserRoundPlus,
} from "lucide-react";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SetupPageProps = {
  searchParams: Promise<{
    error?: string;
    success?: string;
  }>;
};

function isValidSetupKey(
  suppliedKey: FormDataEntryValue | null
): boolean {
  const configuredKey = process.env.ADMIN_SETUP_KEY;

  if (
    !configuredKey ||
    configuredKey.length < 32 ||
    typeof suppliedKey !== "string"
  ) {
    return false;
  }

  const expected = Buffer.from(configuredKey, "utf8");
  const received = Buffer.from(suppliedKey, "utf8");

  if (expected.length !== received.length) {
    return false;
  }

  return timingSafeEqual(expected, received);
}

async function adminAlreadyExists(): Promise<boolean> {
  const result = await db.execute(sql`
    SELECT 1
    FROM "user"
    WHERE role = 'admin'
    LIMIT 1
  `);

  return result.rows.length > 0;
}

// ===================================================
// ONE-TIME MAIN ADMIN CREATION
// ===================================================
//
// This form is not part of public registration.
//
// Requirements:
// 1. A private ADMIN_SETUP_KEY must be configured.
// 2. No Main Admin can already exist.
// 3. A new account is created through Better Auth.
// 4. Only the new account can be promoted.
// 5. Setup becomes unavailable after admin creation.
//
// Never accept a role or user ID from the browser.
// ===================================================

async function createFirstAdmin(formData: FormData) {
  "use server";

  if (await adminAlreadyExists()) {
    redirect("/admin/setup?error=already-created");
  }

  const setupKey = formData.get("setupKey");

  if (!isValidSetupKey(setupKey)) {
    redirect("/admin/setup?error=invalid-key");
  }

  const rawName = formData.get("name");
  const rawEmail = formData.get("email");
  const rawPassword = formData.get("password");
  const rawConfirmPassword =
    formData.get("confirmPassword");

  if (
    typeof rawName !== "string" ||
    typeof rawEmail !== "string" ||
    typeof rawPassword !== "string" ||
    typeof rawConfirmPassword !== "string"
  ) {
    redirect("/admin/setup?error=invalid-input");
  }

  const name = rawName.trim();
  const email = rawEmail.trim().toLowerCase();
  const password = rawPassword;
  const confirmPassword = rawConfirmPassword;

  if (
    name.length < 2 ||
    name.length > 100 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    redirect("/admin/setup?error=invalid-input");
  }

  if (
    password.length < 12 ||
    password.length > 128 ||
    password !== confirmPassword
  ) {
    redirect("/admin/setup?error=password");
  }

  // Do not create another account if an administrator
  // has appeared since the page was originally loaded.

  if (await adminAlreadyExists()) {
    redirect("/admin/setup?error=already-created");
  }

  let newUserId: string;

  try {
    // Better Auth creates the account and hashes
    // its password using the configured auth system.
    //
    // This server-side signup does not depend on
    // visiting the public /register page.

    const result = await auth.api.signUpEmail({
      body: {
        name,
        email,
        password,
      },
    });

    if (!result?.user?.id) {
      redirect("/admin/setup?error=creation-failed");
    }

    newUserId = result.user.id;
  } catch {
    redirect("/admin/setup?error=creation-failed");
  }

  try {
    // Promote only the account created above.
    // Never allow the browser to select an account.
    //
    // The NOT EXISTS condition prevents ordinary
    // sequential requests from creating another admin.
    //
    // A database-level uniqueness safeguard will be
    // added separately before production deployment.

    const promotion = await db.execute(sql`
      UPDATE "user"
      SET role = 'admin',
          updated_at = NOW()
      WHERE id = ${newUserId}
        AND COALESCE(role, 'user') = 'user'
        AND NOT EXISTS (
          SELECT 1
          FROM "user"
          WHERE role = 'admin'
        )
      RETURNING id
    `);

    if (promotion.rows.length !== 1) {
      redirect("/admin/setup?error=promotion-failed");
    }
  } catch (error) {
    // Next.js redirect errors must not be swallowed.
    // Any database failure is reported without
    // exposing internal database information.

    if (
      error !== null &&
      typeof error === "object" &&
      "digest" in error &&
      typeof error.digest === "string" &&
      error.digest.startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }

    console.error("Main Admin promotion failed.");

    redirect("/admin/setup?error=promotion-failed");
  }

  redirect("/admin/login?setup=complete");
}

function getErrorMessage(error?: string) {
  switch (error) {
    case "invalid-key":
      return "The administrator setup key is invalid.";

    case "invalid-input":
      return "Please enter a valid name and email address.";

    case "password":
      return "Passwords must match and contain 12–128 characters.";

    case "creation-failed":
      return "Unable to create the administrator account. The email may already be registered.";

    case "promotion-failed":
      return "The account was created, but administrator activation could not be completed. Do not repeat setup until the database status has been checked.";

    case "already-created":
      return "A Main Administrator already exists.";

    default:
      return null;
  }
}

export default async function AdminSetupPage({
  searchParams,
}: SetupPageProps) {
  const params = await searchParams;

  const setupConfigured =
    typeof process.env.ADMIN_SETUP_KEY === "string" &&
    process.env.ADMIN_SETUP_KEY.length >= 32;

  const existingAdmin = await adminAlreadyExists();

  const errorMessage = getErrorMessage(params.error);

  return (
    <main className="min-h-screen bg-[#F4EDE3] px-5 py-16 text-[#211A17]">
      <div className="mx-auto w-full max-w-[560px]">

        {/* BRAND */}

        <Link
          href="/"
          className="font-serif text-4xl font-semibold"
        >
          Savoria
          <span className="text-[#B96B4B]">.</span>
        </Link>

        <div className="mt-10 overflow-hidden rounded-2xl border border-[#E3D5C7] bg-[#FFFCF7] shadow-xl shadow-[#211A17]/10">

          {/* HEADER */}

          <div className="bg-[#211A17] px-8 py-10 text-white sm:px-10">
            <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#B96B4B]/20 text-[#D99B74]">
              <ShieldCheck size={32} />
            </div>

            <p className="mt-8 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
              Secure Restaurant Initialisation
            </p>

            <h1 className="mt-4 font-serif text-4xl">
              Main Admin Setup
            </h1>

            <p className="mt-5 text-sm leading-7 text-[#E0CFC4]">
              Create the first Main Administrator
              account for the Savoria restaurant
              management system.
            </p>
          </div>

          <div className="p-8 sm:p-10">

            {/* EXISTING ADMIN */}

            {existingAdmin ? (
              <div>
                <div className="rounded-xl border border-[#E3D5C7] bg-[#F4EDE3] p-6">
                  <ShieldCheck
                    size={30}
                    className="text-[#B96B4B]"
                  />

                  <h2 className="mt-5 font-serif text-2xl">
                    Administrator Already Configured
                  </h2>

                  <p className="mt-4 text-sm leading-7 text-[#80756D]">
                    Savoria already has a Main
                    Administrator. Initial setup is
                    unavailable for additional accounts.
                  </p>
                </div>

                <Link
                  href="/admin/login"
                  className="mt-7 flex items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white"
                >
                  Go to Admin Login
                  <ArrowRight size={18} />
                </Link>
              </div>
            ) : !setupConfigured ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
                <LockKeyhole
                  size={28}
                  className="text-amber-700"
                />

                <h2 className="mt-4 font-serif text-2xl">
                  Setup Not Configured
                </h2>

                <p className="mt-4 text-sm leading-7 text-amber-900">
                  Add a secure ADMIN_SETUP_KEY
                  environment variable containing at
                  least 32 characters, then restart
                  the application.
                </p>
              </div>
            ) : (
              <div>

                {/* ERROR */}

                {errorMessage && (
                  <div
                    role="alert"
                    className="mb-7 rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700"
                  >
                    {errorMessage}
                  </div>
                )}

                {/* INTRODUCTION */}

                <div className="mb-8 flex items-start gap-4 rounded-xl border border-[#E7D9CA] bg-[#F4EDE3] p-5">
                  <UserRoundPlus
                    size={25}
                    className="shrink-0 text-[#B96B4B]"
                  />

                  <p className="text-xs leading-7 text-[#80756D]">
                    This is a one-time administrator
                    activation. It is separate from
                    customer registration and requires
                    a private setup key.
                  </p>
                </div>

                {/* ADMIN CREATION FORM */}

                <form action={createFirstAdmin}>

                  {/* NAME */}

                  <div className="mb-6">
                    <label
                      htmlFor="admin-name"
                      className="mb-3 block text-sm font-semibold"
                    >
                      Administrator Name
                    </label>

                    <input
                      id="admin-name"
                      name="name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      autoComplete="name"
                      placeholder="Main Administrator"
                      className="w-full rounded-lg border border-[#D8CABC] bg-white px-4 py-4 text-sm outline-none focus:border-[#B96B4B]"
                    />
                  </div>

                  {/* EMAIL */}

                  <div className="mb-6">
                    <label
                      htmlFor="admin-email"
                      className="mb-3 block text-sm font-semibold"
                    >
                      Administrator Email
                    </label>

                    <input
                      id="admin-email"
                      name="email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="email"
                      placeholder="admin@example.com"
                      className="w-full rounded-lg border border-[#D8CABC] bg-white px-4 py-4 text-sm outline-none focus:border-[#B96B4B]"
                    />
                  </div>

                  {/* PASSWORD */}

                  <div className="mb-6">
                    <label
                      htmlFor="admin-password"
                      className="mb-3 block text-sm font-semibold"
                    >
                      Administrator Password
                    </label>

                    <input
                      id="admin-password"
                      name="password"
                      type="password"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      placeholder="Minimum 12 characters"
                      className="w-full rounded-lg border border-[#D8CABC] bg-white px-4 py-4 text-sm outline-none focus:border-[#B96B4B]"
                    />
                  </div>

                  {/* CONFIRM PASSWORD */}

                  <div className="mb-6">
                    <label
                      htmlFor="admin-confirm-password"
                      className="mb-3 block text-sm font-semibold"
                    >
                      Confirm Password
                    </label>

                    <input
                      id="admin-confirm-password"
                      name="confirmPassword"
                      type="password"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      placeholder="Repeat administrator password"
                      className="w-full rounded-lg border border-[#D8CABC] bg-white px-4 py-4 text-sm outline-none focus:border-[#B96B4B]"
                    />
                  </div>

                  {/* SETUP KEY */}

                  <div className="mb-8">
                    <label
                      htmlFor="admin-setup-key"
                      className="mb-3 flex items-center gap-2 text-sm font-semibold"
                    >
                      <KeyRound
                        size={17}
                        className="text-[#B96B4B]"
                      />
                      Private Administrator Setup Key
                    </label>

                    <input
                      id="admin-setup-key"
                      name="setupKey"
                      type="password"
                      required
                      autoComplete="off"
                      placeholder="Enter your private setup key"
                      className="w-full rounded-lg border border-[#D8CABC] bg-white px-4 py-4 text-sm outline-none focus:border-[#B96B4B]"
                    />

                    <p className="mt-3 text-xs leading-6 text-[#80756D]">
                      Enter the secret configured in
                      your environment variables.
                      Never share this key.
                    </p>
                  </div>

                  {/* SUBMIT */}

                  <button
                    type="submit"
                    className="flex w-full items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C]"
                  >
                    <ShieldCheck size={19} />
                    Create Main Administrator
                    <ArrowRight size={19} />
                  </button>
                </form>

                <p className="mt-6 text-center text-xs leading-6 text-[#80756D]">
                  Once activated, the Main Admin
                  account will use the dedicated
                  administrator login page.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* FOOTER */}

        <div className="mt-8 text-center">
          <Link
            href="/admin/login"
            className="text-sm font-semibold text-[#B96B4B] hover:underline"
          >
            Already configured? Admin Login
          </Link>
        </div>
      </div>
    </main>
  );
}