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
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChefHat,
  Clock3,
  Loader2,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  UtensilsCrossed,
  Users,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

const CART_KEY = "savoria_cart_v1";
const CHECKOUT_ATTEMPT_KEY = "savoria_checkout_attempt_v1";

type CartEntry = {
  id: string;
  quantity: number;
};

type MenuItem = {
  id: number | string;
  name: string;
  description?: string;
  category?: string;
  price: number | string | null;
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

type CheckoutItem = {
  id: number;
  name: string;
  quantity: number;
  priceCents: number;
  totalCents: number;
};

type CheckoutAttempt = {
  key: string;
  fingerprint: string;
};

type OrderConfirmation = {
  id: number | string;
  reservation_id: number | string;
  total: number | string;
  status: string;
  duplicate: boolean;
};

function errorMessage(error: unknown): string {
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

function money(cents: number) {
  return `PKR ${(cents / 100).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("en-PK", {
    weekday: "long",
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

function reservationTimestamp(reservation: Reservation) {
  const date = reservation.reservation_date.slice(0, 10);
  const time = reservation.reservation_time.slice(0, 5);

  return new Date(
    `${date}T${time}:00+05:00`
  ).getTime();
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    )
  );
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

    return Array.from(quantities.entries()).map(
      ([id, quantity]) => ({
        id: String(id),
        quantity,
      })
    );
  } catch {
    return [];
  }
}

function readCheckoutAttempt(): CheckoutAttempt | null {
  try {
    const raw = localStorage.getItem(
      CHECKOUT_ATTEMPT_KEY
    );

    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      return null;
    }

    const attempt = parsed as Record<string, unknown>;

    if (
      !isUuid(attempt.key) ||
      typeof attempt.fingerprint !== "string"
    ) {
      return null;
    }

    return {
      key: attempt.key,
      fingerprint: attempt.fingerprint,
    };
  } catch {
    return null;
  }
}

function getCheckoutAttempt(
  fingerprint: string
): CheckoutAttempt {
  const existing = readCheckoutAttempt();

  if (
    existing &&
    existing.fingerprint === fingerprint
  ) {
    return existing;
  }

  const attempt: CheckoutAttempt = {
    key: crypto.randomUUID(),
    fingerprint,
  };

  localStorage.setItem(
    CHECKOUT_ATTEMPT_KEY,
    JSON.stringify(attempt)
  );

  return attempt;
}

function buildFingerprint(
  customerId: string,
  reservationId: number,
  items: CheckoutItem[],
  notes: string
) {
  const sortedItems = [...items]
    .map((item) => ({
      menu_item_id: item.id,
      quantity: item.quantity,
    }))
    .sort(
      (a, b) => a.menu_item_id - b.menu_item_id
    );

  return JSON.stringify({
    customer_id: customerId,
    reservation_id: reservationId,
    items: sortedItems,
    notes: notes.trim(),
  });
}

export default function CheckoutPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const role = session?.user.role ?? "user";

  const isCustomer =
    Boolean(session) && role === "user";

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [reservations, setReservations] = useState<
    Reservation[]
  >([]);

  const [selectedReservationId, setSelectedReservationId] =
    useState("");

  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [confirmation, setConfirmation] =
    useState<OrderConfirmation | null>(null);

  const submitLock = useRef(false);

  const loadCheckout = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const storedCart = readCart();
      setCart(storedCart);

      const [menuResponse, reservationResponse] =
        await Promise.all([
          fetch("/api/menu", {
            credentials: "same-origin",
            cache: "no-store",
          }),

          fetch("/api/reservations", {
            credentials: "same-origin",
            cache: "no-store",
          }),
        ]);

      const menuData = await parseResponse(menuResponse);
      const reservationData = await parseResponse(
        reservationResponse
      );

      if (!Array.isArray(menuData.items)) {
        throw new Error(
          "The restaurant menu could not be loaded."
        );
      }

      if (!Array.isArray(reservationData.reservations)) {
        throw new Error(
          "Your reservations could not be loaded."
        );
      }

      setMenu(menuData.items);
      setReservations(reservationData.reservations);
    } catch (err) {
      setError(errorMessage(err));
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

    if (role === "admin") {
      router.replace("/admin");
      return;
    }

    if (role === "menu_editor") {
      router.replace("/editor");
      return;
    }

    void loadCheckout();
  }, [
    sessionLoading,
    session,
    role,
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
        dish.is_available !== true ||
        dish.is_published === false ||
        dish.price === null ||
        !Number.isFinite(price) ||
        price <= 0
      ) {
        continue;
      }

      const priceCents = Math.round(price * 100);

      items.push({
        id: Number(dish.id),
        name: dish.name,
        quantity: cartItem.quantity,
        priceCents,
        totalCents:
          priceCents * cartItem.quantity,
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
        const timestamp = reservationTimestamp(
          reservation
        );

        return (
          reservation.status === "confirmed" &&
          Number.isFinite(timestamp) &&
          timestamp > Date.now()
        );
      })
      .sort(
        (a, b) =>
          reservationTimestamp(a) -
          reservationTimestamp(b)
      );
  }, [reservations]);

  const selectedReservation =
    eligibleReservations.find(
      (reservation) =>
        String(reservation.id) ===
        selectedReservationId
    ) ?? null;

  const totalCents = checkoutItems.reduce(
    (sum, item) => sum + item.totalCents,
    0
  );

  const totalQuantity = checkoutItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const canSubmit =
    isCustomer &&
    !loading &&
    !submitting &&
    !confirmation &&
    !invalidCart &&
    checkoutItems.length > 0 &&
    selectedReservation !== null &&
    notes.length <= 1000;

  async function submitOrder(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      !canSubmit ||
      !selectedReservation ||
      !session ||
      submitLock.current
    ) {
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    setError("");
    setNotice("");

    try {
      const reservationId = Number(
        selectedReservation.id
      );

      if (
        !Number.isSafeInteger(reservationId) ||
        reservationId <= 0
      ) {
        throw new Error(
          "Please select a valid reservation."
        );
      }

      const fingerprint = buildFingerprint(
        session.user.id,
        reservationId,
        checkoutItems,
        notes
      );

      // IMPORTANT:
      // Reuse the same UUID for an identical checkout.
      // A changed order receives a different UUID.

      const attempt = getCheckoutAttempt(
        fingerprint
      );

      const payload = {
        checkout_key: attempt.key,
        reservation_id: reservationId,

        items: checkoutItems.map((item) => ({
          menu_item_id: item.id,
          quantity: item.quantity,
        })),

        notes: notes.trim(),
      };

      const response = await fetch("/api/orders", {
        method: "POST",
        credentials: "same-origin",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify(payload),
      });

      const result = await parseResponse(response);

      if (
        !result.order ||
        !result.order.id ||
        !result.order.reservation_id
      ) {
        throw new Error(
          "The server did not return a valid order confirmation. Please check your order history before retrying."
        );
      }

      const confirmedOrder: OrderConfirmation = {
        id: result.order.id,
        reservation_id:
          result.order.reservation_id,
        total: result.order.total,
        status: result.order.status,
        duplicate: result.duplicate === true,
      };

      // Clear checkout data ONLY after the server
      // confirms that an order exists.

      setConfirmation(confirmedOrder);

      localStorage.removeItem(CART_KEY);
      localStorage.removeItem(
        CHECKOUT_ATTEMPT_KEY
      );

      setCart([]);
    } catch (err) {
      setError(
        `${errorMessage(err)} If the request may have reached the restaurant, check My Orders before changing your cart or retrying. An unchanged checkout will reuse its original checkout key.`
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
          size={26}
          className="mr-3 animate-spin text-[#B96B4B]"
        />
        Verifying your Savoria account...
      </main>
    );
  }

  if (confirmation) {
    return (
      <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
        <header className="bg-[#211A17] px-6 py-7 text-center text-white">
          <Link
            href="/"
            className="font-serif text-4xl"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>
        </header>

        <div className="mx-auto flex min-h-[75vh] max-w-3xl items-center px-5 py-16">
          <section className="w-full rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-8 text-center md:p-14">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-green-100 text-green-700">
              <CheckCircle2 size={52} />
            </div>

            <p className="mt-8 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Savoria Preorder Confirmation
            </p>

            <h1 className="mt-5 font-serif text-4xl md:text-5xl">
              Order Confirmed.
            </h1>

            <p className="mx-auto mt-6 max-w-lg text-sm leading-8 text-[#80756D]">
              Your preorder is linked to your selected
              dining reservation and has been received
              by Savoria.
            </p>

            {confirmation.duplicate && (
              <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800">
                Your earlier checkout was already
                processed. No duplicate order was
                created by this retry.
              </div>
            )}

            <div className="mt-9 grid gap-4 rounded-xl bg-[#F4EDE3] p-6 text-left sm:grid-cols-2">
              <div>
                <p className="text-xs text-[#80756D]">
                  Order Number
                </p>

                <p className="mt-2 font-serif text-2xl">
                  #{confirmation.id}
                </p>
              </div>

              <div>
                <p className="text-xs text-[#80756D]">
                  Reservation Number
                </p>

                <p className="mt-2 font-serif text-2xl">
                  #{confirmation.reservation_id}
                </p>
              </div>

              <div>
                <p className="text-xs text-[#80756D]">
                  Order Total
                </p>

                <p className="mt-2 text-lg font-bold text-[#B96B4B]">
                  {money(
                    Math.round(
                      Number(confirmation.total) * 100
                    )
                  )}
                </p>
              </div>

              <div>
                <p className="text-xs text-[#80756D]">
                  Order Status
                </p>

                <p className="mt-2 text-lg font-semibold capitalize">
                  {confirmation.status}
                </p>
              </div>
            </div>

            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link
                href="/account/orders"
                className="inline-flex items-center gap-3 rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white"
              >
                View My Orders
                <ArrowRight size={18} />
              </Link>

              <Link
                href="/account/dashboard"
                className="rounded-xl border border-[#D8C9BA] px-6 py-4 text-sm font-semibold"
              >
                My Dashboard
              </Link>
            </div>
          </section>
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

          <nav className="flex flex-wrap items-center gap-5 text-sm">
            <Link
              href="/menu"
              className="text-[#E6D5C9] hover:text-white"
            >
              Menu
            </Link>

            <Link
              href="/cart"
              className="text-[#E6D5C9] hover:text-white"
            >
              Cart
            </Link>

            <Link
              href="/account/dashboard"
              className="text-[#E6D5C9] hover:text-white"
            >
              My Account
            </Link>

            <Link
              href="/account/orders"
              className="text-[#E6D5C9] hover:text-white"
            >
              My Orders
            </Link>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="bg-[#30231E] px-6 py-14 text-white md:py-16">
        <div className="mx-auto max-w-7xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            Secure Savoria Checkout
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Complete Your{" "}
            <em className="text-[#D99B74]">
              Preorder.
            </em>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            Select your confirmed reservation, review
            your dishes, and send your food preorder
            to the Savoria team.
          </p>

          <div className="mt-7 flex items-center gap-3 text-xs text-[#D8BAA5]">
            <ShieldCheck size={19} />
            Secure reservation-linked checkout
          </div>
        </div>
      </section>

      {/* CONTENT */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        <Link
          href="/cart"
          className="mb-9 inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
        >
          <ArrowLeft size={18} />
          Return to Cart
        </Link>

        {error && (
          <div
            role="alert"
            className="mb-8 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle
              size={21}
              className="shrink-0"
            />
            <span className="flex-1">{error}</span>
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
            className="mb-8 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            {notice}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-80 items-center justify-center gap-3">
            <Loader2
              size={28}
              className="animate-spin text-[#B96B4B]"
            />
            Preparing your checkout...
          </div>
        ) : cart.length === 0 ? (
          <section className="rounded-2xl border border-[#E7D9CA] bg-white px-6 py-20 text-center">
            <ShoppingBag
              size={52}
              className="mx-auto text-[#B96B4B]"
            />

            <h2 className="mt-6 font-serif text-3xl">
              Your Cart Is Empty.
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              Add your favourite dishes before checkout.
            </p>

            <Link
              href="/menu"
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white"
            >
              Browse Menu
              <ArrowRight size={18} />
            </Link>
          </section>
        ) : (
          <form
            onSubmit={(event) =>
              void submitOrder(event)
            }
            className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_390px]"
          >
            <div className="space-y-8">
              {/* RESERVATION SELECTION */}

              <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
                <div className="border-b border-[#E9DED3] p-7 md:p-8">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                    Step 01
                  </p>

                  <h2 className="mt-3 font-serif text-3xl">
                    Select Your Reservation
                  </h2>

                  <p className="mt-4 text-sm leading-7 text-[#80756D]">
                    Choose the confirmed reservation
                    for which your food should be prepared.
                  </p>
                </div>

                <div className="space-y-4 p-6 md:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold">
                      Upcoming Confirmed Bookings
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        void loadCheckout()
                      }
                      disabled={loading || submitting}
                      className="inline-flex items-center gap-2 text-xs font-bold text-[#B96B4B] disabled:opacity-50"
                    >
                      <RefreshCw size={15} />
                      Refresh
                    </button>
                  </div>

                  {eligibleReservations.length === 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
                      <AlertCircle
                        size={24}
                        className="text-amber-800"
                      />

                      <h3 className="mt-4 font-semibold text-amber-900">
                        No Confirmed Reservations
                      </h3>

                      <p className="mt-3 text-sm leading-7 text-amber-900">
                        You need an upcoming confirmed
                        reservation to place a preorder.
                        Pending bookings must be confirmed
                        by the restaurant first.
                      </p>

                      <Link
                        href="/reservations"
                        className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3 text-xs font-bold text-white"
                      >
                        Manage Reservations
                        <ArrowRight size={16} />
                      </Link>
                    </div>
                  ) : (
                    eligibleReservations.map(
                      (reservation) => {
                        const selected =
                          selectedReservationId ===
                          String(reservation.id);

                        return (
                          <label
                            key={String(reservation.id)}
                            className={`block cursor-pointer rounded-xl border p-5 transition ${
                              selected
                                ? "border-[#B96B4B] bg-[#F5E6D9] ring-1 ring-[#B96B4B]"
                                : "border-[#E7D9CA] bg-white hover:border-[#B96B4B]"
                            }`}
                          >
                            <div className="flex items-start gap-4">
                              <input
                                type="radio"
                                name="reservation"
                                value={String(reservation.id)}
                                checked={selected}
                                disabled={submitting}
                                onChange={() => {
                                  setSelectedReservationId(
                                    String(reservation.id)
                                  );
                                  setNotice("");
                                }}
                                className="mt-1 h-5 w-5 accent-[#B96B4B]"
                              />

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <h3 className="font-serif text-xl">
                                    Booking #{reservation.id}
                                  </h3>

                                  <span className="rounded-full bg-green-100 px-3 py-1.5 text-xs font-bold text-green-800">
                                    Confirmed
                                  </span>
                                </div>

                                <div className="mt-5 grid gap-3 text-sm text-[#655A53] sm:grid-cols-2">
                                  <span className="flex items-center gap-2">
                                    <CalendarDays
                                      size={17}
                                      className="text-[#B96B4B]"
                                    />
                                    {formatDate(
                                      reservation.reservation_date
                                    )}
                                  </span>

                                  <span className="flex items-center gap-2">
                                    <Clock3
                                      size={17}
                                      className="text-[#B96B4B]"
                                    />
                                    {formatTime(
                                      reservation.reservation_time
                                    )}{" "}
                                    PKT
                                  </span>

                                  <span className="flex items-center gap-2">
                                    <Users
                                      size={17}
                                      className="text-[#B96B4B]"
                                    />
                                    {reservation.guest_count} guests
                                  </span>

                                  <span className="flex items-center gap-2">
                                    <CalendarCheck
                                      size={17}
                                      className="text-[#B96B4B]"
                                    />
                                    {reservation.table_name ||
                                      "Table assigned"}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </label>
                        );
                      }
                    )
                  )}
                </div>
              </section>

              {/* ORDER NOTES */}

              <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
                <div className="border-b border-[#E9DED3] p-7 md:p-8">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                    Step 02
                  </p>

                  <h2 className="mt-3 font-serif text-3xl">
                    Kitchen Instructions
                  </h2>

                  <p className="mt-4 text-sm leading-7 text-[#80756D]">
                    Add optional preparation requests
                    for the restaurant team.
                  </p>
                </div>

                <div className="p-6 md:p-8">
                  <label
                    htmlFor="order-notes"
                    className="mb-3 block text-sm font-semibold"
                  >
                    Special Instructions
                  </label>

                  <textarea
                    id="order-notes"
                    rows={5}
                    maxLength={1000}
                    value={notes}
                    disabled={submitting}
                    onChange={(event) =>
                      setNotes(event.target.value)
                    }
                    placeholder="e.g. Mild spice, no onions..."
                    className="w-full resize-y rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  />

                  <p className="mt-3 text-right text-xs text-[#80756D]">
                    {notes.length}/1000 characters
                  </p>
                </div>
              </section>

              {/* SECURITY INFORMATION */}

              <div className="flex items-start gap-4 rounded-xl border border-[#E7D9CA] bg-[#F4EDE3] p-6">
                <LockKeyhole
                  size={24}
                  className="shrink-0 text-[#B96B4B]"
                />

                <div>
                  <h3 className="text-sm font-bold">
                    Secure Preorder Protection
                  </h3>

                  <p className="mt-3 text-xs leading-7 text-[#80756D]">
                    Savoria verifies your reservation,
                    checks dish availability, and calculates
                    prices using the restaurant database.
                    Repeated identical checkout submissions
                    reuse the same checkout identifier
                    to help prevent duplicate orders.
                  </p>
                </div>
              </div>
            </div>

            {/* ORDER SUMMARY */}

            <aside className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] lg:sticky lg:top-6">
              <div className="bg-[#211A17] p-7 text-white">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D99B74]">
                  Your Savoria Order
                </p>

                <h2 className="mt-3 font-serif text-3xl">
                  Order Summary
                </h2>

                <p className="mt-3 text-xs text-[#D8BAA5]">
                  {totalQuantity} items selected
                </p>
              </div>

              <div className="space-y-5 p-7">
                {checkoutItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-4 border-b border-[#E9DED3] pb-5"
                  >
                    <div className="flex min-w-0 gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#F2E3D7] text-[#B96B4B]">
                        <UtensilsCrossed size={21} />
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold">
                          {item.name}
                        </h3>

                        <p className="mt-2 text-xs text-[#80756D]">
                          Qty {item.quantity} ×{" "}
                          {money(item.priceCents)}
                        </p>
                      </div>
                    </div>

                    <p className="shrink-0 text-sm font-bold">
                      {money(item.totalCents)}
                    </p>
                  </div>
                ))}

                {invalidCart && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
                    Some dishes are unavailable or exceed
                    checkout limits. Please review your
                    shopping cart.
                  </div>
                )}

                <div className="space-y-4 pt-2">
                  <div className="flex justify-between text-sm text-[#80756D]">
                    <span>Items</span>
                    <span>{totalQuantity}</span>
                  </div>

                  <div className="flex justify-between text-sm text-[#80756D]">
                    <span>Subtotal</span>
                    <span>{money(totalCents)}</span>
                  </div>

                  <div className="border-t border-[#E9DED3] pt-5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-serif text-xl">
                        Total
                      </span>

                      <span className="font-serif text-2xl font-bold text-[#B96B4B]">
                        {money(totalCents)}
                      </span>
                    </div>
                  </div>
                </div>

                {selectedReservation && (
                  <div className="rounded-xl bg-[#F4EDE3] p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                      Selected Reservation
                    </p>

                    <p className="mt-3 text-sm font-semibold">
                      Booking #{selectedReservation.id}
                    </p>

                    <p className="mt-2 text-xs leading-6 text-[#80756D]">
                      {formatDate(
                        selectedReservation.reservation_date
                      )}{" "}
                      at{" "}
                      {formatTime(
                        selectedReservation.reservation_time
                      )}
                    </p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#B96B4B] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2
                        size={19}
                        className="animate-spin"
                      />
                      Processing Preorder...
                    </>
                  ) : (
                    <>
                      <ChefHat size={19} />
                      Place Preorder
                      <ArrowRight size={17} />
                    </>
                  )}
                </button>

                <p className="text-center text-xs leading-6 text-[#80756D]">
                  Your preorder is submitted securely.
                  No online payment is collected here.
                </p>

                <Link
                  href="/cart"
                  className="flex items-center justify-center gap-2 text-xs font-semibold text-[#B96B4B]"
                >
                  <ShoppingBag size={16} />
                  Edit Cart
                </Link>
              </div>
            </aside>
          </form>
        )}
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