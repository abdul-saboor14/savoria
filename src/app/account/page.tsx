import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  ArrowRight,
  CalendarDays,
  Mail,
  ShieldCheck,
  ShoppingBag,
  UserRound,
} from "lucide-react";

import { auth } from "@/lib/auth";

import CustomerDeliveryAddressForm from "@/components/CustomerDeliveryAddressForm";

export const dynamic = "force-dynamic";

export default async function CustomerAccountPage() {
  // Verify the signed-in customer on the server.

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const role = session.user.role ?? "user";

  if (role !== "user") {
    redirect("/403");
  }

  const customer = session.user;

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      {/* PAGE HEADER */}

      <section className="bg-[#211A17] px-5 py-14 text-white md:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            Savoria Customer Portal
          </p>

          <h1 className="font-serif text-4xl md:text-6xl">
            Account{" "}
            <em className="text-[#D99B74]">
              Settings.
            </em>
          </h1>

          <p className="mt-6 max-w-2xl text-sm leading-8 text-[#E3D8D0]">
            Manage your customer information and
            delivery address for future Savoria orders.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-8 px-5 py-12 md:py-16">
        {/* CUSTOMER DETAILS */}

        <section className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-6 md:p-8">
          <div className="mb-8 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#E8D7C9] text-[#B96B4B]">
              <UserRound size={27} />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#B96B4B]">
                Personal Information
              </p>

              <h2 className="mt-2 font-serif text-3xl">
                My Profile
              </h2>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-xl bg-[#F4EDE3] p-5">
              <div className="mb-3 flex items-center gap-2 text-[#B96B4B]">
                <UserRound size={18} />

                <span className="text-xs font-bold uppercase tracking-wider">
                  Full Name
                </span>
              </div>

              <p className="break-words text-lg font-semibold">
                {customer.name}
              </p>
            </div>

            <div className="rounded-xl bg-[#F4EDE3] p-5">
              <div className="mb-3 flex items-center gap-2 text-[#B96B4B]">
                <Mail size={18} />

                <span className="text-xs font-bold uppercase tracking-wider">
                  Email Address
                </span>
              </div>

              <p className="break-all text-lg font-semibold">
                {customer.email}
              </p>
            </div>
          </div>

          <div className="mt-7 flex items-center gap-3 border-t border-[#E7D9CA] pt-6 text-sm text-[#54775B]">
            <ShieldCheck size={20} />

            <span>
              Signed in as a Savoria Customer
            </span>
          </div>
        </section>

        {/* DELIVERY ADDRESS */}

        <CustomerDeliveryAddressForm />

        {/* CUSTOMER SHORTCUTS */}

        <section className="grid gap-5 md:grid-cols-2">
          <Link
            href="/account/orders"
            className="group rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-7 transition hover:border-[#B96B4B]"
          >
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E8D7C9] text-[#B96B4B]">
              <ShoppingBag size={24} />
            </div>

            <h3 className="font-serif text-2xl">
              My Orders
            </h3>

            <p className="mt-3 text-sm leading-7 text-[#80756D]">
              View your food orders and check their
              current status.
            </p>

            <span className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#B96B4B]">
              View Orders
              <ArrowRight size={17} />
            </span>
          </Link>

          <Link
            href="/reservations"
            className="group rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-7 transition hover:border-[#B96B4B]"
          >
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E8D7C9] text-[#B96B4B]">
              <CalendarDays size={24} />
            </div>

            <h3 className="font-serif text-2xl">
              Table Reservations
            </h3>

            <p className="mt-3 text-sm leading-7 text-[#80756D]">
              View upcoming reservations or request
              a table for your next restaurant visit.
            </p>

            <span className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#B96B4B]">
              Manage Reservations
              <ArrowRight size={17} />
            </span>
          </Link>
        </section>
      </div>
    </main>
  );
}