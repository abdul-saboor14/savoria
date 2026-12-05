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
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Loader2,
  MapPin,
  RefreshCw,
  ShoppingBag,
  Truck,
  UtensilsCrossed,
  Users,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type DeliveryAddress = {
  recipient_name?: string | null;
  phone_number?: string | null;
  address_line_1?: string | null;
  address_line_2?: string | null;
  area?: string | null;
  city?: string | null;
  postal_code?: string | null;
  delivery_instructions?: string | null;
};

type OrderItem = {
  id: number | string;
  name?: string;
  item_name?: string;
  quantity: number | string;
  unit_price: number | string;
};

type CustomerOrder = {
  id: number | string;
  fulfillment_type: "delivery" | "dine_in";
  reservation_id: number | string | null;
  reservation_date: string | null;
  reservation_time: string | null;
  reservation_status: string | null;
  guest_count: number | string | null;
  table_name: string | null;
  delivery_date: string | null;
  delivery_time: string | null;
  delivery_address_snapshot: DeliveryAddress | null;
  status: string;
  total: number | string;
  notes: string | null;
  created_at: string;
  items: OrderItem[];
};

type OrderFilter = "all" | "delivery" | "dine_in";

function money(value: number | string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "Price unavailable";
  }

  return `PKR ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string | null) {
  if (!value) return "Not available";

  const date = new Date(
    `${value.slice(0, 10)}T12:00:00Z`
  );

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("en-PK", {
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

function formatCreated(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusStyle(status: string) {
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
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#E7D9CA] bg-white p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-wide text-[#80756D]">
          {title}
        </p>

        <span className="text-[#B96B4B]">
          {icon}
        </span>
      </div>

      <p className="mt-5 font-serif text-4xl">
        {value}
      </p>
    </div>
  );
}

export default function CustomerOrdersPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const role = session?.user.role ?? "user";

  const isCustomer =
    Boolean(session) && role === "user";

  const [orders, setOrders] =
    useState<CustomerOrder[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [filter, setFilter] =
    useState<OrderFilter>("all");

  const [lastUpdated, setLastUpdated] = useState("");

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/account/order-history",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const result = await response
        .json()
        .catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ||
            "Unable to retrieve your orders."
        );
      }

      if (!Array.isArray(result?.orders)) {
        throw new Error(
          "The server returned an invalid order history."
        );
      }

      setOrders(result.orders);

      setLastUpdated(
        new Date().toLocaleTimeString("en-PK", {
          timeZone: "Asia/Karachi",
          timeStyle: "short",
        })
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your orders."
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
            : role === "waiter"
              ? "/waiter"
              : "/login"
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

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (filter === "all") return true;

      return (
        (order.fulfillment_type === "delivery"
          ? "delivery"
          : "dine_in") === filter
      );
    });
  }, [orders, filter]);

  const deliveryCount = orders.filter(
    (order) =>
      order.fulfillment_type === "delivery"
  ).length;

  const dineInCount = orders.length - deliveryCount;

  const activeCount = orders.filter(
    (order) =>
      order.status === "pending" ||
      order.status === "confirmed" ||
      order.status === "preparing"
  ).length;

  if (
    sessionLoading ||
    !session ||
    !isCustomer
  ) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED] text-[#211A17]">
        <Loader2
          size={25}
          className="mr-3 animate-spin text-[#B96B4B]"
        />
        Verifying customer account...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      {/* HEADER */}

      <header className="bg-[#211A17] px-6 py-6 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5">
          <Link
            href="/"
            className="font-serif text-4xl"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <nav className="flex flex-wrap gap-5 text-sm">
            <Link href="/account">
              My Account
            </Link>

            <Link href="/menu">
              Restaurant Menu
            </Link>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="bg-[#30231E] px-6 py-16 text-white">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            Savoria Customer Portal
          </p>

          <h1 className="mt-5 font-serif text-5xl md:text-6xl">
            My{" "}
            <em className="text-[#D99B74]">
              Orders.
            </em>
          </h1>

          <p className="mt-5 max-w-2xl text-sm leading-8 text-[#E8DCD3]">
            Track your home deliveries and dine-in
            preorders, review ordered dishes, and
            check their current status.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 py-12">
        {/* ERROR */}

        {error && (
          <div
            role="alert"
            className="mb-7 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle
              size={21}
              className="shrink-0"
            />
            <p>{error}</p>
          </div>
        )}

        {/* SUMMARY */}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Orders"
            value={orders.length}
            icon={<ShoppingBag size={23} />}
          />

          <StatCard
            title="Home Delivery"
            value={deliveryCount}
            icon={<Truck size={23} />}
          />

          <StatCard
            title="Dine-In"
            value={dineInCount}
            icon={<UtensilsCrossed size={23} />}
          />

          <StatCard
            title="Active Orders"
            value={activeCount}
            icon={<Clock3 size={23} />}
          />
        </div>

        {/* FILTERS */}

        <section className="mt-8 rounded-2xl border border-[#E7D9CA] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-serif text-2xl">
              Order History
            </h2>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadOrders()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#211A17] px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={
                  loading ? "animate-spin" : ""
                }
              />
              Refresh Orders
            </button>
          </div>

          {lastUpdated && (
            <p className="mt-3 text-xs text-[#80756D]">
              Last updated: {lastUpdated} PKT
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            {(
              [
                ["all", "All Orders"],
                ["delivery", "Home Delivery"],
                ["dine_in", "Dine-In Preorders"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
                className={`rounded-full px-5 py-3 text-xs font-bold transition ${
                  filter === value
                    ? "bg-[#B96B4B] text-white"
                    : "border border-[#E7D9CA] bg-[#F8F4ED] text-[#80756D]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* ORDER LIST */}

        {loading ? (
          <div className="flex min-h-72 items-center justify-center gap-3">
            <Loader2
              size={26}
              className="animate-spin text-[#B96B4B]"
            />
            Loading your orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <section className="mt-8 rounded-2xl border border-[#E7D9CA] bg-white p-12 text-center">
            <ShoppingBag
              size={45}
              className="mx-auto text-[#B96B4B]"
            />

            <h2 className="mt-5 font-serif text-3xl">
              No Orders Found
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              {orders.length === 0
                ? "You haven't placed an order yet."
                : "No orders match the selected filter."}
            </p>

            <Link
              href="/menu"
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#B96B4B] px-6 py-3 text-sm font-bold text-white"
            >
              Browse Menu
              <ArrowRight size={17} />
            </Link>
          </section>
        ) : (
          <div className="mt-8 space-y-7">
            {filteredOrders.map((order) => {
              const isDelivery =
                order.fulfillment_type === "delivery";

              const address =
                order.delivery_address_snapshot;

              const items = Array.isArray(order.items)
                ? order.items
                : [];

              return (
                <article
                  key={String(order.id)}
                  className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-white"
                >
                  {/* ORDER HEADER */}

                  <div className="flex flex-wrap items-start justify-between gap-5 border-b border-[#E7D9CA] p-6 md:p-8">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-widest text-[#B96B4B]">
                        Savoria Order
                      </p>

                      <h3 className="mt-3 font-serif text-3xl">
                        Order #{String(order.id)}
                      </h3>

                      <p className="mt-3 text-xs text-[#80756D]">
                        Placed:{" "}
                        {formatCreated(order.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold ${
                          isDelivery
                            ? "bg-blue-100 text-blue-800"
                            : "bg-[#F5E6D9] text-[#94512F]"
                        }`}
                      >
                        {isDelivery ? (
                          <Truck size={16} />
                        ) : (
                          <UtensilsCrossed size={16} />
                        )}

                        {isDelivery
                          ? "Home Delivery"
                          : "Dine-In Preorder"}
                      </span>

                      <span
                        className={`rounded-full px-4 py-2 text-xs font-bold capitalize ${statusStyle(
                          order.status
                        )}`}
                      >
                        {order.status}
                      </span>
                    </div>
                  </div>

                  {/* DELIVERY DETAILS */}

                  {isDelivery ? (
                    <section className="border-b border-[#E7D9CA] bg-[#F9F4ED] p-6 md:p-8">
                      <h4 className="flex items-center gap-3 font-serif text-2xl">
                        <Truck
                          size={23}
                          className="text-[#B96B4B]"
                        />
                        Delivery Details
                      </h4>

                      <div className="mt-5 grid gap-5 md:grid-cols-2">
                        <div className="rounded-xl bg-white p-5">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#B96B4B]">
                            Requested Delivery
                          </p>

                          <p className="mt-4 flex items-center gap-2 text-sm">
                            <CalendarDays size={17} />
                            {formatDate(
                              order.delivery_date
                            )}
                          </p>

                          <p className="mt-3 flex items-center gap-2 text-sm">
                            <Clock3 size={17} />
                            {formatTime(
                              order.delivery_time
                            )}{" "}
                            PKT
                          </p>
                        </div>

                        <div className="rounded-xl bg-white p-5">
                          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#B96B4B]">
                            <MapPin size={17} />
                            Delivery Address
                          </p>

                          {address ? (
                            <div className="mt-4 space-y-2 text-sm leading-6">
                              <p className="font-bold">
                                {address.recipient_name}
                              </p>

                              <p>
                                {address.phone_number}
                              </p>

                              <p>
                                {address.address_line_1}
                                {address.address_line_2
                                  ? `, ${address.address_line_2}`
                                  : ""}
                              </p>

                              <p>
                                {address.area},{" "}
                                {address.city}
                              </p>

                              {address.delivery_instructions && (
                                <p className="mt-3 border-t border-[#E7D9CA] pt-3 text-[#80756D]">
                                  {
                                    address.delivery_instructions
                                  }
                                </p>
                              )}
                            </div>
                          ) : (
                            <p className="mt-4 text-sm text-[#80756D]">
                              Address details unavailable.
                            </p>
                          )}
                        </div>
                      </div>
                    </section>
                  ) : (
                    /* DINE-IN DETAILS */

                    <section className="border-b border-[#E7D9CA] bg-[#F9F4ED] p-6 md:p-8">
                      <h4 className="flex items-center gap-3 font-serif text-2xl">
                        <UtensilsCrossed
                          size={23}
                          className="text-[#B96B4B]"
                        />
                        Dining Reservation
                      </h4>

                      <div className="mt-5 grid gap-4 rounded-xl bg-white p-5 sm:grid-cols-2">
                        <p className="text-sm">
                          <strong>Reservation:</strong>{" "}
                          {order.reservation_id
                            ? `#${order.reservation_id}`
                            : "Legacy order"}
                        </p>

                        <p className="text-sm">
                          <strong>Booking Status:</strong>{" "}
                          {order.reservation_status ||
                            "Unavailable"}
                        </p>

                        <p className="flex items-center gap-2 text-sm">
                          <CalendarDays
                            size={17}
                            className="text-[#B96B4B]"
                          />
                          {formatDate(
                            order.reservation_date
                          )}
                        </p>

                        <p className="flex items-center gap-2 text-sm">
                          <Clock3
                            size={17}
                            className="text-[#B96B4B]"
                          />
                          {formatTime(
                            order.reservation_time
                          )}{" "}
                          PKT
                        </p>

                        <p className="flex items-center gap-2 text-sm">
                          <Users
                            size={17}
                            className="text-[#B96B4B]"
                          />
                          {order.guest_count ?? "Unknown"}{" "}
                          guests
                        </p>

                        <p className="text-sm">
                          <strong>Assigned Table:</strong>{" "}
                          {order.table_name ||
                            "Unavailable"}
                        </p>
                      </div>
                    </section>
                  )}

                  {/* ORDER ITEMS */}

                  <section className="p-6 md:p-8">
                    <h4 className="font-serif text-2xl">
                      Ordered Dishes
                    </h4>

                    <div className="mt-5 divide-y divide-[#E7D9CA]">
                      {items.map((item) => (
                        <div
                          key={String(item.id)}
                          className="flex flex-wrap items-center justify-between gap-4 py-5"
                        >
                          <div>
                            <p className="font-semibold">
                              {item.name ||
                                item.item_name ||
                                "Dish"}
                            </p>

                            <p className="mt-2 text-xs text-[#80756D]">
                              {item.quantity} ×{" "}
                              {money(item.unit_price)}
                            </p>
                          </div>

                          <p className="font-bold text-[#B96B4B]">
                            {money(
                              Number(item.quantity) *
                                Number(item.unit_price)
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* ORDER NOTES */}

                  {order.notes && (
                    <section className="border-t border-[#E7D9CA] bg-[#F9F4ED] p-6 md:p-8">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#B96B4B]">
                        Special Instructions
                      </p>

                      <p className="mt-3 whitespace-pre-wrap text-sm leading-7">
                        {order.notes}
                      </p>
                    </section>
                  )}

                  {/* TOTAL */}

                  <div className="flex flex-wrap items-center justify-between gap-5 border-t border-[#E7D9CA] p-6 md:p-8">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-[#80756D]">
                        Order Total
                      </p>

                      <p className="mt-2 font-serif text-3xl font-bold text-[#B96B4B]">
                        {money(order.total)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[#80756D]">
                      <CheckCircle2
                        size={18}
                        className="text-[#B96B4B]"
                      />
                      Saved to your Savoria account
                    </div>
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
            className="inline-flex items-center gap-2 text-sm font-bold text-[#B96B4B]"
          >
            <ArrowLeft size={17} />
            Back to My Account
          </Link>

          <Link
            href="/menu"
            className="inline-flex items-center gap-2 rounded-xl bg-[#B96B4B] px-6 py-3 text-sm font-bold text-white"
          >
            Explore Menu
            <ArrowRight size={17} />
          </Link>
        </div>
      </div>
    </main>
  );
}