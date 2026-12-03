"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Clock3,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  UtensilsCrossed,
  UserRound,
  XCircle,
  CalendarDays,
  Ban,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "completed"
  | "cancelled";

type OrderItem = {
  id: number | string;
  menu_item_id: number | string | null;
  name: string;
  quantity: number;
  unit_price: number | string;
};

type AdminOrder = {
  id: number | string;
  customer_id: string;
  customer_name: string | null;
  customer_email: string | null;
  status: string;
  total: number | string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
};

const statusFilters = [
  "all",
  "pending",
  "confirmed",
  "preparing",
  "completed",
  "cancelled",
] as const;

const statusTransitions: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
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

function isOrderStatus(value: string): value is OrderStatus {
  return Object.prototype.hasOwnProperty.call(
    statusTransitions,
    value
  );
}

function getStatusAppearance(status: string) {
  switch (status) {
    case "pending":
      return {
        label: "Pending",
        background: "#FFF3DA",
        color: "#95651B",
      };

    case "confirmed":
      return {
        label: "Confirmed",
        background: "#E4EFFC",
        color: "#285D9B",
      };

    case "preparing":
      return {
        label: "Preparing",
        background: "#FCE9DB",
        color: "#A45D2C",
      };

    case "completed":
      return {
        label: "Completed",
        background: "#E4F3E5",
        color: "#357548",
      };

    case "cancelled":
      return {
        label: "Cancelled",
        background: "#FBE5E5",
        color: "#A43E3E",
      };

    default:
      return {
        label: status,
        background: "#EFEAE5",
        color: "#6D625B",
      };
  }
}

function getActionLabel(status: OrderStatus) {
  switch (status) {
    case "confirmed":
      return "Confirm Order";

    case "preparing":
      return "Start Preparing";

    case "completed":
      return "Mark Completed";

    case "cancelled":
      return "Cancel Order";

    default:
      return status;
  }
}

export default function AdminOrdersPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  const [updatingId, setUpdatingId] = useState<string | null>(
    null
  );

  const [lastUpdated, setLastUpdated] = useState<string | null>(
    null
  );

  const role = session?.user.role ?? "user";
  const isAdmin = Boolean(session) && role === "admin";

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/orders", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to retrieve restaurant orders."
        );
      }

      if (!Array.isArray(result.orders)) {
        throw new Error("Invalid order response.");
      }

      setOrders(result.orders);
      setLastUpdated(new Date().toLocaleTimeString("en-PK"));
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
      router.replace("/admin/login");
      return;
    }

    if (!isAdmin) {
      router.replace(
        role === "menu_editor" ? "/editor" : "/account"
      );
      return;
    }

    void loadOrders();
  }, [
    sessionLoading,
    session,
    isAdmin,
    role,
    router,
    loadOrders,
  ]);

  async function updateOrderStatus(
    order: AdminOrder,
    nextStatus: OrderStatus
  ) {
    const orderId = String(order.id);

    if (!isOrderStatus(order.status)) return;

    if (
      !statusTransitions[order.status].includes(nextStatus)
    ) {
      setError(
        "This status change is not allowed. Refresh orders."
      );
      return;
    }

    const message =
      nextStatus === "cancelled"
        ? `Are you sure you want to cancel Order #${orderId}?`
        : `Change Order #${orderId} to ${nextStatus}?`;

    if (!window.confirm(message)) return;

    setUpdatingId(orderId);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          id: order.id,
          status: nextStatus,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to update the order."
        );
      }

      setOrders((current) =>
        current.map((existing) =>
          String(existing.id) === orderId
            ? {
                ...existing,
                status: result.order.status,
                updated_at: result.order.updated_at,
              }
            : existing
        )
      );

      setNotice(
        `Order #${orderId} updated to ${nextStatus}.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Order update failed."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesStatus =
        activeFilter === "all" ||
        order.status === activeFilter;

      const searchText = [
        String(order.id),
        order.customer_name ?? "",
        order.customer_email ?? "",
        order.customer_id ?? "",
        ...(Array.isArray(order.items)
          ? order.items.map((item) => item.name)
          : []),
      ]
        .join(" ")
        .toLowerCase();

      return (
        matchesStatus &&
        (!query || searchText.includes(query))
      );
    });
  }, [orders, search, activeFilter]);

  const pendingCount = orders.filter(
    (order) => order.status === "pending"
  ).length;

  const inProgressCount = orders.filter(
    (order) =>
      order.status === "confirmed" ||
      order.status === "preparing"
  ).length;

  const completedCount = orders.filter(
    (order) => order.status === "completed"
  ).length;

  const cancelledCount = orders.filter(
    (order) => order.status === "cancelled"
  ).length;

  if (sessionLoading || !session || !isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED]">
        <div className="flex items-center gap-3 text-[#80756D]">
          <Loader2
            size={27}
            className="animate-spin text-[#B96B4B]"
          />
          Verifying administrator access...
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
              href="/admin"
              className="inline-flex items-center gap-2 text-sm text-[#E6D5C9] hover:text-white"
            >
              <ArrowLeft size={17} />
              Admin Dashboard
            </Link>

            <Link
              href="/admin/menu"
              className="inline-flex items-center gap-2 text-sm text-[#E6D5C9] hover:text-white"
            >
              <UtensilsCrossed size={17} />
              Menu Management
            </Link>

            <span className="rounded-lg border border-[#B96B4B] px-4 py-2.5 text-xs font-semibold text-[#E8B092]">
              Main Admin
            </span>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="bg-[#30231E] px-6 py-16 text-white">
        <div className="mx-auto max-w-7xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.3em] text-[#D99B74]">
            Savoria Management
          </p>

          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h1 className="font-serif text-5xl md:text-7xl">
                Order{" "}
                <em className="text-[#D99B74]">
                  Management.
                </em>
              </h1>

              <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
                Monitor incoming orders, manage kitchen
                progress, and keep your restaurant running
                smoothly.
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-5 py-4">
              <ShieldCheck
                size={25}
                className="text-[#D99B74]"
              />

              <div>
                <p className="text-sm font-semibold">
                  Administrator Access
                </p>

                <p className="mt-1 text-xs text-[#BCAA9F]">
                  Secure order management
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        {/* PAGE CONTROLS */}

        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Restaurant Operations
            </p>

            <h2 className="font-serif text-3xl md:text-5xl">
              Customer Orders
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              Showing up to 100 of the latest restaurant
              orders.
              {lastUpdated && (
                <>
                  {" "}
                  Last refreshed at {lastUpdated}.
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={loading || updatingId !== null}
            className="inline-flex items-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={18}
              className={loading ? "animate-spin" : ""}
            />
            Refresh Orders
          </button>
        </div>

        {/* ALERTS */}

        {error && (
          <div
            role="alert"
            className="mb-7 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle
              size={21}
              className="shrink-0"
            />

            <span className="flex-1">{error}</span>

            <button
              type="button"
              onClick={() => setError("")}
              className="font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-7 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2
              size={21}
              className="shrink-0"
            />

            <span className="flex-1">{notice}</span>

            <button
              type="button"
              onClick={() => setNotice("")}
              className="font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* STATISTICS */}

        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Total Orders"
            value={orders.length}
            icon={<ShoppingBag size={23} />}
          />

          <StatCard
            label="Pending"
            value={pendingCount}
            icon={<Clock3 size={23} />}
          />

          <StatCard
            label="In Progress"
            value={inProgressCount}
            icon={<ChefHat size={23} />}
          />

          <StatCard
            label="Completed"
            value={completedCount}
            icon={<CheckCircle2 size={23} />}
          />

          <StatCard
            label="Cancelled"
            value={cancelledCount}
            icon={<XCircle size={23} />}
          />
        </div>

        {/* FILTERS */}

        <div className="mb-8 rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-5 md:p-7">
          <div className="relative mb-6 max-w-xl">
            <Search
              size={19}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#B96B4B]"
            />

            <input
              type="search"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search order number, customer, email or dish..."
              aria-label="Search restaurant orders"
              className="w-full rounded-xl border border-[#E0D4C7] bg-white py-4 pl-12 pr-4 text-sm outline-none focus:border-[#B96B4B]"
            />
          </div>

          <div className="flex flex-wrap gap-3">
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
        </div>

        {/* ORDER LIST */}

        {loading ? (
          <div className="flex min-h-80 items-center justify-center gap-3">
            <Loader2
              size={30}
              className="animate-spin text-[#B96B4B]"
            />

            <span className="text-sm text-[#80756D]">
              Loading customer orders...
            </span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <section className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] px-6 py-20 text-center">
            <div className="mx-auto mb-7 flex h-24 w-24 items-center justify-center rounded-full bg-[#F1E1D4] text-[#B96B4B]">
              <ClipboardList size={44} strokeWidth={1.4} />
            </div>

            <h3 className="font-serif text-3xl md:text-4xl">
              {orders.length === 0
                ? "No orders have been placed yet."
                : "No matching orders found."}
            </h3>

            <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-[#80756D]">
              {orders.length === 0
                ? "New customer orders will appear here once they are placed through Savoria checkout."
                : "Try changing the search term or selecting another status filter."}
            </p>
          </section>
        ) : (
          <div className="space-y-7">
            {filteredOrders.map((order) => {
              const appearance = getStatusAppearance(
                order.status
              );

              const items = Array.isArray(order.items)
                ? order.items
                : [];

              const itemCount = items.reduce(
                (sum, item) =>
                  sum + Number(item.quantity || 0),
                0
              );

              const actions = isOrderStatus(order.status)
                ? statusTransitions[order.status]
                : [];

              const isUpdating =
                updatingId === String(order.id);

              return (
                <article
                  key={String(order.id)}
                  className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]"
                >
                  {/* ORDER HEADER */}

                  <div className="flex flex-wrap items-start justify-between gap-5 border-b border-[#E9DED3] p-6 md:p-8">
                    <div>
                      <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                        Restaurant Order
                      </p>

                      <h3 className="font-serif text-3xl">
                        Order #{String(order.id)}
                      </h3>

                      <div className="mt-4 flex flex-wrap gap-5 text-xs text-[#80756D]">
                        <span className="inline-flex items-center gap-2">
                          <CalendarDays size={16} />
                          {formatDate(order.created_at)}
                        </span>

                        <span className="inline-flex items-center gap-2">
                          <UtensilsCrossed size={16} />
                          {itemCount} item
                          {itemCount === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>

                    <div
                      className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold"
                      style={{
                        backgroundColor:
                          appearance.background,
                        color: appearance.color,
                      }}
                    >
                      {order.status === "completed" ? (
                        <CheckCircle2 size={16} />
                      ) : order.status === "cancelled" ? (
                        <XCircle size={16} />
                      ) : (
                        <Clock3 size={16} />
                      )}

                      {appearance.label}
                    </div>
                  </div>

                  {/* CUSTOMER INFORMATION */}

                  <div className="grid gap-5 border-b border-[#E9DED3] bg-[#F9F4ED] p-6 md:grid-cols-2 md:p-8">
                    <div>
                      <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                        Customer
                      </p>

                      <div className="flex items-center gap-3">
                        <UserRound
                          size={20}
                          className="text-[#B96B4B]"
                        />

                        <span className="font-semibold">
                          {order.customer_name ||
                            "Unknown Customer"}
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                        Contact Email
                      </p>

                      <div className="flex items-center gap-3">
                        <Mail
                          size={20}
                          className="shrink-0 text-[#B96B4B]"
                        />

                        <span className="break-all text-sm">
                          {order.customer_email ||
                            "Email unavailable"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ORDER ITEMS */}

                  <div className="px-6 py-3 md:px-8">
                    {items.map((item) => {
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
                              <UtensilsCrossed size={25} />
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

                  {/* SPECIAL INSTRUCTIONS */}

                  {order.notes && (
                    <div className="mx-6 rounded-xl border border-[#E9DED3] bg-[#F4EDE3] p-5 md:mx-8">
                      <div className="mb-3 flex items-center gap-2 text-[#B96B4B]">
                        <ClipboardList size={18} />

                        <p className="text-xs font-bold uppercase tracking-wider">
                          Special Instructions
                        </p>
                      </div>

                      <p className="whitespace-pre-wrap text-sm leading-7 text-[#655A53]">
                        {order.notes}
                      </p>
                    </div>
                  )}

                  {/* ORDER TOTAL */}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-5 border-t border-[#E9DED3] px-6 py-6 md:px-8">
                    <div>
                      <p className="mb-2 text-xs uppercase tracking-wider text-[#80756D]">
                        Order Total
                      </p>

                      <p className="font-serif text-3xl text-[#B96B4B]">
                        {formatPrice(order.total)}
                      </p>
                    </div>

                    <div className="text-sm text-[#80756D]">
                      <p>Current status</p>

                      <p className="mt-1 font-bold capitalize text-[#211A17]">
                        {order.status}
                      </p>
                    </div>
                  </div>

                  {/* ADMIN ACTIONS */}

                  <div className="border-t border-[#E9DED3] bg-[#F4EDE3] px-6 py-6 md:px-8">
                    <div className="mb-5 flex items-center gap-3">
                      <ShieldCheck
                        size={20}
                        className="text-[#B96B4B]"
                      />

                      <h4 className="font-serif text-xl">
                        Manage This Order
                      </h4>
                    </div>

                    {actions.length === 0 ? (
                      <div className="flex items-center gap-3 rounded-lg border border-[#E1D3C6] bg-white px-5 py-4 text-sm text-[#80756D]">
                        {order.status === "completed" ? (
                          <CheckCircle2
                            size={20}
                            className="text-green-700"
                          />
                        ) : order.status === "cancelled" ? (
                          <Ban
                            size={20}
                            className="text-red-600"
                          />
                        ) : (
                          <AlertCircle
                            size={20}
                            className="text-[#B96B4B]"
                          />
                        )}

                        {order.status === "completed"
                          ? "This order is completed. No further changes are allowed."
                          : order.status === "cancelled"
                            ? "This order is cancelled. No further changes are allowed."
                            : "No actions are available for this status."}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-3">
                        {actions.map((nextStatus) => {
                          const isCancel =
                            nextStatus === "cancelled";

                          return (
                            <button
                              key={nextStatus}
                              type="button"
                              disabled={
                                updatingId !== null || loading
                              }
                              onClick={() =>
                                void updateOrderStatus(
                                  order,
                                  nextStatus
                                )
                              }
                              className={`inline-flex items-center justify-center gap-3 rounded-lg px-6 py-3.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                isCancel
                                  ? "border border-red-200 bg-white text-red-600 hover:bg-red-50"
                                  : "bg-[#B96B4B] text-white hover:bg-[#A65B3C]"
                              }`}
                            >
                              {isUpdating ? (
                                <Loader2
                                  size={18}
                                  className="animate-spin"
                                />
                              ) : isCancel ? (
                                <XCircle size={18} />
                              ) : nextStatus === "completed" ? (
                                <CheckCircle2 size={18} />
                              ) : nextStatus === "preparing" ? (
                                <ChefHat size={18} />
                              ) : (
                                <ArrowRight size={18} />
                              )}

                              {getActionLabel(nextStatus)}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <p className="mt-5 text-xs leading-6 text-[#80756D]">
                      All order status changes are checked by
                      the secure administrator API before
                      being saved to NeonDB.
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* BOTTOM NAVIGATION */}

        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowLeft size={18} />
            Back to Dashboard
          </Link>

          <Link
            href="/admin/menu"
            className="inline-flex items-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white"
          >
            Manage Menu
            <ArrowRight size={18} />
          </Link>
        </div>
      </div>

      {/* FOOTER */}

      <footer className="bg-[#211A17] px-6 py-10 text-center text-[#E9DED2]">
        <Link href="/" className="font-serif text-4xl">
          Savoria<span className="text-[#D99B74]">.</span>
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

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#E7D9CA] bg-[#FFFCF8] p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#93867B]">
          {label}
        </span>

        <span className="text-[#B96B4B]">{icon}</span>
      </div>

      <p className="mt-6 font-serif text-4xl">
        {value}
      </p>
    </div>
  );
}