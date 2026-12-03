import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  ShieldCheck,
  LockKeyhole,
  ArrowRight,
  UserCog,
} from "lucide-react";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

type SetupPageProps = {
  searchParams: Promise<{
    error?: string;
  }>;
};

async function createFirstAdmin(formData: FormData) {
  "use server";

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const configuredKey = process.env.ADMIN_SETUP_KEY;
  const suppliedKey = formData.get("setupKey");

  if (
    !configuredKey ||
    configuredKey.length < 32 ||
    typeof suppliedKey !== "string"
  ) {
    redirect("/admin/setup?error=invalid");
  }

  const expected = Buffer.from(configuredKey, "utf8");
  const provided = Buffer.from(suppliedKey, "utf8");

  if (
    expected.length !== provided.length ||
    !timingSafeEqual(expected, provided)
  ) {
    redirect("/admin/setup?error=invalid");
  }

  // Promote the currently authenticated user only if
  // the database does not already contain an admin.
  // Never accept an arbitrary user ID from the browser.
  const result = await db.execute(sql`
    UPDATE "user"
    SET role = 'admin'
    WHERE id = ${session.user.id}
      AND COALESCE(role, 'user') = 'user'
      AND NOT EXISTS (
        SELECT 1
        FROM "user"
        WHERE role = 'admin'
      )
    RETURNING id
  `);

  if (result.rows.length !== 1) {
    redirect("/admin/setup?error=unavailable");
  }

  redirect("/admin/login?setup=complete");
}

export default async function FirstAdminSetupPage({
  searchParams,
}: SetupPageProps) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const params = await searchParams;

  const existingAdmin = await db.execute(sql`
    SELECT id
    FROM "user"
    WHERE role = 'admin'
    LIMIT 1
  `);

  const setupComplete = existingAdmin.rows.length > 0;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F4EDE3] px-5 py-16 text-[#211A17]">
      <div className="w-full max-w-[510px] rounded-2xl border border-[#E3D5C7] bg-[#FFFCF7] p-8 shadow-xl shadow-[#211A17]/10 sm:p-12">
        <Link
          href="/"
          className="font-serif text-4xl font-semibold"
        >
          Savoria<span className="text-[#B96B4B]">.</span>
        </Link>

        <div className="mt-10 flex h-16 w-16 items-center justify-center rounded-xl bg-[#F0DFD3] text-[#B96B4B]">
          <UserCog size={32} />
        </div>

        <p className="mt-8 text-xs font-bold uppercase tracking-[0.24em] text-[#B96B4B]">
          Secure Administration
        </p>

        <h1 className="mt-3 font-serif text-4xl leading-tight">
          First Admin Setup
        </h1>

        <p className="mt-5 text-sm leading-7 text-[#80756D]">
          Activate the first Main Administrator account
          for your Savoria restaurant management system.
        </p>

        {setupComplete ? (
          <div className="mt-8 rounded-lg border border-[#D9C5B7] bg-[#F4EDE3] p-5">
            <ShieldCheck
              size={25}
              className="mb-3 text-[#B96B4B]"
            />

            <h2 className="font-semibold">
              Administrator already configured
            </h2>

            <p className="mt-2 text-sm leading-6 text-[#80756D]">
              The first administrator has already been
              activated. Additional staff must be managed
              through an authorised administrator.
            </p>

            <Link
              href="/admin/login"
              className="mt-5 inline-flex items-center gap-2 font-semibold text-[#B96B4B]"
            >
              Go to Staff Login
              <ArrowRight size={17} />
            </Link>
          </div>
        ) : !session ? (
          <div className="mt-8 rounded-lg bg-[#F4EDE3] p-5">
            <LockKeyhole
              size={24}
              className="mb-3 text-[#B96B4B]"
            />

            <h2 className="font-semibold">
              Sign in first
            </h2>

            <p className="mt-2 text-sm leading-6 text-[#80756D]">
              Sign in to the account you want to make
              Main Admin. Then return to this setup page.
            </p>

            <Link
              href="/login"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3 text-sm font-bold text-white"
            >
              Sign In
              <ArrowRight size={17} />
            </Link>
          </div>
        ) : (
          <form action={createFirstAdmin} className="mt-8">
            <div className="mb-6 rounded-lg bg-[#F4EDE3] p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                Account to activate
              </p>

              <p className="mt-3 font-semibold">
                {session.user.name}
              </p>

              <p className="mt-1 break-all text-sm text-[#80756D]">
                {session.user.email}
              </p>
            </div>

            <label
              htmlFor="setupKey"
              className="mb-3 block text-sm font-semibold"
            >
              Administrator Setup Key
            </label>

            <input
              id="setupKey"
              name="setupKey"
              type="password"
              placeholder="Enter your private setup key"
              autoComplete="off"
              required
              className="w-full rounded-lg border border-[#D8CABC] bg-white px-4 py-4 text-sm outline-none focus:border-[#B96B4B]"
            />

            {params.error && (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700"
              >
                {params.error === "unavailable"
                  ? "Setup could not proceed. An administrator may already exist, or this account is not eligible."
                  : "Invalid or missing setup key."}
              </p>
            )}

            <button
              type="submit"
              className="mt-7 flex w-full items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C]"
            >
              <ShieldCheck size={19} />
              Activate Main Admin
              <ArrowRight size={18} />
            </button>

            <p className="mt-5 text-center text-xs leading-6 text-[#80756D]">
              This one-time action assigns the Main Admin
              role to your currently signed-in account.
            </p>
          </form>
        )}

        <div className="mt-9 border-t border-[#E3D5C7] pt-6">
          <Link
            href="/admin/login"
            className="text-sm font-semibold text-[#B96B4B]"
          >
            Already an administrator? Staff Login
          </Link>
        </div>
      </div>
    </main>
  );
}