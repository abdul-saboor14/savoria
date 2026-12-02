"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChefHat,
  Clock3,
  ClipboardList,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  UtensilsCrossed,
  Users,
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
  item_name: string;
  quantity: number | string;
  unit_price: number | string;
};

type RestaurantOrder = {
  id: number | string;
  customer_id: string;
  customer_name: string | null;
  customer_email: string | null;
  reservation_id: number | string | null;
  reservation_date: string | null;
  reservation_time: string | null;
  reservation_status: string | null;
  guest_count: number | string | null;
  table_name: string | null;
  status: OrderStatus;
  total: number | string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
};

type OrderFilter =
  | "active"
  | "preparing"
  | "completed"
  | "all";

function formatMoney(value: number | string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "PKR —";
  }

  return `PKR ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string | null) {
  if (!value) return "Not available";

  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-PK", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTime(value: string | null) {
  if (!value) return "Not available";

  const match = /^(\d{2}):(\d{2})/.exec(value);

  if (!match) return value;

  const hour = Number(match[1]);

  return `${hour % 12 || 12}:${match[2]} ${
    hour >= 12 ? "PM" : "AM"
  }`;
}

function formatDateTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getError(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

async function parseResponse(response: Response) {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.error ||
        data?.message ||
        `Request failed (${response.status}).`
    );
  }

  return data;
}

function getStatusStyle(status: OrderStatus) {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-800";

    case "confirmed":
      return "bg-blue-100 text-blue-800";

    case "preparing":
      return "bg-orange-100 text-orange-800";

    case "completed":
      return "bg-green-100 text-green-800";

    case "cancelled":
      return "bg-red-100 text-red-700";

    default:
      return "bg-stone-100 text-stone-700";
  }
}

export default function WaiterDashboardPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const role = session?.user.role;

  const isWaiter = role === "waiter";

  const [orders, setOrders] = useState<RestaurantOrder[]>(
    []
  );

  const [filter, setFilter] = useState<OrderFilter>(
    "active"
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [completingId, setCompletingId] = useState<
    string | null
  >(null);

  const [signingOut, setSigningOut] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [lastUpdated, setLastUpdated] = useState("");

  const loadOrders = useCallback(
    async (showFullLoader = false) => {
      if (showFullLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const response = await fetch(
          "/api/admin/orders",
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          }
        );

        const data = await parseResponse(response);

        if (!Array.isArray(data.orders)) {
          throw new Error(
            "The restaurant orders response is invalid."
          );
        }

        setOrders(data.orders);

        setLastUpdated(
          new Date().toLocaleTimeString("en-PK", {
            timeZone: "Asia/Karachi",
            timeStyle: "short",
          })
        );

        setError("");
      } catch (err) {
        setError(getError(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    if (sessionLoading) return;

    if (!session) {
      router.replace("/staff/login");
      return;
    }

    if (role === "admin") {
      router.replace("/admin");
      return;
    }

    if (role === "menu_editor") {
      router.replace("/editor");
      return;
    }

    if (!isWaiter) {
      router.replace("/account/dashboard");
      return;
    }

    void loadOrders(true);
  }, [
    sessionLoading,
    session,
    role,
    isWaiter,
    router,
    loadOrders,
  ]);

  const statistics = useMemo(() => {
    return {
      total: orders.length,

      pending: orders.filter(
        (order) => order.status === "pending"
      ).length,

      confirmed: orders.filter(
        (order) => order.status === "confirmed"
      ).length,

      preparing: orders.filter(
        (order) => order.status === "preparing"
      ).length,

      completed: orders.filter(
        (order) => order.status === "completed"
      ).length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    switch (filter) {
      case "active":
        return orders.filter((order) =>
          ["pending", "confirmed", "preparing"].includes(
            order.status
          )
        );

      case "preparing":
        return orders.filter(
          (order) => order.status === "preparing"
        );

      case "completed":
        return orders.filter(
          (order) => order.status === "completed"
        );

      default:
        return orders;
    }
  }, [orders, filter]);

  async function markOrderCompleted(
    order: RestaurantOrder
  ) {
    if (
      completingId !== null ||
      order.status !== "preparing"
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Mark Order #${order.id} as completed?\n\nThis action indicates the order has been completed and cannot be reversed through the Waiter Dashboard.`
    );

    if (!confirmed) return;

    setCompletingId(String(order.id));
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        "/api/admin/orders",
        {
          method: "PATCH",
          credentials: "same-origin",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            id: Number(order.id),
            status: "completed",
          }),
        }
      );

      const data = await parseResponse(response);

      setNotice(
        data.message ||
          `Order #${order.id} completed successfully.`
      );

      await loadOrders();
    } catch (err) {
      setError(getError(err));

      // Refresh the current order state after a conflict.
      // Another staff member may have already changed it.
      await loadOrders();
    } finally {
      setCompletingId(null);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;

    setSigningOut(true);
    setError("");

    try {
      const result = await authClient.signOut();

      if (result.error) {
        throw new Error(
          result.error.message || "Unable to sign out."
        );
      }

      router.replace("/staff/login");
      router.refresh();
    } catch (err) {
      setError(getError(err));
      setSigningOut(false);
    }
  }

  if (sessionLoading || !session || !isWaiter) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED] text-[#211A17]">
        <Loader2
          size={27}
          className="mr-3 animate-spin text-[#B96B4B]"
        />

        Verifying waiter access...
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

          <div className="flex flex-wrap items-center gap-4">
            <span className="rounded-lg border border-[#B96B4B] px-4 py-2 text-xs font-bold text-[#E8B092]">
              Waiter Portal
            </span>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-3 text-xs font-semibold transition hover:bg-white/10 disabled:opacity-50"
            >
              {signingOut ? (
                <Loader2
                  size={17}
                  className="animate-spin"
                />
              ) : (
                <LogOut size={17} />
              )}

              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* HERO */}

      <section className="bg-[#30231E] px-6 py-14 text-white md:py-16">
        <div className="mx-auto max-w-7xl">
          <p className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            <UtensilsCrossed size={19} />
            Restaurant Staff Portal
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Waiter{" "}
            <em className="text-[#D99B74]">
              Dashboard.
            </em>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            View restaurant orders, check dining
            reservations, and mark prepared food orders
            as completed.
          </p>

          <div className="mt-7 flex items-center gap-3 text-xs text-[#D8BAA5]">
            <ShieldCheck size={19} />
            Restricted staff access
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        {/* FEEDBACK */}

        {error && (
          <div
            role="alert"
            className="mb-8 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle
              size={21}
              className="shrink-0"
            />

            <p className="flex-1">{error}</p>

            <button
              type="button"
              onClick={() => setError("")}
              className="text-xs font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-8 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2
              size={21}
              className="shrink-0"
            />

            <p className="flex-1">{notice}</p>

            <button
              type="button"
              onClick={() => setNotice("")}
              className="text-xs font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* STATISTICS */}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="All Orders"
            value={statistics.total}
            icon={<ShoppingBag size={23} />}
          />

          <StatCard
            label="Pending"
            value={statistics.pending}
            icon={<Clock3 size={23} />}
          />

          <StatCard
            label="Preparing"
            value={statistics.preparing}
            icon={<ChefHat size={23} />}
          />

          <StatCard
            label="Completed"
            value={statistics.completed}
            icon={<CheckCircle2 size={23} />}
          />
        </div>

        {/* ORDERS HEADER */}

        <div className="mt-12 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Restaurant Operations
            </p>

            <h2 className="font-serif text-4xl">
              Food Orders
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              You can mark preparing orders as completed.
              Other status changes are managed by the
              Main Administrator.
            </p>

            {lastUpdated && (
              <p className="mt-2 text-xs text-[#93867B]">
                Last refreshed: {lastUpdated} PKT
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setNotice("");
              void loadOrders();
            }}
            disabled={loading || refreshing || completingId !== null}
            className="inline-flex items-center gap-2 rounded-xl border border-[#D8C9BA] bg-white px-5 py-3.5 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw
              size={18}
              className={refreshing ? "animate-spin" : ""}
            />

            Refresh Orders
          </button>
        </div>

        {/* FILTERS */}

        <div className="mt-8 flex flex-wrap gap-3">
          {(
            [
              {
                value: "active",
                label: "Active Orders",
              },
              {
                value: "preparing",
                label: "Preparing",
              },
              {
                value: "completed",
                label: "Completed",
              },
              {
                value: "all",
                label: "All Orders",
              },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setFilter(option.value)}
              className={`rounded-xl border px-5 py-3 text-sm font-semibold transition ${
                filter === option.value
                  ? "border-[#B96B4B] bg-[#B96B4B] text-white"
                  : "border-[#D8C9BA] bg-white text-[#655A53] hover:border-[#B96B4B]"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* ORDER LIST */}

        {loading ? (
          <div className="mt-8 flex min-h-80 items-center justify-center gap-3 rounded-2xl bg-white">
            <Loader2
              size={26}
              className="animate-spin text-[#B96B4B]"
            />

            Loading restaurant orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <section className="mt-8 rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] px-6 py-20 text-center">
            <ClipboardList
              size={48}
              className="mx-auto text-[#B96B4B]"
            />

            <h3 className="mt-6 font-serif text-3xl">
              No Orders Found
            </h3>

            <p className="mt-4 text-sm text-[#80756D]">
              No orders currently match your selected filter.
            </p>

            <button
              type="button"
              onClick={() => setFilter("all")}
              className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-[#B96B4B]"
            >
              View All Orders
              <ArrowRight size={17} />
            </button>
          </section>
        ) : (
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            {filteredOrders.map((order) => {
              const canComplete =
                order.status === "preparing" &&
                order.reservation_status !== "cancelled";

              const isCompleting =
                completingId === String(order.id);

              const items = Array.isArray(order.items)
                ? order.items
                : [];

              return (
                <article
                  key={String(order.id)}
                  className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]"
                >
                  {/* ORDER HEADER */}

                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E9DED3] p-6">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                        Savoria Food Order
                      </p>

                      <h3 className="mt-3 font-serif text-3xl">
                        Order #{order.id}
                      </h3>

                      <p className="mt-2 text-xs text-[#80756D]">
                        Placed{" "}
                        {formatDateTime(order.created_at)}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-4 py-2 text-xs font-bold capitalize ${getStatusStyle(
                        order.status
                      )}`}
                    >
                      {order.status}
                    </span>
                  </div>

                  {/* CUSTOMER AND RESERVATION */}

                  <div className="grid gap-5 border-b border-[#E9DED3] p-6 sm:grid-cols-2">
                    <InfoRow
                      icon={<Users size={18} />}
                      label="Customer"
                      value={
                        order.customer_name ||
                        "Registered Customer"
                      }
                    />

                    <InfoRow
                      icon={<CalendarDays size={18} />}
                      label="Dining Date"
                      value={formatDate(
                        order.reservation_date
                      )}
                    />

                    <InfoRow
                      icon={<Clock3 size={18} />}
                      label="Dining Time"
                      value={
                        order.reservation_time
                          ? `${formatTime(
                              order.reservation_time
                            )} PKT`
                          : "Not available"
                      }
                    />

                    <InfoRow
                      icon={<UtensilsCrossed size={18} />}
                      label="Assigned Table"
                      value={
                        order.table_name ||
                        "Not assigned"
                      }
                    />

                    <InfoRow
                      icon={<CalendarDays size={18} />}
                      label="Reservation"
                      value={
                        order.reservation_id
                          ? `#${order.reservation_id}`
                          : "Legacy order"
                      }
                    />

                    <InfoRow
                      icon={<Users size={18} />}
                      label="Guests"
                      value={
                        order.guest_count !== null
                          ? String(order.guest_count)
                          : "Not available"
                      }
                    />
                  </div>

                  {/* ORDER ITEMS */}

                  <div className="p-6">
                    <h4 className="mb-5 flex items-center gap-2 font-serif text-2xl">
                      <ChefHat
                        size={22}
                        className="text-[#B96B4B]"
                      />
                      Ordered Dishes
                    </h4>

                    {items.length === 0 ? (
                      <p className="text-sm text-[#80756D]">
                        No order items available.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {items.map((item) => (
                          <div
                            key={String(item.id)}
                            className="flex items-start justify-between gap-4 border-b border-[#E9DED3] pb-4"
                          >
                            <div>
                              <p className="text-sm font-semibold">
                                {item.item_name}
                              </p>

                              <p className="mt-2 text-xs text-[#80756D]">
                                Quantity: {item.quantity}
                              </p>
                            </div>

                            <span className="shrink-0 text-sm font-bold">
                              {formatMoney(
                                Number(item.unit_price) *
                                  Number(item.quantity)
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {order.notes && (
                      <div className="mt-6 rounded-xl bg-[#F4EDE3] p-5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                          Kitchen Instructions
                        </p>

                        <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[#655A53]">
                          {order.notes}
                        </p>
                      </div>
                    )}

                    <div className="mt-6 flex items-center justify-between gap-4">
                      <span className="font-serif text-xl">
                        Order Total
                      </span>

                      <span className="font-serif text-2xl font-bold text-[#B96B4B]">
                        {formatMoney(order.total)}
                      </span>
                    </div>

                    {/* LIMITED WAITER ACTION */}

                    {canComplete && (
                      <button
                        type="button"
                        onClick={() =>
                          void markOrderCompleted(order)
                        }
                        disabled={completingId !== null}
                        className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl bg-[#B96B4B] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-50"
                      >
                        {isCompleting ? (
                          <>
                            <Loader2
                              size={19}
                              className="animate-spin"
                            />
                            Completing Order...
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={19} />
                            Mark Order Completed
                          </>
                        )}
                      </button>
                    )}

                    {order.status === "completed" && (
                      <div className="mt-7 flex items-center justify-center gap-2 rounded-xl bg-green-50 p-4 text-sm font-semibold text-green-800">
                        <CheckCircle2 size={19} />
                        Order Completed
                      </div>
                    )}

                    {order.status === "pending" && (
                      <p className="mt-6 rounded-xl bg-amber-50 p-4 text-xs leading-7 text-amber-900">
                        Waiting for the Main Administrator
                        to confirm this order.
                      </p>
                    )}

                    {order.status === "confirmed" && (
                      <p className="mt-6 rounded-xl bg-blue-50 p-4 text-xs leading-7 text-blue-800">
                        This order is confirmed. The Main
                        Administrator must mark it as
                        preparing before a Waiter can
                        complete it.
                      </p>
                    )}

                    {order.status === "cancelled" && (
                      <p className="mt-6 rounded-xl bg-red-50 p-4 text-xs text-red-700">
                        This order has been cancelled.
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* PERMISSION NOTICE */}

        <section className="mt-12 rounded-2xl bg-[#211A17] p-8 text-white md:p-10">
          <div className="flex items-start gap-4">
            <ShieldCheck
              size={28}
              className="shrink-0 text-[#D99B74]"
            />

            <div>
              <h3 className="font-serif text-3xl">
                Restricted Waiter Permissions
              </h3>

              <p className="mt-4 text-sm leading-8 text-[#C6B5A9]">
                Waiter accounts can view restaurant orders
                and mark preparing orders as completed.
                Order confirmation, cancellation, menu
                management, pricing, staff administration,
                and restaurant settings are restricted.
              </p>

              <p className="mt-4 text-xs leading-7 text-[#D99B74]">
                These restrictions are enforced through
                server-side role checks, not just hidden
                dashboard buttons.
              </p>
            </div>
          </div>
        </section>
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
    <div className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-6">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wider text-[#93867B]">
          {label}
        </p>

        <span className="text-[#B96B4B]">
          {icon}
        </span>
      </div>

      <p className="mt-6 font-serif text-4xl">
        {value}
      </p>
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-1 shrink-0 text-[#B96B4B]">
        {icon}
      </span>

      <div className="min-w-0">
        <p className="text-xs text-[#80756D]">
          {label}
        </p>

        <p className="mt-2 break-words text-sm font-semibold">
          {value}
        </p>
      </div>
    </div>
  );
}