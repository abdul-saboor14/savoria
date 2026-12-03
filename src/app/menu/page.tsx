"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  ChefHat,
  Search,
  UtensilsCrossed,
  Loader2,
  RefreshCw,
  ShoppingCart,
  Plus,
  Minus,
  Check,
} from "lucide-react";

type MenuItem = {
  id: number | string;
  name: string;
  description: string;
  category: string;
  price: number | string | null;
  image_url: string | null;
  is_available: boolean;
  is_published: boolean;
};

type CartItem = {
  id: string;
  quantity: number;
};

const CART_KEY = "savoria_cart_v1";

function formatPrice(price: MenuItem["price"]) {
  if (price === null) return "Price unavailable";

  const value = Number(price);

  if (!Number.isFinite(value)) return "Price unavailable";

  return `PKR ${value.toLocaleString("en-PK", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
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
        typeof item !== "object" ||
        item === null ||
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

export default function PublicMenuPage() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cartReady, setCartReady] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [notice, setNotice] = useState("");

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
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      setNotice(
        "Browser storage is unavailable. Your cart may not persist."
      );
    }
  }, [cart, cartReady]);

  async function loadMenu() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/menu", {
        cache: "no-store",
        credentials: "same-origin",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load restaurant menu."
        );
      }

      const publishedItems = (
        Array.isArray(result.items) ? result.items : []
      ).filter(
        (item: MenuItem) =>
          item.is_published &&
          item.is_available &&
          item.price !== null
      );

      setItems(publishedItems);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong loading the menu."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMenu();
  }, []);

  function changeQuantity(id: string, change: number) {
    setCart((current) => {
      const existing = current.find((item) => item.id === id);
      const nextQuantity = (existing?.quantity ?? 0) + change;

      if (nextQuantity <= 0) {
        return current.filter((item) => item.id !== id);
      }

      if (nextQuantity > 99) return current;

      if (existing) {
        return current.map((item) =>
          item.id === id
            ? { ...item, quantity: nextQuantity }
            : item
        );
      }

      return [...current, { id, quantity: nextQuantity }];
    });
  }

  function addToCart(item: MenuItem) {
    changeQuantity(String(item.id), 1);
    setNotice(`${item.name} added to your cart.`);
  }

  const categories = useMemo(
    () => [
      "All",
      ...Array.from(
        new Set(items.map((item) => item.category))
      ).sort(),
    ],
    [items]
  );

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    return items.filter((item) => {
      const categoryMatches =
        category === "All" || item.category === category;

      const searchMatches =
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.description || "")
          .toLowerCase()
          .includes(query);

      return categoryMatches && searchMatches;
    });
  }, [items, category, search]);

  const cartCount = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      <style>{`
        .menu-serif {
          font-family: Georgia, "Times New Roman", serif;
        }

        .menu-card {
          transition: transform .25s ease, box-shadow .25s ease;
        }

        .menu-card:hover {
          transform: translateY(-5px);
          box-shadow: 0 16px 40px rgba(33,26,23,.1);
        }
      `}</style>

      {/* HEADER */}
      <header className="bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link href="/" className="menu-serif text-4xl font-bold">
            Savoria<span className="text-[#D99B74]">.</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-5 text-sm">
            <Link
              href="/"
              className="flex items-center gap-2 text-[#E6D5C9]"
            >
              <ArrowLeft size={17} />
              Home
            </Link>

            <Link
              href="/cart"
              className="flex items-center gap-2 rounded-lg border border-[#B96B4B] px-4 py-3 font-bold text-white"
            >
              <ShoppingCart size={19} />
              Cart
              <span
                aria-label={`${cartCount} items in cart`}
                className="rounded-full bg-[#B96B4B] px-2 py-0.5 text-xs"
              >
                {cartCount}
              </span>
            </Link>

            <Link
              href="/login"
              className="text-[#E6D5C9]"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      {/* HERO */}
      <section className="bg-[#30231E] px-6 py-20 text-center text-white md:py-28">
        <p className="mb-5 text-xs font-bold uppercase tracking-[0.3em] text-[#D99B74]">
          The Savoria Collection
        </p>

        <h1 className="menu-serif text-6xl md:text-8xl">
          Explore Our <em className="text-[#D99B74]">Menu.</em>
        </h1>

        <p className="mx-auto mt-7 max-w-xl text-sm leading-8 text-[#E8DCD3]">
          Thoughtfully prepared dishes, rich flavours,
          and memorable dining experiences.
        </p>
      </section>

      {/* MENU CONTENT */}
      <section className="mx-auto max-w-7xl px-5 py-14 md:px-8 md:py-20">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Crafted With Passion
            </p>

            <h2 className="menu-serif text-4xl md:text-5xl">
              Discover Your Next Favourite
            </h2>
          </div>

          <Link
            href="/cart"
            className="inline-flex items-center gap-3 rounded-lg bg-[#B96B4B] px-5 py-4 text-sm font-bold text-white"
          >
            <ShoppingCart size={19} />
            View Cart ({cartCount})
            <ArrowUpRight size={17} />
          </Link>
        </div>

        {notice && (
          <div
            role="status"
            className="mb-7 flex items-center gap-3 rounded-lg border border-[#C9D9C8] bg-[#EDF5EA] px-5 py-4 text-sm text-[#355D3F]"
          >
            <Check size={20} />
            {notice}

            <button
              type="button"
              onClick={() => setNotice("")}
              className="ml-auto font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div className="relative w-full max-w-md">
            <Search
              size={19}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#B96B4B]"
            />

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search delicious dishes..."
              aria-label="Search dishes"
              className="w-full rounded-xl border border-[#E0D4C7] bg-white py-4 pl-12 pr-4 text-sm outline-none focus:border-[#B96B4B]"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadMenu()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-[#D8C9BA] px-5 py-3 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? "animate-spin" : ""}
            />
            Refresh Menu
          </button>
        </div>

        {/* CATEGORY FILTERS */}
        <div className="mb-12 flex flex-wrap gap-3">
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setCategory(name)}
              aria-pressed={category === name}
              className={`rounded-full px-5 py-3 text-xs font-bold transition ${
                category === name
                  ? "bg-[#B96B4B] text-white"
                  : "border border-[#E0D4C7] bg-white text-[#80756D] hover:border-[#B96B4B]"
              }`}
            >
              {name === "All" ? "All Dishes" : name}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-8 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[300px] items-center justify-center gap-3">
            <Loader2
              className="animate-spin text-[#B96B4B]"
              size={29}
            />
            <span>Loading menu...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-[#E0D4C7] bg-white px-6 py-20 text-center">
            <ChefHat
              size={48}
              className="mx-auto mb-5 text-[#B96B4B]"
            />

            <h3 className="menu-serif text-3xl">
              {items.length === 0
                ? "Our menu is coming together."
                : "No matching dishes found."}
            </h3>

            <p className="mt-4 text-sm text-[#80756D]">
              {items.length === 0
                ? "Check back soon for our latest dishes."
                : "Try a different category or search term."}
            </p>
          </div>
        ) : (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => {
              const quantity =
                cart.find(
                  (cartItem) => cartItem.id === String(item.id)
                )?.quantity ?? 0;

              return (
                <article
                  key={String(item.id)}
                  className="menu-card flex flex-col overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]"
                >
                  {/* IMAGE PLACEHOLDER - CLOUDFLARE LATER */}
                  <div className="flex h-44 items-center justify-center bg-[#E9DED2]">
                    <div className="text-center text-[#B96B4B]">
                      <UtensilsCrossed
                        size={43}
                        strokeWidth={1.2}
                        className="mx-auto mb-3"
                      />
                      <span className="text-xs font-bold tracking-[0.25em]">
                        SAVORIA
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-7">
                    <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                      {item.category}
                    </p>

                    <h3 className="menu-serif text-[28px] leading-tight">
                      {item.name}
                    </h3>

                    <p className="mt-4 flex-1 text-sm leading-7 text-[#80756D]">
                      {item.description ||
                        "Prepared with care by Savoria."}
                    </p>

                    <div className="mt-6 border-t border-[#E9DED3] pt-5">
                      <p className="mb-4 text-xl font-bold text-[#B96B4B]">
                        {formatPrice(item.price)}
                      </p>

                      {quantity === 0 ? (
                        <button
                          type="button"
                          onClick={() => addToCart(item)}
                          disabled={!cartReady}
                          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-50"
                        >
                          <Plus size={19} />
                          Add to Cart
                        </button>
                      ) : (
                        <div className="flex items-center justify-between rounded-lg border border-[#D8C9BA] bg-[#F8F3EC] px-3 py-2">
                          <button
                            type="button"
                            onClick={() =>
                              changeQuantity(String(item.id), -1)
                            }
                            aria-label={`Remove one ${item.name}`}
                            className="rounded-md bg-white p-2 text-[#B96B4B]"
                          >
                            <Minus size={19} />
                          </button>

                          <span className="text-sm font-bold">
                            {quantity} in Cart
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              changeQuantity(String(item.id), 1)
                            }
                            disabled={quantity >= 99}
                            aria-label={`Add one ${item.name}`}
                            className="rounded-md bg-[#B96B4B] p-2 text-white disabled:opacity-50"
                          >
                            <Plus size={19} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="bg-[#211A17] px-6 py-12 text-center text-[#E9DED2]">
        <Link href="/" className="menu-serif text-4xl">
          Savoria<span className="text-[#D99B74]">.</span>
        </Link>

        <p className="mt-5 text-xs text-[#BCAA9F]">
          Beautiful food. Wonderful moments.
        </p>

        <p className="mt-8 text-xs text-[#9D9088]">
          © {new Date().getFullYear()} Savoria.
          All rights reserved.
        </p>
      </footer>
    </main>
  );
}