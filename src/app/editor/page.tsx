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
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChefHat,
  Clock3,
  FilePenLine,
  LayoutDashboard,
  Loader2,
  LockKeyhole,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type MenuItem = {
  id: number | string;
  name: string;
  description: string;
  category: string;
  price: string | number | null;
  is_available: boolean;
  is_published: boolean;
};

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
    <div className="rounded-2xl border border-[#E6D8CB] bg-[#FFFCF8] p-6">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#918177]">
          {title}
        </p>

        <span className="text-[#B96B4B]">{icon}</span>
      </div>

      <p className="mt-6 font-serif text-4xl">{value}</p>
    </div>
  );
}

export default function EditorDashboardPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  const role = session?.user.role ?? "user";
  const isEditor = Boolean(session) && role === "menu_editor";

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/menu", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load menu information."
        );
      }

      if (!Array.isArray(result.items)) {
        throw new Error("Invalid menu response.");
      }

      setMenu(result.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load menu statistics."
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

    if (!isEditor) {
      router.replace(
        role === "admin" ? "/admin" : "/account"
      );
      return;
    }

    void loadMenu();
  }, [
    sessionLoading,
    session,
    isEditor,
    role,
    router,
    loadMenu,
  ]);

  const statistics = useMemo(() => {
    return {
      total: menu.length,
      published: menu.filter(
        (item) => item.is_published
      ).length,
      drafts: menu.filter(
        (item) => !item.is_published
      ).length,
      unavailable: menu.filter(
        (item) => !item.is_available
      ).length,
    };
  }, [menu]);

  const recentDishes = useMemo(() => {
    return [...menu].slice(0, 6);
  }, [menu]);

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);
    setError("");

    try {
      const result = await authClient.signOut();

      if (result.error) {
        throw new Error(
          result.error.message || "Unable to sign out."
        );
      }

      router.replace("/admin/login");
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

  if (sessionLoading || !session || !isEditor) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED] text-[#211A17]">
        <Loader2
          size={26}
          className="mr-3 animate-spin text-[#B96B4B]"
        />
        Verifying Menu Editor access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      {/* HEADER */}

      <header className="border-b border-white/10 bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link
            href="/"
            className="font-serif text-4xl font-semibold"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <div className="flex flex-wrap items-center gap-5">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E8B092]">
              <ShieldCheck size={18} />
              Menu Editor
            </span>

            <Link
              href="/menu"
              className="text-sm text-[#E6D5C9] hover:text-white"
            >
              Public Menu
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              className="inline-flex items-center gap-2 rounded-lg border border-[#B96B4B] px-4 py-3 text-sm font-semibold text-white hover:bg-[#B96B4B] disabled:opacity-50"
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
          </div>
        </div>
      </header>

      {/* HERO */}

      <section className="relative overflow-hidden bg-[#30231E] px-6 py-16 text-white">
        <div className="pointer-events-none absolute -right-20 -top-36 h-96 w-96 rounded-full border border-[#B96B4B]/20" />

        <div className="relative mx-auto max-w-7xl">
          <p className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            <LayoutDashboard size={18} />
            Savoria Staff Workspace
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Editor{" "}
            <em className="text-[#D99B74]">Dashboard.</em>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            Welcome back, {session.user.name}.
            Manage Savoria's menu content from your
            dedicated staff workspace.
          </p>

          <div className="mt-8 inline-flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-5 py-4">
            <ShieldCheck
              size={22}
              className="text-[#D99B74]"
            />

            <div>
              <p className="text-sm font-semibold">
                Restricted Staff Access
              </p>

              <p className="mt-1 text-xs text-[#BCAA9F]">
                Content management permissions only
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        {error && (
          <div
            role="alert"
            className="mb-8 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
              Menu Overview
            </p>

            <h2 className="font-serif text-4xl">
              Your Workspace
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              Review restaurant dishes and manage
              menu information within your permissions.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadMenu()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D8C9BA] bg-white px-5 py-3.5 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {/* STATISTICS */}

        {loading ? (
          <div className="flex min-h-36 items-center justify-center gap-3">
            <Loader2
              size={25}
              className="animate-spin text-[#B96B4B]"
            />
            Loading menu information...
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total Dishes"
              value={statistics.total}
              icon={<UtensilsCrossed size={23} />}
            />

            <StatCard
              title="Published"
              value={statistics.published}
              icon={<CheckCircle2 size={23} />}
            />

            <StatCard
              title="Drafts"
              value={statistics.drafts}
              icon={<FilePenLine size={23} />}
            />

            <StatCard
              title="Unavailable"
              value={statistics.unavailable}
              icon={<XCircle size={23} />}
            />
          </div>
        )}

        {/* WORKSPACE ACTIONS */}

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <Link
            href="/editor/menu"
            className="group rounded-2xl border border-[#E6D8CB] bg-[#FFFCF8] p-8 transition hover:border-[#B96B4B] hover:shadow-lg"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F2E3D7] text-[#B96B4B]">
              <FilePenLine size={31} strokeWidth={1.5} />
            </div>

            <h3 className="mt-7 font-serif text-3xl">
              Manage Menu Content
            </h3>

            <p className="mt-4 text-sm leading-8 text-[#80756D]">
              Add dishes, update names and descriptions,
              organise categories, and adjust availability.
              Price changes and publishing remain reserved
              for the Main Admin.
            </p>

            <span className="mt-7 inline-flex items-center gap-3 text-sm font-bold text-[#B96B4B]">
              Open Menu Workspace
              <ArrowRight
                size={19}
                className="transition group-hover:translate-x-1"
              />
            </span>
          </Link>

          <Link
            href="/menu"
            className="group rounded-2xl border border-[#E6D8CB] bg-[#FFFCF8] p-8 transition hover:border-[#B96B4B] hover:shadow-lg"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F2E3D7] text-[#B96B4B]">
              <BookOpen size={31} strokeWidth={1.5} />
            </div>

            <h3 className="mt-7 font-serif text-3xl">
              View Public Menu
            </h3>

            <p className="mt-4 text-sm leading-8 text-[#80756D]">
              See the published dishes customers can
              browse and order through the Savoria website.
            </p>

            <span className="mt-7 inline-flex items-center gap-3 text-sm font-bold text-[#B96B4B]">
              Explore Public Menu
              <ArrowRight
                size={19}
                className="transition group-hover:translate-x-1"
              />
            </span>
          </Link>
        </div>

        {/* RECENT DISHES */}

        <section className="mt-12 overflow-hidden rounded-2xl border border-[#E6D8CB] bg-[#FFFCF8]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9DED3] p-7">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                Menu Collection
              </p>

              <h3 className="font-serif text-3xl">
                Dishes Overview
              </h3>
            </div>

            <ChefHat
              size={29}
              className="text-[#B96B4B]"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-3 p-14 text-sm text-[#80756D]">
              <Loader2
                size={23}
                className="animate-spin"
              />
              Loading dishes...
            </div>
          ) : recentDishes.length === 0 ? (
            <div className="px-7 py-14 text-center">
              <UtensilsCrossed
                size={42}
                className="mx-auto text-[#B96B4B]"
              />

              <p className="mt-5 font-serif text-2xl">
                No dishes available.
              </p>

              <p className="mt-3 text-sm text-[#80756D]">
                Menu dishes will appear here once added.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E9DED3]">
              {recentDishes.map((dish) => (
                <div
                  key={String(dish.id)}
                  className="flex flex-wrap items-center justify-between gap-5 p-6 md:px-8"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#F2E3D7] text-[#B96B4B]">
                      <UtensilsCrossed size={24} />
                    </div>

                    <div>
                      <h4 className="font-serif text-xl">
                        {dish.name}
                      </h4>

                      <p className="mt-1 text-xs text-[#80756D]">
                        {dish.category}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`rounded-full px-3 py-2 text-xs font-semibold ${
                        dish.is_published
                          ? "bg-green-100 text-green-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {dish.is_published
                        ? "Published"
                        : "Draft"}
                    </span>

                    {!dish.is_available && (
                      <span className="rounded-full bg-red-100 px-3 py-2 text-xs font-semibold text-red-700">
                        Unavailable
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-[#E9DED3] bg-[#F9F4ED] px-7 py-5">
            <Link
              href="/editor/menu"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
            >
              Open Menu Management
              <ArrowRight size={18} />
            </Link>
          </div>
        </section>

        {/* ACCESS RESTRICTIONS */}

        <section className="mt-12 rounded-2xl bg-[#211A17] p-8 text-[#F4EDE3] md:p-10">
          <div className="flex items-start gap-4">
            <LockKeyhole
              size={29}
              className="shrink-0 text-[#D99B74]"
            />

            <div>
              <h3 className="font-serif text-3xl">
                Your Access Permissions
              </h3>

              <p className="mt-5 text-sm leading-8 text-[#C6B5A9]">
                Your Menu Editor account is authorised
                to manage restaurant menu content.
                Changing dish prices, publishing dishes,
                managing customer orders, confirming
                reservations, and administering staff
                accounts require Main Admin permissions.
              </p>

              <p className="mt-4 flex items-center gap-2 text-xs text-[#D99B74]">
                <ShieldCheck size={17} />
                Permissions are checked by the server.
              </p>
            </div>
          </div>
        </section>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowRight size={18} className="rotate-180" />
            Savoria Homepage
          </Link>

          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="inline-flex items-center gap-3 rounded-lg border border-[#D8C9BA] px-6 py-3.5 text-sm font-semibold disabled:opacity-50"
          >
            <LogOut size={18} />
            Sign Out
          </button>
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