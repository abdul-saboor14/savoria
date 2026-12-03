"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ShoppingBag,
  ClipboardList,
  Clock3,
  CheckCircle2,
  XCircle,
  ChefHat,
  Loader2,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  UtensilsCrossed,
  CalendarDays,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type OrderItem = {
  id: number | string;
  menu_item_id: number | string | null;
  name: string;
  quantity: number;
  unit_price: number | string;
};

type CustomerOrder = {
  id: number | string;
  status: string;
  total: number | string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
};

function formatPrice(value: number | string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "Price unavailable";
  }

  return `PKR ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleString("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getStatusStyles(status: string) {
  switch (status) {
    case "pending":
      return {
        background: "#FFF3DA",
        color: "#95651B",
        label: "Pending",
      };

    case "confirmed":
      return {
        background: "#E4EFFC",
        color: "#285D9B",
        label: "Confirmed",
      };

    case "preparing":
      return {
        background: "#FCE9DB",
        color: "#A45D2C",
        label: "Preparing",
      };

    case "completed":
      return {
        background: "#E4F3E5",
        color: "#357548",
        label: "Completed",
      };

    case "cancelled":
      return {
        background: "#FBE5E5",
        color: "#A43E3E",
        label: "Cancelled",
      };

    default:
      return {
        background: "#EFEAE5",
        color: "#6D625B",
        label: status,
      };
  }
}

const statusFilters = [
  "all",
  "pending",
  "confirmed",
  "preparing",
  "completed",
  "cancelled",
];

export default function CustomerOrdersPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  const role = session?.user.role ?? "user";
  const isCustomer = Boolean(session) && role === "user";

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/orders", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to retrieve your orders."
        );
      }

      setOrders(
        Array.isArray(result.orders) ? result.orders : []
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading orders."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionLoading) return;

    if (!session) {
      router.replace("/login");
      return;
    }

    if (!isCustomer) {
      router.replace(
        role === "admin"
          ? "/admin"
          : role === "menu_editor"
            ? "/editor"
            : "/"
      );

      return;
    }

    void loadOrders();
  }, [
    sessionLoading,
    session,
    isCustomer,
    role,
    router,
    loadOrders,
  ]);

  const filteredOrders = orders.filter(
    (order) =>
      activeFilter === "all" ||
      order.status === activeFilter
  );

  const pendingCount = orders.filter(
    (order) => order.status === "pending"
  ).length;

  const activeCount = orders.filter(
    (order) =>
      order.status === "confirmed" ||
      order.status === "preparing"
  ).length;

  const completedCount = orders.filter(
    (order) => order.status === "completed"
  ).length;

  if (sessionLoading || !session || !isCustomer) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F4EDE3]">
        <div className="flex items-center gap-3 text-[#80756D]">
          <Loader2
            size={26}
            className="animate-spin text-[#B96B4B]"
          />

          <span>Verifying your account...</span>
        </div>
      </main>
    );
  }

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

          <nav className="flex flex-wrap items-center gap-5">
            <Link
              href="/account"
              className="inline-flex items-center gap-2 text-sm text-[#E6D5C9] hover:text-white"
            >
              <ArrowLeft size={17} />
              My Account
            </Link>

            <Link
              href="/menu"
              className="inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3 text-xs font-bold text-white transition hover:bg-[#A65B3C]"
            >
              Explore Menu
              <ArrowRight size={16} />
            </Link>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="bg-[#30231E] px-6 py-16 text-center text-white md:py-20">
        <div className="mx-auto max-w-3xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.3em] text-[#D99B74]">
            Savoria Customer Portal
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            My{" "}
            <em className="text-[#D99B74]">
              Orders.
            </em>
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            Follow your dining journey, review your
            favourite dishes, and stay updated on
            your restaurant orders.
          </p>
        </div>
      </section>

      {/* CONTENT */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        {/* INTRO */}

        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Your Order History
            </p>

            <h2 className="font-serif text-3xl md:text-5xl">
              Welcome,{" "}
              <em className="text-[#B96B4B]">
                {session.user.name}.
              </em>
            </h2>

            <p className="mt-4 text-sm leading-7 text-[#80756D]">
              View your previous and current Savoria orders.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={loading}
            className="inline-flex items-center gap-3 rounded-lg border border-[#D8C9BA] bg-white px-5 py-3 text-sm font-semibold transition hover:bg-[#F4EDE3] disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? "animate-spin" : ""}
            />

            Refresh Orders
          </button>
        </div>

        {/* ERROR */}

        {error && (
          <div
            role="alert"
            className="mb-8 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle
              size={21}
              className="shrink-0"
            />

            {error}
          </div>
        )}

        {/* SUMMARY CARDS */}

        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard
            title="Total Orders"
            value={orders.length}
            icon={<ShoppingBag size={23} />}
          />

          <SummaryCard
            title="Pending"
            value={pendingCount}
            icon={<Clock3 size={23} />}
          />

          <SummaryCard
            title="In Progress"
            value={activeCount}
            icon={<ChefHat size={23} />}
          />

          <SummaryCard
            title="Completed"
            value={completedCount}
            icon={<CheckCircle2 size={23} />}
          />
        </div>

        {/* FILTER BAR */}

        <div className="mb-8 flex flex-wrap gap-3">
          {statusFilters.map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setActiveFilter(filter)}
              aria-pressed={activeFilter === filter}
              className={`rounded-full px-5 py-3 text-xs font-bold capitalize transition ${
                activeFilter === filter
                  ? "bg-[#B96B4B] text-white"
                  : "border border-[#E0D4C7] bg-white text-[#80756D] hover:border-[#B96B4B]"
              }`}
            >
              {filter === "all" ? "All Orders" : filter}
            </button>
          ))}
        </div>

        {/* ORDER CONTENT */}

        {loading ? (
          <div className="flex min-h-[300px] items-center justify-center gap-3">
            <Loader2
              size={30}
              className="animate-spin text-[#B96B4B]"
            />

            <p className="text-sm text-[#80756D]">
              Loading your orders...
            </p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <section className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] px-6 py-20 text-center">
            <div className="mx-auto mb-7 flex h-24 w-24 items-center justify-center rounded-full bg-[#F1E1D4] text-[#B96B4B]">
              <ClipboardList size={44} strokeWidth={1.4} />
            </div>

            <h3 className="font-serif text-3xl md:text-4xl">
              {orders.length === 0
                ? "No orders just yet."
                : "No orders match this status."}
            </h3>

            <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-[#80756D]">
              {orders.length === 0
                ? "Your dining journey starts with something delicious. Explore the menu and discover your next favourite dish."
                : "Try another status filter to view your orders."}
            </p>

            {orders.length === 0 && (
              <Link
                href="/menu"
                className="mt-8 inline-flex items-center gap-3 rounded-lg bg-[#B96B4B] px-7 py-4 text-sm font-bold text-white"
              >
                Explore Our Menu
                <ArrowRight size={18} />
              </Link>
            )}
          </section>
        ) : (
          <div className="space-y-7">
            {filteredOrders.map((order) => {
              const status = getStatusStyles(order.status);

              const orderItems = Array.isArray(order.items)
                ? order.items
                : [];

              const quantity = orderItems.reduce(
                (sum, item) =>
                  sum + Number(item.quantity || 0),
                0
              );

              return (
                <article
                  key={String(order.id)}
                  className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]"
                >
                  {/* ORDER HEADER */}

                  <div className="flex flex-wrap items-start justify-between gap-5 border-b border-[#E9DED3] p-6 md:p-8">
                    <div>
                      <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                        Savoria Order
                      </p>

                      <h3 className="font-serif text-3xl">
                        Order #{String(order.id)}
                      </h3>

                      <div className="mt-4 flex flex-wrap gap-5 text-xs text-[#80756D]">
                        <span className="flex items-center gap-2">
                          <CalendarDays size={16} />
                          {formatDate(order.created_at)}
                        </span>

                        <span className="flex items-center gap-2">
                          <UtensilsCrossed size={16} />
                          {quantity} item
                          {quantity === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>

                    <div
                      className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold"
                      style={{
                        backgroundColor: status.background,
                        color: status.color,
                      }}
                    >
                      {order.status === "completed" ? (
                        <CheckCircle2 size={16} />
                      ) : order.status === "cancelled" ? (
                        <XCircle size={16} />
                      ) : (
                        <Clock3 size={16} />
                      )}

                      {status.label}
                    </div>
                  </div>

                  {/* ORDER ITEMS */}

                  <div className="px-6 py-3 md:px-8">
                    {orderItems.map((item) => {
                      const lineTotal =
                        Number(item.unit_price) *
                        Number(item.quantity);

                      return (
                        <div
                          key={String(item.id)}
                          className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9DED3] py-5 last:border-b-0"
                        >
                          <div className="flex min-w-0 items-center gap-4">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#EDE1D5] text-[#B96B4B]">
                              <UtensilsCrossed size={24} />
                            </div>

                            <div>
                              <p className="font-serif text-lg">
                                {item.name}
                              </p>

                              <p className="mt-1 text-xs text-[#80756D]">
                                {item.quantity} ×{" "}
                                {formatPrice(item.unit_price)}
                              </p>
                            </div>
                          </div>

                          <strong className="text-sm text-[#B96B4B]">
                            {formatPrice(lineTotal)}
                          </strong>
                        </div>
                      );
                    })}
                  </div>

                  {/* NOTES */}

                  {order.notes && (
                    <div className="mx-6 rounded-lg bg-[#F4EDE3] p-5 md:mx-8">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                        Special Instructions
                      </p>

                      <p className="whitespace-pre-wrap text-sm leading-7 text-[#80756D]">
                        {order.notes}
                      </p>
                    </div>
                  )}

                  {/* ORDER FOOTER */}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-5 border-t border-[#E9DED3] bg-[#F9F4ED] px-6 py-6 md:px-8">
                    <div>
                      <p className="mb-2 text-xs uppercase tracking-wider text-[#80756D]">
                        Order Total
                      </p>

                      <p className="font-serif text-3xl text-[#B96B4B]">
                        {formatPrice(order.total)}
                      </p>
                    </div>

                    <p className="flex items-center gap-2 text-xs text-[#80756D]">
                      <ShieldCheck
                        size={17}
                        className="text-[#B96B4B]"
                      />

                      Saved in your Savoria account
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* FOOTER NAVIGATION */}

        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/account"
            className="flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowLeft size={18} />
            Back to My Account
          </Link>

          <Link
            href="/menu"
            className="flex items-center gap-2 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white"
          >
            Explore Menu
            <ArrowRight size={18} />
          </Link>
        </div>
      </div>

      {/* FOOTER */}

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

function SummaryCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#E7D9CA] bg-[#FFFCF8] p-6">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#93867B]">
          {title}
        </span>

        <span className="text-[#B96B4B]">
          {icon}
        </span>
      </div>

      <p className="mt-6 font-serif text-4xl text-[#211A17]">
        {value}
      </p>
    </div>
  );
}