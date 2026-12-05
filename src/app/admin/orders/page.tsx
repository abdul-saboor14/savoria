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
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Loader2,
  Mail,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  UtensilsCrossed,
  UserRound,
  Users,
  XCircle,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "completed"
  | "cancelled";

type FulfillmentType = "delivery" | "dine_in";

type DeliveryAddress = {
  recipient_name?: string;
  phone_number?: string;
  address_line_1?: string;
  address_line_2?: string | null;
  area?: string;
  city?: string;
  postal_code?: string | null;
  delivery_instructions?: string | null;
};

type OrderItem = {
  id: number | string;
  menu_item_id: number | string | null;
  name?: string;
  item_name?: string;
  quantity: number | string;
  unit_price: number | string;
};

type AdminOrder = {
  id: number | string;
  customer_id: string;
  customer_name: string | null;
  customer_email: string | null;
  fulfillment_type: FulfillmentType;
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
  updated_at: string;
  items: OrderItem[];
};

const statusTransitions: Record<
  OrderStatus,
  OrderStatus[]
> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["completed"],
  completed: [],
  cancelled: [],
};

const statusFilters = [
  "all",
  "pending",
  "confirmed",
  "preparing",
  "completed",
  "cancelled",
] as const;

function isOrderStatus(
  status: string
): status is OrderStatus {
  return Object.prototype.hasOwnProperty.call(
    statusTransitions,
    status
  );
}

function money(value: number | string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "Unavailable";
  }

  return `PKR ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string | null) {
  if (!value) return "Not specified";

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
  if (!value) return "Not specified";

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

function statusColors(status: string) {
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

function actionLabel(status: OrderStatus) {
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
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs font-bold uppercase tracking-wider text-[#80756D]">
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

export default function AdminOrdersPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const role = session?.user.role ?? "user";
  const isAdmin =
    Boolean(session) && role === "admin";

  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] =
    useState<string | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState("all");

  const [typeFilter, setTypeFilter] =
    useState("all");

  const [lastUpdated, setLastUpdated] =
    useState("");

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/admin/orders",
        {
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const data = await response
        .json()
        .catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error ||
            "Unable to load restaurant orders."
        );
      }

      if (!Array.isArray(data?.orders)) {
        throw new Error(
          "Invalid orders response."
        );
      }

      setOrders(data.orders);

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
          : "Unable to load orders."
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
        role === "menu_editor"
          ? "/editor"
          : role === "waiter"
            ? "/waiter"
            : "/account/dashboard"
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
    if (updatingId !== null) return;
    if (!isOrderStatus(order.status)) return;

    const allowed =
      statusTransitions[order.status];

    if (!allowed.includes(nextStatus)) {
      setError(
        "This status transition is not permitted."
      );
      return;
    }

    const orderId = String(order.id);

    const confirmed = window.confirm(
      nextStatus === "cancelled"
        ? `Cancel Order #${orderId}?`
        : `Change Order #${orderId} to ${nextStatus}?`
    );

    if (!confirmed) return;

    setUpdatingId(orderId);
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
            status: nextStatus,
          }),
        }
      );

      const data = await response
        .json()
        .catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error ||
            "Order status could not be updated."
        );
      }

      setOrders((current) =>
        current.map((item) =>
          String(item.id) === orderId
            ? {
                ...item,
                status: data.order.status,
                updated_at:
                  data.order.updated_at,
              }
            : item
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
        statusFilter === "all" ||
        order.status === statusFilter;

      const type =
        order.fulfillment_type === "delivery"
          ? "delivery"
          : "dine_in";

      const matchesType =
        typeFilter === "all" ||
        type === typeFilter;

      const address =
        order.delivery_address_snapshot;

      const searchable = [
        String(order.id),
        order.customer_name ?? "",
        order.customer_email ?? "",
        order.customer_id,
        type,
        order.table_name ?? "",
        address?.recipient_name ?? "",
        address?.phone_number ?? "",
        address?.area ?? "",
        address?.city ?? "",
        ...(order.items ?? []).map(
          (item) =>
            item.name ?? item.item_name ?? ""
        ),
      ]
        .join(" ")
        .toLowerCase();

      return (
        matchesStatus &&
        matchesType &&
        (!query || searchable.includes(query))
      );
    });
  }, [
    orders,
    search,
    statusFilter,
    typeFilter,
  ]);

  const deliveryCount = orders.filter(
    (order) =>
      order.fulfillment_type === "delivery"
  ).length;

  const dineInCount =
    orders.length - deliveryCount;

  const pendingCount = orders.filter(
    (order) => order.status === "pending"
  ).length;

  const completedCount = orders.filter(
    (order) => order.status === "completed"
  ).length;

  if (
    sessionLoading ||
    !session ||
    !isAdmin
  ) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED]">
        <Loader2 className="mr-3 animate-spin text-[#B96B4B]" />
        Verifying administrator access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      {/* HEADER */}

      <header className="bg-[#211A17] px-6 py-6 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5">
          <Link
            href="/"
            className="font-serif text-4xl"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <nav className="flex flex-wrap gap-5 text-sm">
            <Link
              href="/admin"
              className="hover:text-[#D99B74]"
            >
              Dashboard
            </Link>

            <Link
              href="/admin/reservations"
              className="hover:text-[#D99B74]"
            >
              Reservations
            </Link>

            <Link
              href="/admin/menu"
              className="hover:text-[#D99B74]"
            >
              Menu
            </Link>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="bg-[#30231E] px-6 py-14 text-white">
        <div className="mx-auto max-w-7xl">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#D99B74]">
            <ShieldCheck size={18} />
            Administrator Management
          </p>

          <h1 className="mt-5 font-serif text-4xl md:text-6xl">
            Customer{" "}
            <em className="text-[#D99B74]">
              Orders.
            </em>
          </h1>

          <p className="mt-5 max-w-2xl text-sm leading-7 text-[#E8DCD3]">
            Manage home deliveries and restaurant
            dine-in preorders from one dashboard.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 py-10 md:py-14">
        {/* NOTIFICATIONS */}

        {error && (
          <div
            role="alert"
            className="mb-6 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle
              size={20}
              className="shrink-0"
            />
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-6 flex gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2
              size={20}
              className="shrink-0"
            />
            {notice}
          </div>
        )}

        {/* STATS */}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            title="All Orders"
            value={orders.length}
            icon={<ShoppingBag size={23} />}
          />

          <StatCard
            title="Deliveries"
            value={deliveryCount}
            icon={<Truck size={23} />}
          />

          <StatCard
            title="Dine-In"
            value={dineInCount}
            icon={<UtensilsCrossed size={23} />}
          />

          <StatCard
            title="Pending"
            value={pendingCount}
            icon={<Clock3 size={23} />}
          />

          <StatCard
            title="Completed"
            value={completedCount}
            icon={<CheckCircle2 size={23} />}
          />
        </div>

        {/* FILTERS */}

        <section className="mt-8 rounded-2xl border border-[#E7D9CA] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-serif text-2xl">
              Order Management
            </h2>

            <button
              type="button"
              onClick={() => void loadOrders()}
              disabled={loading || updatingId !== null}
              className="flex items-center gap-2 rounded-lg bg-[#211A17] px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              <RefreshCw size={17} />
              Refresh Orders
            </button>
          </div>

          <p className="mt-2 text-xs text-[#80756D]">
            {lastUpdated
              ? `Last refreshed: ${lastUpdated} PKT`
              : "Orders are loaded from Neon."}
          </p>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="relative">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[#80756D]"
              />

              <input
                type="search"
                aria-label="Search orders"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search customer, order, dish..."
                className="w-full rounded-xl border border-[#D8CABC] py-3 pl-11 pr-4 text-sm"
              />
            </div>

            <select
              aria-label="Filter order type"
              value={typeFilter}
              onChange={(event) =>
                setTypeFilter(event.target.value)
              }
              className="rounded-xl border border-[#D8CABC] px-4 py-3 text-sm"
            >
              <option value="all">
                All Order Types
              </option>

              <option value="delivery">
                Home Delivery
              </option>

              <option value="dine_in">
                Dine-In Preorder
              </option>
            </select>

            <select
              aria-label="Filter order status"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              className="rounded-xl border border-[#D8CABC] px-4 py-3 text-sm"
            >
              {statusFilters.map((status) => (
                <option
                  key={status}
                  value={status}
                >
                  {status === "all"
                    ? "All Statuses"
                    : status.charAt(0).toUpperCase() +
                      status.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* ORDER LIST */}

        {loading ? (
          <div className="flex min-h-64 items-center justify-center gap-3">
            <Loader2 className="animate-spin text-[#B96B4B]" />
            Loading orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#E7D9CA] bg-white p-14 text-center">
            <ShoppingBag
              size={43}
              className="mx-auto text-[#B96B4B]"
            />

            <h2 className="mt-5 font-serif text-3xl">
              No Orders Found
            </h2>

            <p className="mt-3 text-sm text-[#80756D]">
              {orders.length === 0
                ? "Customer orders will appear here when they are placed."
                : "Try changing your search or filters."}
            </p>
          </div>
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

              const actions = isOrderStatus(
                order.status
              )
                ? statusTransitions[order.status]
                : [];

              const busy =
                updatingId === String(order.id);

              return (
                <article
                  key={String(order.id)}
                  className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-white"
                >
                  {/* ORDER HEADER */}

                  <div className="flex flex-wrap items-start justify-between gap-5 border-b border-[#E7D9CA] p-6 md:p-8">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-widest text-[#B96B4B]">
                        Restaurant Order
                      </p>

                      <h3 className="mt-3 font-serif text-3xl">
                        Order #{order.id}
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
                        className={`rounded-full px-4 py-2 text-xs font-bold capitalize ${statusColors(
                          order.status
                        )}`}
                      >
                        {order.status}
                      </span>
                    </div>
                  </div>

                  {/* CUSTOMER DETAILS */}

                  <div className="grid gap-5 border-b border-[#E7D9CA] bg-[#F9F4ED] p-6 md:grid-cols-2 md:p-8">
                    <div className="flex items-start gap-3">
                      <UserRound
                        size={20}
                        className="text-[#B96B4B]"
                      />

                      <div>
                        <p className="text-xs uppercase text-[#80756D]">
                          Customer
                        </p>

                        <p className="mt-2 font-semibold">
                          {order.customer_name ||
                            "Customer name unavailable"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Mail
                        size={20}
                        className="text-[#B96B4B]"
                      />

                      <div className="min-w-0">
                        <p className="text-xs uppercase text-[#80756D]">
                          Email
                        </p>

                        <p className="mt-2 break-all text-sm font-semibold">
                          {order.customer_email ||
                            "Unavailable"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* FULFILLMENT DETAILS */}

                  {isDelivery ? (
                    <section className="border-b border-[#E7D9CA] p-6 md:p-8">
                      <div className="flex items-center gap-3">
                        <Truck
                          size={23}
                          className="text-[#B96B4B]"
                        />

                        <h4 className="font-serif text-2xl">
                          Home Delivery Details
                        </h4>
                      </div>

                      <div className="mt-6 grid gap-6 md:grid-cols-2">
                        <div className="rounded-xl bg-[#F4EDE3] p-5">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                            Requested Delivery
                          </p>

                          <p className="mt-4 flex items-center gap-2 text-sm font-semibold">
                            <CalendarDays size={17} />
                            {formatDate(
                              order.delivery_date
                            )}
                          </p>

                          <p className="mt-3 flex items-center gap-2 text-sm font-semibold">
                            <Clock3 size={17} />
                            {formatTime(
                              order.delivery_time
                            )}{" "}
                            PKT
                          </p>
                        </div>

                        <div className="rounded-xl bg-[#F4EDE3] p-5">
                          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                            <MapPin size={17} />
                            Delivery Address
                          </p>

                          {address ? (
                            <div className="mt-4 space-y-2 text-sm leading-6">
                              <p className="font-bold">
                                {address.recipient_name ||
                                  "Recipient"}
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

                              {address.postal_code && (
                                <p>
                                  Postal Code:{" "}
                                  {address.postal_code}
                                </p>
                              )}

                              {address.delivery_instructions && (
                                <p className="mt-3 border-t border-[#D8CABC] pt-3">
                                  <strong>Directions:</strong>{" "}
                                  {
                                    address.delivery_instructions
                                  }
                                </p>
                              )}
                            </div>
                          ) : (
                            <p className="mt-4 text-sm text-red-700">
                              Delivery address unavailable.
                            </p>
                          )}
                        </div>
                      </div>
                    </section>
                  ) : (
                    <section className="border-b border-[#E7D9CA] p-6 md:p-8">
                      <div className="flex items-center gap-3">
                        <UtensilsCrossed
                          size={23}
                          className="text-[#B96B4B]"
                        />

                        <h4 className="font-serif text-2xl">
                          Dine-In Reservation
                        </h4>
                      </div>

                      <div className="mt-6 grid gap-4 rounded-xl bg-[#F4EDE3] p-6 sm:grid-cols-2">
                        <p className="text-sm">
                          <strong>Booking:</strong>{" "}
                          {order.reservation_id
                            ? `#${order.reservation_id}`
                            : "Legacy order"}
                        </p>

                        <p className="text-sm">
                          <strong>Status:</strong>{" "}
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
                            "Not available"}
                        </p>
                      </div>
                    </section>
                  )}

                  {/* DISHES */}

                  <section className="border-b border-[#E7D9CA] p-6 md:p-8">
                    <h4 className="flex items-center gap-3 font-serif text-2xl">
                      <ClipboardList
                        size={23}
                        className="text-[#B96B4B]"
                      />

                      Ordered Dishes
                    </h4>

                    <div className="mt-5 divide-y divide-[#E7D9CA]">
                      {items.map((item) => (
                        <div
                          key={String(item.id)}
                          className="flex flex-wrap items-center justify-between gap-5 py-5"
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

                  {/* NOTES */}

                  {order.notes && (
                    <section className="border-b border-[#E7D9CA] bg-[#F9F4ED] p-6 md:p-8">
                      <p className="text-xs font-bold uppercase tracking-widest text-[#B96B4B]">
                        Special Instructions
                      </p>

                      <p className="mt-3 whitespace-pre-wrap text-sm leading-7">
                        {order.notes}
                      </p>
                    </section>
                  )}

                  {/* TOTAL AND ACTIONS */}

                  <section className="p-6 md:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-5">
                      <div>
                        <p className="text-xs uppercase text-[#80756D]">
                          Order Total
                        </p>

                        <p className="mt-2 font-serif text-3xl font-bold text-[#B96B4B]">
                          {money(order.total)}
                        </p>
                      </div>

                      <span className="text-xs text-[#80756D]">
                        Status:{" "}
                        <strong className="capitalize">
                          {order.status}
                        </strong>
                      </span>
                    </div>

                    {actions.length > 0 ? (
                      <div className="mt-7 flex flex-wrap gap-3 border-t border-[#E7D9CA] pt-6">
                        {actions.map((nextStatus) => (
                          <button
                            key={nextStatus}
                            type="button"
                            disabled={
                              updatingId !== null ||
                              loading
                            }
                            onClick={() =>
                              void updateOrderStatus(
                                order,
                                nextStatus
                              )
                            }
                            className={`inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-bold disabled:opacity-50 ${
                              nextStatus === "cancelled"
                                ? "border border-red-200 bg-red-50 text-red-700"
                                : "bg-[#B96B4B] text-white"
                            }`}
                          >
                            {busy ? (
                              <Loader2
                                size={17}
                                className="animate-spin"
                              />
                            ) : nextStatus === "cancelled" ? (
                              <XCircle size={17} />
                            ) : (
                              <CheckCircle2 size={17} />
                            )}

                            {actionLabel(nextStatus)}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-6 text-sm text-[#80756D]">
                        {order.status === "completed"
                          ? "This order has been completed."
                          : order.status === "cancelled"
                            ? "This order has been cancelled."
                            : "No status actions available."}
                      </p>
                    )}
                  </section>
                </article>
              );
            })}
          </div>
        )}

        <Link
          href="/admin"
          className="mt-10 inline-flex items-center gap-2 text-sm font-bold text-[#B96B4B]"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>
      </div>
    </main>
  );
}