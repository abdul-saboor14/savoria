import type { ReactNode } from "react";
import Link from "next/link";

import {
  ArrowLeft,
  CalendarDays,
  LayoutDashboard,
  ShoppingBag,
  UserRound,
  UtensilsCrossed,
} from "lucide-react";

import LogoutButton from "@/components/LogoutButton";

const accountLinks = [
  {
    label: "Dashboard",
    href: "/account/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "My Orders",
    href: "/account/orders",
    icon: ShoppingBag,
  },
  {
    label: "My Reservations",
    href: "/reservations",
    icon: CalendarDays,
  },
  {
    label: "Profile Settings",
    href: "/account",
    icon: UserRound,
  },
];

export default function AccountLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F8F4ED]">
      {/* SHARED CUSTOMER NAVIGATION */}

      <nav
        aria-label="Customer account navigation"
        className="sticky top-0 z-40 border-b border-[#E7D9CA] bg-[#FFFCF8]"
      >
        <div className="mx-auto max-w-7xl px-4 py-4 md:px-8">
          {/* TOP NAVIGATION */}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2E3D7] text-[#B96B4B]">
                <UserRound size={20} />
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#B96B4B]">
                  Savoria
                </p>

                <p className="text-sm font-semibold text-[#211A17]">
                  My Account
                </p>
              </div>
            </div>

            {/* RIGHT SIDE ACTIONS */}

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-lg border border-[#E7D9CA] px-4 py-2.5 text-xs font-semibold text-[#655A53] transition hover:border-[#B96B4B] hover:text-[#B96B4B]"
              >
                <ArrowLeft size={15} />
                Restaurant Homepage
              </Link>

              {/* CUSTOMER LOGOUT */}

              <LogoutButton redirectTo="/login" />
            </div>
          </div>

          {/* ACCOUNT NAVIGATION LINKS */}

          <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-1">
            {accountLinks.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#E7D9CA] bg-white px-4 py-3 text-xs font-semibold text-[#655A53] transition hover:border-[#B96B4B] hover:bg-[#F4EDE3] hover:text-[#B96B4B]"
                >
                  <Icon size={17} />
                  {item.label}
                </Link>
              );
            })}

            <Link
              href="/menu"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#B96B4B] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#A65B3C]"
            >
              <UtensilsCrossed size={17} />
              Explore Menu
            </Link>
          </div>
        </div>
      </nav>

      {/* EXISTING CUSTOMER ACCOUNT PAGES */}

      {children}
    </div>
  );
}