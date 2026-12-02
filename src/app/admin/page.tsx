import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  ArrowRight,
  CalendarClock,
  ChefHat,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Table2,
  Users,
  UtensilsCrossed,
} from "lucide-react";

import { auth } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";

export const dynamic = "force-dynamic";

type DashboardSection = {
  title: string;
  description: string;
  href: string;
  icon: React.ComponentType<{
    size?: number;
    strokeWidth?: number;
    className?: string;
  }>;
};

const dashboardSections: DashboardSection[] = [
  {
    title: "Menu Management",
    description:
      "Create dishes, manage prices, control availability, and publish menu items.",
    href: "/admin/menu",
    icon: ChefHat,
  },
  {
    title: "Customer Orders",
    description:
      "Review incoming orders, update their progress, and manage order fulfilment.",
    href: "/admin/orders",
    icon: ClipboardList,
  },
  {
    title: "Table Reservations",
    description:
      "Review bookings, confirm reservations, and manage customer requests.",
    href: "/admin/reservations",
    icon: CalendarClock,
  },
  {
    title: "Restaurant Tables",
    description:
      "Manage restaurant tables, seating capacity, and table availability.",
    href: "/admin/tables",
    icon: Table2,
  },
  {
    title: "Reservation Hours",
    description:
      "Configure booking windows, operating days, and available reservation times.",
    href: "/admin/reservation-hours",
    icon: Clock3,
  },
  {
    title: "Staff Management",
    description:
      "Manage Menu Editor and Waiter accounts and control staff access.",
    href: "/admin/staff",
    icon: Users,
  },
  {
    title: "Restaurant Settings",
    description:
      "Manage restaurant information, preferences, and operational settings.",
    href: "/admin/settings",
    icon: Settings,
  },
];

export default async function AdminDashboardPage() {
  // =================================================
  // SERVER-SIDE AUTHENTICATION
  // =================================================
  //
  // Only authenticated Main Administrators may
  // access this dashboard.
  //
  // Do not rely on hiding navigation links alone.
  // =================================================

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

  const adminName = session.user.name || "Administrator";

  return (
    <main className="min-h-screen bg-[#F4EDE3] text-[#211A17]">
      {/* ============================================
          HEADER
      ============================================ */}

      <header className="border-b border-white/10 bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link
            href="/"
            className="font-serif text-4xl font-semibold tracking-tight"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <div className="flex flex-wrap items-center gap-5">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#E8B092]">
              <ShieldCheck size={18} />
              Main Administrator
            </span>

            <Link
              href="/"
              className="text-sm text-[#E6D5C9] transition hover:text-white"
            >
              View Restaurant
            </Link>

            <Link
              href="/admin/settings"
              className="inline-flex items-center gap-2 rounded-lg border border-[#B96B4B] px-4 py-2.5 text-sm font-semibold transition hover:bg-[#B96B4B]"
            >
              <Settings size={17} />
              Settings
            </Link>

            {/* MAIN ADMIN LOGOUT */}

            <LogoutButton redirectTo="/admin/login" />
          </div>
        </div>
      </header>

      {/* ============================================
          DASHBOARD HERO
      ============================================ */}

      <section className="relative overflow-hidden bg-[#30231E] px-6 py-16 text-white md:py-20">
        <div className="pointer-events-none absolute -right-24 -top-40 h-96 w-96 rounded-full border border-[#B96B4B]/20" />

        <div className="pointer-events-none absolute -bottom-40 left-10 h-80 w-80 rounded-full border border-[#B96B4B]/10" />

        <div className="relative mx-auto max-w-7xl">
          <p className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            <LayoutDashboard size={18} />
            Restaurant Management Suite
          </p>

          <h1 className="font-serif text-5xl leading-tight md:text-7xl">
            Admin{" "}
            <em className="text-[#D99B74]">
              Dashboard.
            </em>
          </h1>

          <p className="mt-7 max-w-2xl text-sm leading-8 text-[#E8DCD3]">
            Welcome back, {adminName}. Manage every
            aspect of Savoria from your private
            administrator workspace.
          </p>

          <div className="mt-9 inline-flex items-center gap-4 rounded-xl border border-white/15 bg-white/5 px-6 py-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#B96B4B]/20 text-[#D99B74]">
              <ShieldCheck size={25} />
            </div>

            <div>
              <p className="text-sm font-semibold">
                Administrator Access
              </p>

              <p className="mt-1 text-xs text-[#C6B5A9]">
                Authenticated Main Admin Session
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================
          DASHBOARD CONTENT
      ============================================ */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Management Overview
            </p>

            <h2 className="font-serif text-4xl md:text-5xl">
              Your Workspace
            </h2>

            <p className="mt-5 max-w-2xl text-sm leading-7 text-[#80756D]">
              Access menu operations, customer bookings,
              restaurant orders, staff permissions and
              configuration from one central dashboard.
            </p>
          </div>

          <Link
            href="/menu"
            className="inline-flex items-center gap-2 rounded-lg border border-[#D8C9BA] bg-[#FFFCF8] px-5 py-3.5 text-sm font-semibold transition hover:border-[#B96B4B]"
          >
            <UtensilsCrossed size={18} />
            View Public Menu
          </Link>
        </div>

        {/* MANAGEMENT FEATURE CARDS */}

        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {dashboardSections.map((section) => {
            const Icon = section.icon;

            return (
              <Link
                key={section.href}
                href={section.href}
                className="group flex min-h-72 flex-col rounded-2xl border border-[#E6D8CB] bg-[#FFFCF8] p-8 transition duration-200 hover:border-[#B96B4B] hover:shadow-xl hover:shadow-[#211A17]/5"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F2E3D7] text-[#B96B4B] transition group-hover:bg-[#B96B4B] group-hover:text-white">
                  <Icon size={30} strokeWidth={1.5} />
                </div>

                <h3 className="mt-7 font-serif text-3xl">
                  {section.title}
                </h3>

                <p className="mt-4 flex-1 text-sm leading-7 text-[#80756D]">
                  {section.description}
                </p>

                <span className="mt-7 inline-flex items-center gap-3 text-sm font-bold text-[#B96B4B]">
                  Open Management
                  <ArrowRight
                    size={19}
                    className="transition group-hover:translate-x-1"
                  />
                </span>
              </Link>
            );
          })}
        </div>

        {/* ============================================
            QUICK ACCESS
        ============================================ */}

        <section className="mt-12 overflow-hidden rounded-2xl bg-[#211A17] text-[#F4EDE3]">
          <div className="grid gap-8 p-8 md:grid-cols-[1fr_auto] md:items-center md:p-12">
            <div>
              <p className="mb-4 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
                Quick Access
              </p>

              <h2 className="font-serif text-3xl md:text-4xl">
                Ready to manage today's service?
              </h2>

              <p className="mt-5 max-w-2xl text-sm leading-8 text-[#C6B5A9]">
                Review restaurant reservations and customer
                orders before service begins.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/admin/reservations"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#B96B4B] px-5 py-4 text-sm font-semibold text-white transition hover:bg-[#B96B4B]"
              >
                <CalendarClock size={18} />
                Reservations
              </Link>

              <Link
                href="/admin/orders"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-4 text-sm font-semibold text-white transition hover:bg-[#A65B3C]"
              >
                <ClipboardList size={18} />
                Orders
              </Link>
            </div>
          </div>
        </section>

        {/* ============================================
            SECURITY NOTE
        ============================================ */}

        <section className="mt-12 rounded-2xl border border-[#E6D8CB] bg-[#FFFCF8] p-8">
          <div className="flex items-start gap-4">
            <ShieldCheck
              size={26}
              className="shrink-0 text-[#B96B4B]"
            />

            <div>
              <h3 className="font-serif text-2xl">
                Protected Management Workspace
              </h3>

              <p className="mt-4 text-sm leading-7 text-[#80756D]">
                This dashboard requires an authenticated
                Main Administrator account. Menu Editors,
                Waiters and Customers are redirected away
                from this page. Individual management APIs
                must also enforce their own access controls.
              </p>
            </div>
          </div>
        </section>

        {/* ============================================
            FOOTER NAVIGATION
        ============================================ */}

        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/"
            className="text-sm font-semibold text-[#B96B4B] hover:underline"
          >
            Back to Savoria Homepage
          </Link>

          <Link
            href="/admin/settings"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B] hover:underline"
          >
            <Settings size={18} />
            Restaurant Settings
          </Link>
        </div>
      </div>

      {/* ============================================
          FOOTER
      ============================================ */}

      <footer className="bg-[#211A17] px-6 py-10 text-center text-[#E9DED2]">
        <Link href="/" className="font-serif text-4xl">
          Savoria
          <span className="text-[#D99B74]">.</span>
        </Link>

        <p className="mt-5 text-xs text-[#BCAA9F]">
          Beautiful food. Wonderful moments.
        </p>

        <p className="mt-7 text-xs text-[#9D9088]">
          © {new Date().getFullYear()} Savoria.
          All rights reserved.
        </p>
      </footer>
    </main>
  );
}