"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ShoppingCart,
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  UtensilsCrossed,
  Loader2,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  ChefHat,
  CheckCircle2,
} from "lucide-react";

type CartItem = {
  id: string;
  quantity: number;
};

type MenuItem = {
  id: number | string;
  name: string;
  description: string;
  category: string;
  price: number | string | null;
  is_available: boolean;
  is_published: boolean;
};

type CartDetail = {
  id: string;
  quantity: number;
  dish: MenuItem | null;
  valid: boolean;
  unitPrice: number;
};

const CART_KEY = "savoria_cart_v1";

function formatPrice(amount: number) {
  return `PKR ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function readCart(): CartItem[] {
  try {
    const stored = localStorage.getItem(CART_KEY);

    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);

    if (!Array.isArray(parsed)) return [];

    const merged = new Map<string, number>();

    for (const item of parsed) {
      if (
        !item ||
        typeof item !== "object" ||
        !("id" in item) ||
        !("quantity" in item)
      ) {
        continue;
      }

      const id = String(item.id);
      const quantity = Number(item.quantity);

      if (
        !/^[1-9]\d*$/.test(id) ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1
      ) {
        continue;
      }

      merged.set(
        id,
        Math.min(99, (merged.get(id) ?? 0) + quantity)
      );
    }

    return Array.from(merged, ([id, quantity]) => ({
      id,
      quantity,
    }));
  } catch {
    return [];
  }
}

export default function CartPage() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);

  const [cartReady, setCartReady] = useState(false);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/menu", {
        cache: "no-store",
        credentials: "same-origin",
      });

      const data = await response.json();

      if (!response.ok || !Array.isArray(data.items)) {
        throw new Error(
          data.error || "Unable to load the latest menu."
        );
      }

      setMenu(data.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load the restaurant menu."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setCart(readCart());
    setCartReady(true);

    function syncCart() {
      setCart(readCart());
    }

    window.addEventListener("storage", syncCart);

    return () => {
      window.removeEventListener("storage", syncCart);
    };
  }, []);

  useEffect(() => {
    if (!cartReady) return;

    try {
      localStorage.setItem(
        CART_KEY,
        JSON.stringify(cart)
      );
    } catch {
      setNotice(
        "Your browser could not save the cart."
      );
    }
  }, [cart, cartReady]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  function changeQuantity(id: string, difference: number) {
    setCart((current) =>
      current
        .map((item) =>
          item.id === id
            ? {
                ...item,
                quantity: Math.max(
                  0,
                  Math.min(99, item.quantity + difference)
                ),
              }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function removeItem(id: string) {
    setCart((current) =>
      current.filter((item) => item.id !== id)
    );

    setNotice("Dish removed from your cart.");
  }

  function clearCart() {
    if (!window.confirm("Clear your entire cart?")) {
      return;
    }

    setCart([]);
    setNotice("Your cart has been cleared.");
  }

  const cartDetails = useMemo<CartDetail[]>(() => {
    return cart.map((cartItem) => {
      const dish =
        menu.find(
          (item) =>
            String(item.id) === cartItem.id
        ) ?? null;

      const price =
        dish?.price === null ||
        dish?.price === undefined
          ? NaN
          : Number(dish.price);

      const valid =
        dish !== null &&
        dish.is_published &&
        dish.is_available &&
        Number.isFinite(price) &&
        price >= 0;

      return {
        id: cartItem.id,
        quantity: cartItem.quantity,
        dish,
        valid,
        unitPrice: valid ? price : 0,
      };
    });
  }, [cart, menu]);

  const unavailableItems = cartDetails.filter(
    (item) => !item.valid
  );

  const subtotalCents = cartDetails.reduce(
    (sum, item) =>
      sum +
      (item.valid
        ? Math.round(item.unitPrice * 100) * item.quantity
        : 0),
    0
  );

  const subtotal = subtotalCents / 100;

  const totalQuantity = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const canCheckout =
    cartReady &&
    !loading &&
    !error &&
    cart.length > 0 &&
    unavailableItems.length === 0;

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

          <div className="flex flex-wrap items-center gap-5">
            <Link
              href="/menu"
              className="flex items-center gap-2 text-sm text-[#E6D5C9]"
            >
              <ArrowLeft size={17} />
              Continue Shopping
            </Link>

            <span className="flex items-center gap-2 rounded-lg border border-[#B96B4B] px-4 py-3 text-sm">
              <ShoppingCart size={19} />
              Cart ({totalQuantity})
            </span>
          </div>
        </div>
      </header>

      {/* HERO */}

      <section className="bg-[#30231E] px-6 py-16 text-center text-white md:py-20">
        <p className="mb-5 text-xs font-bold uppercase tracking-[0.3em] text-[#D99B74]">
          Savoria Dining Experience
        </p>

        <h1 className="font-serif text-5xl md:text-7xl">
          Your Shopping{" "}
          <em className="text-[#D99B74]">Cart.</em>
        </h1>

        <p className="mx-auto mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
          A collection of your favourite flavours,
          carefully selected for your next memorable meal.
        </p>
      </section>

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        {/* MESSAGES */}

        {notice && (
          <div
            role="status"
            className="mb-7 flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2 size={20} />
            <span className="flex-1">{notice}</span>

            <button
              type="button"
              onClick={() => setNotice("")}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-7 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle size={20} />
            {error}
          </div>
        )}

        {loading || !cartReady ? (
          <div className="flex min-h-80 items-center justify-center gap-3">
            <Loader2
              size={28}
              className="animate-spin text-[#B96B4B]"
            />
            Loading your shopping cart...
          </div>
        ) : cart.length === 0 ? (
          /* EMPTY CART */

          <div className="rounded-2xl border border-[#E7D9CA] bg-white px-6 py-20 text-center">
            <div className="mx-auto mb-7 flex h-24 w-24 items-center justify-center rounded-full bg-[#F1E1D4] text-[#B96B4B]">
              <ShoppingBag size={43} />
            </div>

            <h2 className="font-serif text-4xl">
              Your cart is empty.
            </h2>

            <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-[#80756D]">
              Explore the Savoria menu and discover
              something delicious to add to your cart.
            </p>

            <Link
              href="/menu"
              className="mt-8 inline-flex items-center gap-3 rounded-lg bg-[#B96B4B] px-7 py-4 text-sm font-bold text-white hover:bg-[#A65B3C]"
            >
              Explore Our Menu
              <ArrowRight size={18} />
            </Link>
          </div>
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[1fr_370px]">
            {/* CART ITEMS */}

            <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9DED3] p-7">
                <div>
                  <h2 className="font-serif text-3xl">
                    Your Selected Dishes
                  </h2>

                  <p className="mt-2 text-sm text-[#80756D]">
                    {totalQuantity} item
                    {totalQuantity === 1 ? "" : "s"} in your cart
                  </p>
                </div>

                <button
                  type="button"
                  onClick={clearCart}
                  className="flex items-center gap-2 rounded-lg border border-red-200 px-4 py-3 text-xs font-bold text-red-600 hover:bg-red-50"
                >
                  <Trash2 size={16} />
                  Clear Cart
                </button>
              </div>

              {cartDetails.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col gap-5 border-b border-[#E9DED3] p-6 last:border-b-0 sm:flex-row"
                >
                  {/* IMAGE PLACEHOLDER */}

                  <div className="flex h-32 w-full shrink-0 items-center justify-center rounded-xl bg-[#EDE1D5] sm:w-36">
                    <UtensilsCrossed
                      size={41}
                      strokeWidth={1.3}
                      className="text-[#B96B4B]"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                      {item.dish?.category ??
                        "Unavailable Dish"}
                    </p>

                    <h3 className="font-serif text-2xl">
                      {item.dish?.name ??
                        `Dish #${item.id}`}
                    </h3>

                    <p className="mt-3 text-sm leading-6 text-[#80756D]">
                      {item.dish?.description ||
                        "Selected from the Savoria menu."}
                    </p>

                    {!item.valid && (
                      <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-red-600">
                        <AlertCircle size={16} />
                        This dish is unavailable.
                      </p>
                    )}

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                      {/* QUANTITY CONTROLS */}

                      <div className="flex items-center rounded-lg border border-[#D8C9BA] bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            changeQuantity(item.id, -1)
                          }
                          aria-label="Decrease quantity"
                          className="p-3 text-[#B96B4B]"
                        >
                          <Minus size={18} />
                        </button>

                        <span className="min-w-10 text-center text-sm font-bold">
                          {item.quantity}
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            changeQuantity(item.id, 1)
                          }
                          disabled={item.quantity >= 99}
                          aria-label="Increase quantity"
                          className="p-3 text-[#B96B4B] disabled:opacity-40"
                        >
                          <Plus size={18} />
                        </button>
                      </div>

                      <div className="text-right">
                        <p className="text-lg font-bold text-[#B96B4B]">
                          {item.valid
                            ? formatPrice(
                                (Math.round(item.unitPrice * 100) *
                                  item.quantity) /
                                  100
                              )
                            : "Unavailable"}
                        </p>

                        {item.valid && (
                          <p className="mt-1 text-xs text-[#80756D]">
                            {formatPrice(item.unitPrice)} each
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="mt-5 flex items-center gap-2 text-xs font-semibold text-red-600 hover:underline"
                    >
                      <Trash2 size={15} />
                      Remove Dish
                    </button>
                  </div>
                </article>
              ))}
            </section>

            {/* ORDER SUMMARY */}

            <aside className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-7 lg:sticky lg:top-8">
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
                Your Selection
              </p>

              <h2 className="font-serif text-3xl">
                Order Summary
              </h2>

              <div className="mt-8 space-y-5 border-b border-[#E9DED3] pb-7">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#80756D]">
                    Selected Items
                  </span>

                  <span className="font-semibold">
                    {totalQuantity}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#80756D]">
                    Subtotal
                  </span>

                  <span className="font-semibold">
                    {formatPrice(subtotal)}
                  </span>
                </div>
              </div>

              <div className="mt-7 flex items-center justify-between gap-3">
                <span className="font-serif text-2xl">
                  Total
                </span>

                <strong className="text-2xl text-[#B96B4B]">
                  {formatPrice(subtotal)}
                </strong>
              </div>

              <p className="mt-4 text-xs leading-6 text-[#80756D]">
                Prices and availability will be verified
                again when you place your order.
              </p>

              {unavailableItems.length > 0 && (
                <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
                  {unavailableItems.length} dish
                  selection(s) are unavailable.
                  Remove them before checkout.
                </div>
              )}

              {/* SECURE CHECKOUT NOTICE */}

              <div className="mt-8 rounded-xl border border-[#E3D3C4] bg-[#F4EDE3] p-5">
                <div className="flex items-center gap-3">
                  <ShieldCheck
                    size={22}
                    className="text-[#B96B4B]"
                  />

                  <span className="text-sm font-semibold">
                    Secure Checkout
                  </span>
                </div>

                <p className="mt-3 text-xs leading-6 text-[#80756D]">
                  Sign in to your Savoria customer account
                  to complete your order securely.
                </p>
              </div>

              {/* CHECKOUT BUTTON */}

              {canCheckout ? (
                <Link
                  href="/checkout"
                  className="mt-8 flex w-full items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C]"
                >
                  Proceed to Checkout
                  <ArrowRight size={19} />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className="mt-8 flex w-full cursor-not-allowed items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white opacity-50"
                >
                  Proceed to Checkout
                  <ArrowRight size={19} />
                </button>
              )}

              <Link
                href="/menu"
                className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-[#D8C9BA] px-5 py-3.5 text-sm font-semibold hover:bg-[#F4EDE3]"
              >
                <ArrowLeft size={17} />
                Continue Shopping
              </Link>

              <button
                type="button"
                onClick={() => void loadMenu()}
                disabled={loading}
                className="mt-4 flex w-full items-center justify-center gap-2 text-xs font-semibold text-[#80756D] disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh Menu Prices
              </button>
            </aside>
          </div>
        )}

        {/* FOOTER NOTE */}

        <div className="mt-12 flex items-center justify-center gap-3 text-xs text-[#80756D]">
          <ChefHat size={18} className="text-[#B96B4B]" />
          Crafted with care. Served with soul.
        </div>
      </div>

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