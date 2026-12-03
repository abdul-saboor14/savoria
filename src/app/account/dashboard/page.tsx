"use client";

import {
  useEffect,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarCheck,
  ChevronRight,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  Loader2,
  LogOut,
  ShieldCheck,
  ShoppingBag,
  UserRound,
  UtensilsCrossed,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type DashboardCardProps = {
  title: string;
  description: string;
  href: string;
  action: string;
  icon: ReactNode;
};

function DashboardCard({
  title,
  description,
  href,
  action,
  icon,
}: DashboardCardProps) {
  return (
    <Link
      href={href}
      className="group flex h-full flex-col rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-7 transition-all duration-300 hover:-translate-y-1 hover:border-[#B96B4B] hover:shadow-xl"
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F2E3D7] text-[#B96B4B]">
        {icon}
      </div>

      <h3 className="mt-7 font-serif text-3xl text-[#211A17]">
        {title}
      </h3>

      <p className="mt-4 flex-1 text-sm leading-8 text-[#80756D]">
        {description}
      </p>

      <span className="mt-7 inline-flex items-center gap-3 text-sm font-bold text-[#B96B4B]">
        {action}

        <ArrowRight
          size={19}
          className="transition-transform group-hover:translate-x-1"
        />
      </span>
    </Link>
  );
}

function formatMembershipDate(value: string | Date | undefined) {
  if (!value) {
    return "Savoria Member";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Savoria Member";
  }

  return date.toLocaleDateString("en-PK", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
}

export default function CustomerDashboardPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");

  const role = session?.user.role ?? "user";

  const isCustomer =
    Boolean(session) && role === "user";

  useEffect(() => {
    if (sessionLoading) {
      return;
    }

    if (!session) {
      router.replace("/login");
      return;
    }

    if (role === "admin") {
      router.replace("/admin");
      return;
    }

    if (role === "menu_editor") {
      router.replace("/editor");
    }
  }, [sessionLoading, session, role, router]);

  async function handleLogout() {
    if (loggingOut) {
      return;
    }

    setLoggingOut(true);
    setError("");

    try {
      const result = await authClient.signOut();

      if (result.error) {
        throw new Error(
          result.error.message ||
            "Unable to sign out."
        );
      }

      router.replace("/login");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign out."
      );

      setLoggingOut(false);
    }
  }

  if (sessionLoading || !session || !isCustomer) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED] text-[#211A17]">
        <Loader2
          size={26}
          className="mr-3 animate-spin text-[#B96B4B]"
        />

        Loading your Savoria account...
      </main>
    );
  }

  const firstName =
    session.user.name?.trim().split(/\s+/)[0] ||
    "Guest";

  const memberSince = formatMembershipDate(
    session.user.createdAt
  );

  const cards: DashboardCardProps[] = [
    {
      title: "My Orders",
      description:
        "View your restaurant orders, check their current status, and review your previous purchases.",
      href: "/account/orders",
      action: "View My Orders",
      icon: <ShoppingBag size={29} strokeWidth={1.5} />,
    },
    {
      title: "My Reservations",
      description:
        "Review your dining reservations, see their confirmation status, and manage upcoming bookings.",
      href: "/reservations",
      action: "Manage Reservations",
      icon: <CalendarCheck size={29} strokeWidth={1.5} />,
    },
    {
      title: "Account Settings",
      description:
        "Access your personal profile, account information, and password management features.",
      href: "/account",
      action: "Open Account Settings",
      icon: <UserRound size={29} strokeWidth={1.5} />,
    },
    {
      title: "Explore Our Menu",
      description:
        "Discover Savoria's dishes, explore categories, and add your favourites to your shopping cart.",
      href: "/menu",
      action: "Browse Restaurant Menu",
      icon: (
        <UtensilsCrossed
          size={29}
          strokeWidth={1.5}
        />
      ),
    },
  ];

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      {/* HEADER */}

      <header className="bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link
            href="/"
            className="font-serif text-4xl font-semibold"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-5 text-sm">
            <Link
              href="/menu"
              className="text-[#E6D5C9] transition hover:text-white"
            >
              Menu
            </Link>

            <Link
              href="/reservations"
              className="text-[#E6D5C9] transition hover:text-white"
            >
              Reservations
            </Link>

            <Link
              href="/cart"
              className="text-[#E6D5C9] transition hover:text-white"
            >
              Cart
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              className="inline-flex items-center gap-2 rounded-lg border border-[#B96B4B] px-4 py-3 text-sm font-semibold transition hover:bg-[#B96B4B] disabled:opacity-50"
            >
              {loggingOut ? (
                <Loader2
                  size={17}
                  className="animate-spin"
                />
              ) : (
                <LogOut size={17} />
              )}

              Sign Out
            </button>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="relative overflow-hidden bg-[#30231E] px-6 py-16 text-white md:py-20">
        <div className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full border border-[#B96B4B]/20" />

        <div className="pointer-events-none absolute -bottom-44 right-24 h-80 w-80 rounded-full border border-[#B96B4B]/10" />

        <div className="relative mx-auto max-w-7xl">
          <p className="mb-6 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.3em] text-[#D99B74]">
            <LayoutDashboard size={18} />
            Savoria Member Experience
          </p>

          <h1 className="max-w-4xl font-serif text-5xl leading-tight md:text-7xl">
            Welcome Back,{" "}
            <em className="text-[#D99B74]">
              {firstName}.
            </em>
          </h1>

          <p className="mt-7 max-w-2xl text-sm leading-8 text-[#E8DCD3]">
            Your personal Savoria space. Manage your
            restaurant orders, dining reservations, and
            account details from one beautiful dashboard.
          </p>

          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href="/menu"
              className="inline-flex items-center gap-3 rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C]"
            >
              <UtensilsCrossed size={18} />
              Explore Menu
              <ArrowRight size={17} />
            </Link>

            <Link
              href="/reservations"
              className="inline-flex items-center gap-3 rounded-xl border border-white/25 px-6 py-4 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              <CalendarCheck size={18} />
              Book a Table
            </Link>
          </div>
        </div>
      </section>

      {/* CUSTOMER DASHBOARD */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        {error && (
          <div
            role="alert"
            className="mb-8 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* CUSTOMER SUMMARY */}

        <section className="mb-12 overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
          <div className="flex flex-wrap items-center justify-between gap-6 p-7 md:p-9">
            <div className="flex items-center gap-5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#F2E3D7] text-[#B96B4B]">
                <UserRound size={32} strokeWidth={1.5} />
              </div>

              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                  Your Savoria Account
                </p>

                <h2 className="mt-2 break-words font-serif text-2xl md:text-3xl">
                  {session.user.name}
                </h2>

                <p className="mt-2 break-all text-sm text-[#80756D]">
                  {session.user.email}
                </p>
              </div>
            </div>

            <Link
              href="/account"
              className="inline-flex items-center gap-2 rounded-lg border border-[#D8C9BA] px-5 py-3 text-sm font-semibold transition hover:border-[#B96B4B]"
            >
              Manage Profile
              <ChevronRight size={17} />
            </Link>
          </div>

          <div className="grid gap-5 border-t border-[#E9DED3] bg-[#F9F4ED] p-7 sm:grid-cols-2 md:p-8">
            <div className="flex items-start gap-3">
              <ShieldCheck
                size={22}
                className="shrink-0 text-[#B96B4B]"
              />

              <div>
                <p className="text-xs text-[#80756D]">
                  Account Type
                </p>

                <p className="mt-2 text-sm font-semibold">
                  Savoria Customer
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock3
                size={22}
                className="shrink-0 text-[#B96B4B]"
              />

              <div>
                <p className="text-xs text-[#80756D]">
                  Member Since
                </p>

                <p className="mt-2 text-sm font-semibold">
                  {memberSince}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* QUICK ACCESS */}

        <section>
          <div className="mb-9">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Personal Dashboard
            </p>

            <h2 className="font-serif text-4xl md:text-5xl">
              Everything in One Place
            </h2>

            <p className="mt-5 max-w-xl text-sm leading-8 text-[#80756D]">
              Choose what you'd like to manage today.
              Your restaurant experience is just a click away.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {cards.map((card) => (
              <DashboardCard
                key={card.href}
                {...card}
              />
            ))}
          </div>
        </section>

        {/* ORDERING SECTION */}

        <section className="mt-12 overflow-hidden rounded-2xl bg-[#211A17] p-8 text-white md:p-12">
          <div className="flex flex-col items-start justify-between gap-7 md:flex-row md:items-center">
            <div>
              <p className="mb-4 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
                Your Next Savoria Experience
              </p>

              <h2 className="font-serif text-3xl md:text-4xl">
                Something Delicious Awaits.
              </h2>

              <p className="mt-5 max-w-xl text-sm leading-8 text-[#C6B5A9]">
                Browse our menu, choose your favourite
                dishes, and prepare your next restaurant
                experience.
              </p>
            </div>

            <Link
              href="/cart"
              className="inline-flex shrink-0 items-center gap-3 rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C]"
            >
              <ShoppingBag size={19} />
              Open My Cart
              <ArrowRight size={18} />
            </Link>
          </div>
        </section>

        {/* ACCOUNT NAVIGATION */}

        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowRight
              size={18}
              className="rotate-180"
            />
            Back to Savoria Homepage
          </Link>

          <Link
            href="/account/orders"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ClipboardList size={18} />
            My Order History
            <ArrowRight size={17} />
          </Link>
        </div>
      </div>

      {/* FOOTER */}

      <footer className="bg-[#211A17] px-6 py-10 text-center text-[#E9DED2]">
        <Link
          href="/"
          className="font-serif text-4xl"
        >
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