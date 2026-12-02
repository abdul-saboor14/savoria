import type { ReactNode } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  ArrowRight,
  KeyRound,
  ShieldCheck,
} from "lucide-react";

import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Only the Main Administrator may access
  // this settings layout.

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/admin/login");
  }

  const role = session.user.role ?? "user";

  if (role === "menu_editor") {
    redirect("/editor");
  }

  if (role === "waiter") {
    redirect("/waiter");
  }

  if (role !== "admin") {
    redirect("/account/dashboard");
  }

  return (
    <div className="min-h-screen bg-[#F8F4ED]">
      {/* ADMIN SECURITY SHORTCUT */}

      <section className="border-b border-[#E6D8CB] bg-[#FFFCF8]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-5">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F2E3D7] text-[#B96B4B]">
              <KeyRound size={24} />
            </div>

            <div>
              <p className="font-serif text-xl text-[#211A17]">
                Account Security
              </p>

              <p className="mt-1 text-xs text-[#80756D]">
                Manage administrator and staff passwords.
              </p>
            </div>
          </div>

          <Link
            href="/admin/security"
            className="inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#A65B3C]"
          >
            <ShieldCheck size={17} />
            Security & Passwords
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      {/* EXISTING RESTAURANT SETTINGS */}

      {children}
    </div>
  );
}