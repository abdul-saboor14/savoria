"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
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
  ShieldCheck,
  ShoppingBag,
  Truck,
  UtensilsCrossed,
  Users,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

const CART_KEY = "savoria_cart_v1";
const ATTEMPT_KEY = "savoria_checkout_attempt_v1";

type FulfillmentType = "delivery" | "dine_in";

type CartEntry = {
  id: string;
  quantity: number;
};

type MenuItem = {
  id: number | string;
  name: string;
  price: string | number | null;
  is_available: boolean;
  is_published?: boolean;
};

type Reservation = {
  id: number | string;
  reservation_date: string;
  reservation_time: string;
  guest_count: number | string;
  status: string;
  table_name?: string | null;
};

type DeliveryAddress = {
  recipient_name: string;
  phone_number: string;
  address_line_1: string;
  address_line_2: string | null;
  area: string;
  city: string;
  postal_code: string | null;
  delivery_instructions: string | null;
};

type CheckoutItem = {
  id: number;
  name: string;
  quantity: number;
  priceCents: number;
};

type Confirmation = {
  id: number | string;
  type: FulfillmentType;
  status: string;
  total: number | string;
  reservationId?: number | string;
  deliveryDate?: string;
  deliveryTime?: string;
  duplicate: boolean;
};

function formatMoney(cents: number) {
  return `PKR ${(cents / 100).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string) {
  const date = new Date(
    `${value.slice(0, 10)}T12:00:00Z`
  );

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-PK", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTime(value: string) {
  const match = /^(\d{2}):(\d{2})/.exec(value);

  if (!match) return value;

  const hour = Number(match[1]);

  return `${hour % 12 || 12}:${match[2]} ${
    hour >= 12 ? "PM" : "AM"
  }`;
}

function errorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong.";
}

async function parseResponse(response: Response) {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.error ||
        `Request failed (${response.status}).`
    );
  }

  return data;
}

function readCart(): CartEntry[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const quantities = new Map<number, number>();

    for (const entry of parsed) {
      if (
        !entry ||
        typeof entry !== "object" ||
        Array.isArray(entry)
      ) {
        continue;
      }

      const item = entry as Record<string, unknown>;
      const id = Number(item.id);
      const quantity = Number(item.quantity);

      if (
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        !Number.isSafeInteger(quantity) ||
        quantity <= 0
      ) {
        continue;
      }

      quantities.set(
        id,
        (quantities.get(id) ?? 0) + quantity
      );
    }

    return [...quantities.entries()].map(
      ([id, quantity]) => ({
        id: String(id),
        quantity,
      })
    );
  } catch {
    return [];
  }
}

function getCheckoutKey(fingerprint: string) {
  try {
    const raw = localStorage.getItem(ATTEMPT_KEY);

    if (raw) {
      const previous = JSON.parse(raw);

      if (
        previous?.fingerprint === fingerprint &&
        typeof previous.key === "string"
      ) {
        return previous.key as string;
      }
    }
  } catch {
    // Generate a fresh key if storage is malformed.
  }

  const key = crypto.randomUUID();

  localStorage.setItem(
    ATTEMPT_KEY,
    JSON.stringify({ fingerprint, key })
  );

  return key;
}

function todayInPakistan() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function validDeliverySchedule(
  date: string,
  time: string
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  ) {
    return false;
  }

  const requested = new Date(
    `${date}T${time}:00+05:00`
  ).getTime();

  const now = Date.now();

  return (
    Number.isFinite(requested) &&
    requested >= now + 90 * 60 * 1000 &&
    requested <= now + 30 * 24 * 60 * 60 * 1000
  );
}

export default function CheckoutPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const isCustomer =
    Boolean(session) &&
    (session?.user.role ?? "user") === "user";

  const [orderType, setOrderType] =
    useState<FulfillmentType>("delivery");

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [reservations, setReservations] =
    useState<Reservation[]>([]);

  const [address, setAddress] =
    useState<DeliveryAddress | null>(null);

  const [reservationId, setReservationId] =
    useState("");

  const [deliveryDate, setDeliveryDate] =
    useState("");

  const [deliveryTime, setDeliveryTime] =
    useState("");

  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");

  const [confirmation, setConfirmation] =
    useState<Confirmation | null>(null);

  const submitLock = useRef(false);

  const loadCheckout = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      setCart(readCart());

      const [
        menuResponse,
        reservationsResponse,
        addressResponse,
      ] = await Promise.all([
        fetch("/api/menu", {
          credentials: "same-origin",
          cache: "no-store",
        }),

        fetch("/api/reservations", {
          credentials: "same-origin",
          cache: "no-store",
        }),

        fetch("/api/account/delivery-address", {
          credentials: "same-origin",
          cache: "no-store",
        }),
      ]);

      const menuData = await parseResponse(menuResponse);
      const reservationData = await parseResponse(
        reservationsResponse
      );
      const addressData = await parseResponse(
        addressResponse
      );

      if (!Array.isArray(menuData.items)) {
        throw new Error("Could not load menu items.");
      }

      if (!Array.isArray(reservationData.reservations)) {
        throw new Error(
          "Could not load your reservations."
        );
      }

      setMenu(menuData.items);
      setReservations(reservationData.reservations);
      setAddress(addressData.address ?? null);
    } catch (err) {
      setError(errorText(err));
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
        session.user.role === "admin"
          ? "/admin"
          : session.user.role === "menu_editor"
            ? "/editor"
            : session.user.role === "waiter"
              ? "/waiter"
              : "/login"
      );
      return;
    }

    void loadCheckout();
  }, [
    sessionLoading,
    session,
    isCustomer,
    router,
    loadCheckout,
  ]);

  const checkoutItems = useMemo<CheckoutItem[]>(() => {
    const menuMap = new Map(
      menu.map((item) => [String(item.id), item])
    );

    const items: CheckoutItem[] = [];

    for (const cartItem of cart) {
      const dish = menuMap.get(cartItem.id);
      if (!dish) continue;

      const price = Number(dish.price);

      if (
        !dish.is_available ||
        dish.is_published === false ||
        dish.price === null ||
        !Number.isFinite(price) ||
        price <= 0
      ) {
        continue;
      }

      items.push({
        id: Number(dish.id),
        name: dish.name,
        quantity: cartItem.quantity,
        priceCents: Math.round(price * 100),
      });
    }

    return items;
  }, [cart, menu]);

  const invalidCart =
    cart.length !== checkoutItems.length ||
    checkoutItems.length > 20 ||
    checkoutItems.some(
      (item) =>
        item.quantity < 1 ||
        item.quantity > 99
    );

  const eligibleReservations = useMemo(() => {
    return reservations
      .filter((reservation) => {
        const timestamp = new Date(
          `${reservation.reservation_date.slice(0, 10)}T${reservation.reservation_time.slice(0, 5)}:00+05:00`
        ).getTime();

        return (
          reservation.status === "confirmed" &&
          Number.isFinite(timestamp) &&
          timestamp > Date.now()
        );
      })
      .sort(
        (a, b) =>
          a.reservation_date.localeCompare(
            b.reservation_date
          )
      );
  }, [reservations]);

  const selectedReservation =
    eligibleReservations.find(
      (item) => String(item.id) === reservationId
    ) ?? null;

  const totalCents = checkoutItems.reduce(
    (sum, item) =>
      sum + item.priceCents * item.quantity,
    0
  );

  const totalQuantity = checkoutItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const scheduleValid =
    validDeliverySchedule(
      deliveryDate,
      deliveryTime
    );

  const fulfillmentValid =
    orderType === "delivery"
      ? address !== null && scheduleValid
      : selectedReservation !== null;

  const canSubmit =
    isCustomer &&
    !loading &&
    !submitting &&
    !confirmation &&
    !invalidCart &&
    checkoutItems.length > 0 &&
    totalCents > 0 &&
    notes.length <= 1000 &&
    fulfillmentValid;

  async function submitOrder(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      !canSubmit ||
      !session ||
      submitLock.current
    ) {
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    setError("");

    try {
      const items = checkoutItems.map((item) => ({
        menu_item_id: item.id,
        quantity: item.quantity,
      }));

      const selectedId =
        orderType === "dine_in"
          ? Number(selectedReservation?.id)
          : null;

      const fingerprint = JSON.stringify({
        customer_id: session.user.id,
        fulfillment_type: orderType,
        reservation_id: selectedId,
        delivery_date:
          orderType === "delivery"
            ? deliveryDate
            : null,
        delivery_time:
          orderType === "delivery"
            ? deliveryTime
            : null,
        items: [...items].sort(
          (a, b) => a.menu_item_id - b.menu_item_id
        ),
        notes: notes.trim(),
      });

      const checkoutKey = getCheckoutKey(
        fingerprint
      );

      const payload =
        orderType === "delivery"
          ? {
              checkout_key: checkoutKey,
              delivery_date: deliveryDate,
              delivery_time: deliveryTime,
              items,
              notes: notes.trim(),
            }
          : {
              checkout_key: checkoutKey,
              reservation_id: selectedId,
              items,
              notes: notes.trim(),
            };

      const endpoint =
        orderType === "delivery"
          ? "/api/orders/delivery"
          : "/api/orders";

      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await parseResponse(response);

      if (!result.order?.id) {
        throw new Error(
          "The server did not return an order confirmation."
        );
      }

      if (
        orderType === "dine_in" &&
        !result.order.reservation_id
      ) {
        throw new Error(
          "The reservation confirmation is missing."
        );
      }

      setConfirmation({
        id: result.order.id,
        type: orderType,
        status: result.order.status,
        total: result.order.total,
        reservationId:
          result.order.reservation_id,
        deliveryDate:
          result.order.delivery_date,
        deliveryTime:
          result.order.delivery_time,
        duplicate: result.duplicate === true,
      });

      localStorage.removeItem(CART_KEY);
      localStorage.removeItem(ATTEMPT_KEY);
      setCart([]);
    } catch (err) {
      setError(
        `${errorText(err)} If your request might have succeeded, check My Orders before retrying.`
      );
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  if (
    sessionLoading ||
    !session ||
    !isCustomer
  ) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED] text-[#211A17]">
        <Loader2
          size={24}
          className="mr-3 animate-spin text-[#B96B4B]"
        />
        Verifying customer account...
      </main>
    );
  }

  if (confirmation) {
    return (
      <main className="min-h-screen bg-[#F8F4ED] px-5 py-20 text-[#211A17]">
        <section className="mx-auto max-w-2xl rounded-2xl border border-[#E7D9CA] bg-white p-8 text-center md:p-12">
          <CheckCircle2
            size={64}
            className="mx-auto text-green-700"
          />

          <h1 className="mt-6 font-serif text-4xl">
            Order Received!
          </h1>

          <p className="mt-5 text-sm leading-7 text-[#80756D]">
            {confirmation.type === "delivery"
              ? "Your home delivery order has been submitted to Savoria."
              : "Your dine-in preorder has been linked to your confirmed table reservation."}
          </p>

          {confirmation.duplicate && (
            <p className="mt-4 text-sm text-green-800">
              An existing order was found. No duplicate
              was created.
            </p>
          )}

          <div className="mt-8 space-y-4 rounded-xl bg-[#F4EDE3] p-6 text-left">
            <p>
              <strong>Order Number:</strong>{" "}
              #{confirmation.id}
            </p>

            <p>
              <strong>Order Type:</strong>{" "}
              {confirmation.type === "delivery"
                ? "Home Delivery"
                : "Dine-In Preorder"}
            </p>

            {confirmation.type === "dine_in" ? (
              <p>
                <strong>Reservation:</strong>{" "}
                #{confirmation.reservationId}
              </p>
            ) : (
              <p>
                <strong>Scheduled Delivery:</strong>{" "}
                {formatDate(
                  confirmation.deliveryDate ?? ""
                )}{" "}
                at{" "}
                {formatTime(
                  confirmation.deliveryTime ?? ""
                )}
              </p>
            )}

            <p>
              <strong>Total:</strong>{" "}
              {formatMoney(
                Math.round(
                  Number(confirmation.total) * 100
                )
              )}
            </p>

            <p>
              <strong>Status:</strong>{" "}
              {confirmation.status}
            </p>
          </div>

          <p className="mt-6 text-xs text-[#80756D]">
            Your order is awaiting restaurant processing.
            No online payment has been collected.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/account/orders"
              className="rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white"
            >
              View My Orders
            </Link>

            <Link
              href="/account/dashboard"
              className="rounded-xl border border-[#D8CABC] px-6 py-4 text-sm font-semibold"
            >
              My Dashboard
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      <header className="bg-[#211A17] px-6 py-7 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-5">
          <Link
            href="/"
            className="font-serif text-3xl"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <Link
            href="/account/dashboard"
            className="text-sm text-[#E8DCD3]"
          >
            My Account
          </Link>
        </div>
      </header>

      <section className="bg-[#30231E] px-6 py-14 text-white">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-bold uppercase tracking-widest text-[#D99B74]">
            Secure Savoria Checkout
          </p>

          <h1 className="mt-5 font-serif text-4xl md:text-6xl">
            Complete Your Order.
          </h1>

          <p className="mt-5 text-sm text-[#E8DCD3]">
            Choose home delivery or preorder for your
            restaurant reservation.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 py-10">
        <Link
          href="/cart"
          className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
        >
          <ArrowLeft size={17} />
          Return to Cart
        </Link>

        {error && (
          <div
            role="alert"
            className="mb-8 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle
              size={20}
              className="shrink-0"
            />
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-64 items-center justify-center gap-3">
            <Loader2
              className="animate-spin text-[#B96B4B]"
            />
            Loading checkout...
          </div>
        ) : cart.length === 0 ? (
          <div className="rounded-xl bg-white p-12 text-center">
            <ShoppingBag
              size={48}
              className="mx-auto text-[#B96B4B]"
            />

            <h2 className="mt-5 font-serif text-3xl">
              Your Cart Is Empty
            </h2>

            <Link
              href="/menu"
              className="mt-6 inline-block rounded-lg bg-[#B96B4B] px-6 py-3 text-white"
            >
              Browse Menu
            </Link>
          </div>
        ) : (
          <form
            onSubmit={submitOrder}
            className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]"
          >
            <div className="space-y-7">
              {/* ORDER TYPE */}

              <section className="rounded-2xl border border-[#E7D9CA] bg-white p-6 md:p-8">
                <h2 className="font-serif text-3xl">
                  How Would You Like Your Order?
                </h2>

                <p className="mt-3 text-sm text-[#80756D]">
                  Choose your preferred ordering method.
                </p>

                <div className="mt-7 grid gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setOrderType("delivery");
                      setError("");
                    }}
                    aria-pressed={
                      orderType === "delivery"
                    }
                    className={`rounded-xl border-2 p-6 text-left transition ${
                      orderType === "delivery"
                        ? "border-[#B96B4B] bg-[#F5E6D9]"
                        : "border-[#E7D9CA] hover:border-[#B96B4B]"
                    }`}
                  >
                    <Truck
                      size={30}
                      className="text-[#B96B4B]"
                    />

                    <h3 className="mt-4 text-lg font-bold">
                      Home Delivery
                    </h3>

                    <p className="mt-2 text-xs leading-6 text-[#80756D]">
                      Receive food at your saved address.
                      Select a delivery date and time.
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setOrderType("dine_in");
                      setError("");
                    }}
                    aria-pressed={
                      orderType === "dine_in"
                    }
                    className={`rounded-xl border-2 p-6 text-left transition ${
                      orderType === "dine_in"
                        ? "border-[#B96B4B] bg-[#F5E6D9]"
                        : "border-[#E7D9CA] hover:border-[#B96B4B]"
                    }`}
                  >
                    <UtensilsCrossed
                      size={30}
                      className="text-[#B96B4B]"
                    />

                    <h3 className="mt-4 text-lg font-bold">
                      Dine-In Preorder
                    </h3>

                    <p className="mt-2 text-xs leading-6 text-[#80756D]">
                      Preorder food for your confirmed
                      restaurant table reservation.
                    </p>
                  </button>
                </div>
              </section>

              {/* DELIVERY DETAILS */}

              {orderType === "delivery" && (
                <section className="rounded-2xl border border-[#E7D9CA] bg-white p-6 md:p-8">
                  <h2 className="font-serif text-3xl">
                    Delivery Details
                  </h2>

                  <p className="mt-3 text-sm text-[#80756D]">
                    Select when you would like to receive
                    your food.
                  </p>

                  <div className="mt-7 rounded-xl bg-[#F4EDE3] p-5">
                    <div className="flex items-center gap-3 text-[#B96B4B]">
                      <MapPin size={21} />

                      <h3 className="font-semibold">
                        Saved Delivery Address
                      </h3>
                    </div>

                    {address ? (
                      <div className="mt-4 space-y-2 text-sm leading-7">
                        <p className="font-semibold">
                          {address.recipient_name}
                        </p>

                        <p>{address.phone_number}</p>

                        <p>
                          {address.address_line_1}
                          {address.address_line_2
                            ? `, ${address.address_line_2}`
                            : ""}
                        </p>

                        <p>
                          {address.area}, {address.city}
                        </p>

                        <Link
                          href="/account"
                          className="inline-block pt-2 font-bold text-[#B96B4B]"
                        >
                          Edit Address
                        </Link>
                      </div>
                    ) : (
                      <div className="mt-4">
                        <p className="text-sm text-red-700">
                          Please save your delivery address
                          before placing an order.
                        </p>

                        <Link
                          href="/account"
                          className="mt-4 inline-block font-bold text-[#B96B4B]"
                        >
                          Add Delivery Address
                        </Link>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void loadCheckout()}
                    disabled={submitting || loading}
                    className="mt-4 flex items-center gap-2 text-xs font-semibold text-[#B96B4B]"
                  >
                    <RefreshCw size={15} />
                    Refresh Saved Address
                  </button>

                  <div className="mt-8 grid gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="delivery-date"
                        className="mb-3 block text-sm font-semibold"
                      >
                        Delivery Date *
                      </label>

                      <input
                        id="delivery-date"
                        type="date"
                        value={deliveryDate}
                        min={todayInPakistan()}
                        disabled={submitting}
                        onChange={(event) =>
                          setDeliveryDate(
                            event.target.value
                          )
                        }
                        className="w-full rounded-xl border border-[#D8CABC] bg-white px-4 py-4 text-sm"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="delivery-time"
                        className="mb-3 block text-sm font-semibold"
                      >
                        Delivery Time (Pakistan) *
                      </label>

                      <input
                        id="delivery-time"
                        type="time"
                        value={deliveryTime}
                        disabled={submitting}
                        onChange={(event) =>
                          setDeliveryTime(
                            event.target.value
                          )
                        }
                        className="w-full rounded-xl border border-[#D8CABC] bg-white px-4 py-4 text-sm"
                      />
                    </div>
                  </div>

                  <p className="mt-5 text-xs leading-6 text-[#80756D]">
                    Delivery must be scheduled at least
                    90 minutes ahead and within the
                    next 30 days. Requested times are
                    subject to restaurant availability.
                  </p>

                  {deliveryDate &&
                    deliveryTime &&
                    !scheduleValid && (
                      <p className="mt-3 text-sm text-red-700">
                        Select a delivery slot between
                        90 minutes and 30 days from now.
                      </p>
                    )}
                </section>
              )}

              {/* DINE-IN RESERVATION */}

              {orderType === "dine_in" && (
                <section className="rounded-2xl border border-[#E7D9CA] bg-white p-6 md:p-8">
                  <h2 className="font-serif text-3xl">
                    Select Your Reservation
                  </h2>

                  <p className="mt-3 text-sm text-[#80756D]">
                    Dine-in preorders require a confirmed
                    future table reservation.
                  </p>

                  {eligibleReservations.length === 0 ? (
                    <div className="mt-6 rounded-xl bg-amber-50 p-5 text-sm text-amber-900">
                      No confirmed upcoming reservation
                      was found.

                      <Link
                        href="/reservations"
                        className="mt-4 block font-bold text-[#B96B4B]"
                      >
                        Make or Manage a Reservation
                      </Link>
                    </div>
                  ) : (
                    <div className="mt-6 space-y-3">
                      {eligibleReservations.map(
                        (reservation) => (
                          <label
                            key={String(reservation.id)}
                            className={`flex cursor-pointer gap-4 rounded-xl border p-5 ${
                              reservationId ===
                              String(reservation.id)
                                ? "border-[#B96B4B] bg-[#F5E6D9]"
                                : "border-[#E7D9CA]"
                            }`}
                          >
                            <input
                              type="radio"
                              name="reservation"
                              checked={
                                reservationId ===
                                String(reservation.id)
                              }
                              disabled={submitting}
                              onChange={() =>
                                setReservationId(
                                  String(reservation.id)
                                )
                              }
                              className="mt-1 accent-[#B96B4B]"
                            />

                            <div className="space-y-2 text-sm">
                              <p className="font-bold">
                                Reservation #{reservation.id}
                              </p>

                              <p className="flex items-center gap-2">
                                <CalendarDays size={15} />
                                {formatDate(
                                  reservation.reservation_date
                                )}
                              </p>

                              <p className="flex items-center gap-2">
                                <Clock3 size={15} />
                                {formatTime(
                                  reservation.reservation_time
                                )}
                              </p>

                              <p className="flex items-center gap-2">
                                <Users size={15} />
                                {reservation.guest_count} guests
                              </p>

                              <p>
                                {reservation.table_name ||
                                  "Confirmed table"}
                              </p>
                            </div>
                          </label>
                        )
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void loadCheckout()}
                    disabled={loading || submitting}
                    className="mt-5 flex items-center gap-2 text-xs font-bold text-[#B96B4B]"
                  >
                    <RefreshCw size={15} />
                    Refresh Reservations
                  </button>
                </section>
              )}

              {/* ORDER NOTES */}

              <section className="rounded-2xl border border-[#E7D9CA] bg-white p-6 md:p-8">
                <h2 className="font-serif text-3xl">
                  Special Instructions
                </h2>

                <p className="mt-3 text-sm text-[#80756D]">
                  Optional instructions for preparing
                  your food.
                </p>

                <textarea
                  rows={4}
                  maxLength={1000}
                  value={notes}
                  disabled={submitting}
                  onChange={(event) =>
                    setNotes(event.target.value)
                  }
                  placeholder="e.g. Mild spice, no onions..."
                  className="mt-5 w-full rounded-xl border border-[#D8CABC] p-4 text-sm"
                />

                <p className="mt-2 text-right text-xs text-[#80756D]">
                  {notes.length}/1000 characters
                </p>
              </section>

              <div className="flex items-start gap-3 rounded-xl bg-[#F4EDE3] p-5 text-sm text-[#655A53]">
                <ShieldCheck
                  size={22}
                  className="shrink-0 text-[#B96B4B]"
                />

                <p className="leading-7">
                  Savoria validates your order on the
                  server and calculates dish prices
                  from the current restaurant menu.
                  Your order is initially pending
                  restaurant processing.
                </p>
              </div>
            </div>

            {/* ORDER SUMMARY */}

            <aside className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-white lg:sticky lg:top-6">
              <div className="bg-[#211A17] p-7 text-white">
                <p className="text-xs uppercase tracking-widest text-[#D99B74]">
                  Savoria Checkout
                </p>

                <h2 className="mt-3 font-serif text-3xl">
                  Order Summary
                </h2>

                <p className="mt-3 text-xs text-[#E8DCD3]">
                  {totalQuantity} items selected
                </p>
              </div>

              <div className="space-y-5 p-7">
                {checkoutItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between gap-4 border-b border-[#E7D9CA] pb-4"
                  >
                    <div>
                      <p className="text-sm font-semibold">
                        {item.name}
                      </p>

                      <p className="mt-2 text-xs text-[#80756D]">
                        {item.quantity} ×{" "}
                        {formatMoney(item.priceCents)}
                      </p>
                    </div>

                    <p className="shrink-0 text-sm font-bold">
                      {formatMoney(
                        item.priceCents *
                          item.quantity
                      )}
                    </p>
                  </div>
                ))}

                {invalidCart && (
                  <p className="rounded-lg bg-amber-50 p-4 text-xs text-amber-900">
                    Some dishes are unavailable or exceed
                    checkout limits. Please review your cart.
                  </p>
                )}

                <div className="flex justify-between text-sm">
                  <span>Subtotal</span>
                  <span>{formatMoney(totalCents)}</span>
                </div>

                <div className="flex justify-between border-t border-[#E7D9CA] pt-5">
                  <span className="font-serif text-xl">
                    Total
                  </span>

                  <strong className="font-serif text-2xl text-[#B96B4B]">
                    {formatMoney(totalCents)}
                  </strong>
                </div>

                <p className="text-xs text-[#80756D]">
                  {orderType === "delivery"
                    ? "Food subtotal only. Delivery charges have not been configured."
                    : "Dine-in preorder for your selected reservation."}
                </p>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#B96B4B] px-5 py-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2
                        size={18}
                        className="animate-spin"
                      />
                      Placing Order...
                    </>
                  ) : (
                    <>
                      {orderType === "delivery" ? (
                        <Truck size={19} />
                      ) : (
                        <UtensilsCrossed size={19} />
                      )}

                      {orderType === "delivery"
                        ? "Place Delivery Order"
                        : "Place Dine-In Preorder"}

                      <ArrowRight size={16} />
                    </>
                  )}
                </button>

                <p className="text-center text-xs leading-6 text-[#80756D]">
                  No online payment is collected.
                </p>
              </div>
            </aside>
          </form>
        )}
      </div>
    </main>
  );
}