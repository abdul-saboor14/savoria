"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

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

type DishForm = {
  name: string;
  description: string;
  category: string;
};

const EMPTY_FORM: DishForm = {
  name: "",
  description: "",
  category: "Main Course",
};

const CATEGORIES = [
  "Appetizers",
  "Main Course",
  "Rice & Biryani",
  "BBQ & Grill",
  "Pasta",
  "Desserts",
  "Beverages",
  "Specials",
];

function formatPrice(value: number | string | null) {
  if (value === null) return "Not priced";

  const amount = Number(value);

  if (!Number.isFinite(amount)) return "Not priced";

  return `PKR ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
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
    <div className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#93867B]">
          {title}
        </p>

        <span className="text-[#B96B4B]">{icon}</span>
      </div>

      <p className="mt-6 font-serif text-4xl">
        {value}
      </p>
    </div>
  );
}

export default function EditorMenuPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const role = session?.user.role ?? "user";
  const isEditor = Boolean(session) && role === "menu_editor";

  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] = useState<
    string | null
  >(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] =
    useState("All");
  const [statusFilter, setStatusFilter] =
    useState("All");

  const [modalOpen, setModalOpen] = useState(false);

  const [editingItem, setEditingItem] =
    useState<MenuItem | null>(null);

  const [form, setForm] = useState<DishForm>({
    ...EMPTY_FORM,
  });

  // ==========================================
  // LOAD MENU
  // ==========================================

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/menu", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });

      const data = await parseResponse(response);

      if (!Array.isArray(data.items)) {
        throw new Error("Invalid menu response.");
      }

      setItems(data.items);
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // ==========================================
  // ROLE CHECK
  // ==========================================

  useEffect(() => {
    if (sessionLoading) return;

    if (!session) {
      router.replace("/admin/login");
      return;
    }

    if (!isEditor) {
      if (role === "admin") {
        router.replace("/admin/menu");
      } else if (role === "waiter") {
        router.replace("/waiter");
      } else {
        router.replace("/account/dashboard");
      }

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

  // ==========================================
  // FILTERS
  // ==========================================

  const categories = useMemo(() => {
    return [
      "All",
      ...Array.from(
        new Set(
          items
            .map((item) => item.category)
            .filter(Boolean)
        )
      ).sort(),
    ];
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    return items.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(query) ||
        (item.description || "")
          .toLowerCase()
          .includes(query) ||
        item.category.toLowerCase().includes(query);

      const matchesCategory =
        categoryFilter === "All" ||
        item.category === categoryFilter;

      const matchesStatus =
        statusFilter === "All" ||
        (statusFilter === "Published" &&
          item.is_published) ||
        (statusFilter === "Draft" &&
          !item.is_published) ||
        (statusFilter === "Unavailable" &&
          !item.is_available);

      return (
        matchesSearch &&
        matchesCategory &&
        matchesStatus
      );
    });
  }, [
    items,
    search,
    categoryFilter,
    statusFilter,
  ]);

  const stats = useMemo(
    () => ({
      total: items.length,
      published: items.filter(
        (item) => item.is_published
      ).length,
      drafts: items.filter(
        (item) => !item.is_published
      ).length,
      unavailable: items.filter(
        (item) => !item.is_available
      ).length,
    }),
    [items]
  );

  // ==========================================
  // MODAL ACTIONS
  // ==========================================

  function openAddModal() {
    setEditingItem(null);
    setForm({ ...EMPTY_FORM });
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function openEditModal(item: MenuItem) {
    setEditingItem(item);

    setForm({
      name: item.name,
      description: item.description || "",
      category: item.category || "Main Course",
    });

    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingItem(null);
    setError("");
  }

  // ==========================================
  // CREATE / UPDATE DISH
  // ==========================================
  //
  // Only send fields that Menu Editors
  // are authorised to modify.
  //
  // Never send:
  // - price
  // - is_available
  // - is_published
  // ==========================================

  async function saveDish(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    setError("");
    setNotice("");

    const name = form.name.trim();
    const description = form.description.trim();
    const category = form.category.trim();

    if (name.length < 2 || name.length > 150) {
      setError(
        "Dish name must contain 2–150 characters."
      );
      return;
    }

    if (description.length > 2000) {
      setError(
        "Description cannot exceed 2000 characters."
      );
      return;
    }

    if (!category || category.length > 100) {
      setError("Please select a valid category.");
      return;
    }

    setSaving(true);

    try {
      const isEditing = editingItem !== null;

      const payload = {
        ...(isEditing
          ? { id: Number(editingItem.id) }
          : {}),
        name,
        description,
        category,
      };

      const response = await fetch("/api/menu", {
        method: isEditing ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      await parseResponse(response);

      setModalOpen(false);
      setEditingItem(null);

      setNotice(
        isEditing
          ? `${name} updated successfully.`
          : `${name} created as a draft.`
      );

      await loadMenu();
    } catch (err) {
      setError(getError(err));
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // DELETE DRAFT
  // ==========================================

  async function deleteDraft(item: MenuItem) {
    if (item.is_published) {
      setError(
        "Published dishes cannot be deleted by a Menu Editor."
      );
      return;
    }

    if (deletingId !== null || saving) {
      return;
    }

    const confirmed = window.confirm(
      `Permanently delete the draft "${item.name}"?`
    );

    if (!confirmed) return;

    setDeletingId(String(item.id));
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/menu", {
        method: "DELETE",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: Number(item.id),
        }),
      });

      await parseResponse(response);

      setNotice(
        `${item.name} deleted successfully.`
      );

      await loadMenu();
    } catch (err) {
      setError(getError(err));
    } finally {
      setDeletingId(null);
    }
  }

  // ==========================================
  // SESSION LOADING
  // ==========================================

  if (
    sessionLoading ||
    !session ||
    !isEditor
  ) {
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

      <header className="bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link
            href="/"
            className="font-serif text-4xl font-semibold"
          >
            Savoria
            <span className="text-[#D99B74]">
              .
            </span>
          </Link>

          <nav className="flex flex-wrap items-center gap-5 text-sm">
            <Link
              href="/editor"
              className="flex items-center gap-2 text-[#E6D5C9] hover:text-white"
            >
              <ArrowLeft size={17} />
              Editor Dashboard
            </Link>

            <Link
              href="/menu"
              className="text-[#E6D5C9] hover:text-white"
            >
              Public Menu
            </Link>

            <span className="flex items-center gap-2 rounded-lg border border-[#B96B4B] px-4 py-2.5 text-xs font-bold text-[#E8B092]">
              <ShieldCheck size={16} />
              Menu Editor
            </span>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="relative overflow-hidden bg-[#30231E] px-6 py-16 text-white">
        <div className="pointer-events-none absolute -right-20 -top-32 h-96 w-96 rounded-full border border-[#B96B4B]/20" />

        <div className="relative mx-auto max-w-7xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.3em] text-[#D99B74]">
            Savoria Staff Workspace
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Menu{" "}
            <em className="text-[#D99B74]">
              Management.
            </em>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            Curate dish descriptions, organise categories,
            and prepare menu content for administrator review.
          </p>

          <div className="mt-8 flex items-center gap-3 text-xs text-[#D8BAA5]">
            <LockKeyhole size={18} />
            Pricing, availability and publishing are
            administrator-only
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">

        {/* PAGE HEADING */}

        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Restaurant Menu Collection
            </p>

            <h2 className="font-serif text-4xl">
              Manage Dishes
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              Add and edit menu content within your
              assigned staff permissions.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            disabled={saving || deletingId !== null}
            className="inline-flex items-center gap-3 rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-50"
          >
            <Plus size={20} />
            Add New Dish
          </button>
        </div>

        {/* ERROR ALERT */}

        {error && (
          <div
            role="alert"
            className="mb-7 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle
              size={21}
              className="shrink-0"
            />

            <span className="flex-1">
              {error}
            </span>

            <button
              type="button"
              onClick={() => setError("")}
              className="font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* SUCCESS ALERT */}

        {notice && (
          <div
            role="status"
            className="mb-7 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2
              size={21}
              className="shrink-0"
            />

            <span className="flex-1">
              {notice}
            </span>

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

        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Dishes"
            value={stats.total}
            icon={<UtensilsCrossed size={23} />}
          />

          <StatCard
            title="Published"
            value={stats.published}
            icon={<Eye size={23} />}
          />

          <StatCard
            title="Drafts"
            value={stats.drafts}
            icon={<ClipboardList size={23} />}
          />

          <StatCard
            title="Unavailable"
            value={stats.unavailable}
            icon={<EyeOff size={23} />}
          />
        </div>

        {/* FILTERS */}

        <section className="mb-9 rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-6">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="relative w-full max-w-md">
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
                placeholder="Search dishes..."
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
                className={
                  loading ? "animate-spin" : ""
                }
              />
              Refresh Menu
            </button>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <select
              value={categoryFilter}
              onChange={(event) =>
                setCategoryFilter(event.target.value)
              }
              aria-label="Filter by category"
              className="rounded-xl border border-[#D8C9BA] bg-white px-4 py-3 text-sm"
            >
              {categories.map((category) => (
                <option
                  key={category}
                  value={category}
                >
                  {category === "All"
                    ? "All Categories"
                    : category}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              aria-label="Filter by status"
              className="rounded-xl border border-[#D8C9BA] bg-white px-4 py-3 text-sm"
            >
              <option value="All">
                All Statuses
              </option>

              <option value="Published">
                Published
              </option>

              <option value="Draft">
                Drafts
              </option>

              <option value="Unavailable">
                Unavailable
              </option>
            </select>
          </div>
        </section>

        {/* DISH CARDS */}

        {loading ? (
          <div className="flex min-h-80 items-center justify-center gap-3">
            <Loader2
              size={28}
              className="animate-spin text-[#B96B4B]"
            />
            Loading menu dishes...
          </div>
        ) : filteredItems.length === 0 ? (
          <section className="rounded-2xl border border-[#E7D9CA] bg-white px-6 py-20 text-center">
            <ChefHat
              size={50}
              className="mx-auto text-[#B96B4B]"
            />

            <h3 className="mt-6 font-serif text-3xl">
              {items.length === 0
                ? "No dishes added yet."
                : "No matching dishes found."}
            </h3>

            <p className="mt-5 text-sm text-[#80756D]">
              Create a new dish draft or adjust your filters.
            </p>

            <button
              type="button"
              onClick={openAddModal}
              className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white"
            >
              <Plus size={19} />
              Add New Dish
            </button>
          </section>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {filteredItems.map((item) => {
              const isDeleting =
                deletingId === String(item.id);

              return (
                <article
                  key={String(item.id)}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]"
                >
                  {/* IMAGE PLACEHOLDER */}

                  <div className="flex h-40 items-center justify-center bg-[#EDE1D5]">
                    <div className="text-center text-[#B96B4B]">
                      <UtensilsCrossed
                        size={40}
                        className="mx-auto mb-3"
                        strokeWidth={1.3}
                      />

                      <p className="text-xs font-bold tracking-[0.2em]">
                        SAVORIA
                      </p>
                    </div>
                  </div>

                  {/* CARD CONTENT */}

                  <div className="flex flex-1 flex-col p-7">
                    <div className="mb-4 flex flex-wrap gap-2">
                      <span
                        className={`rounded-full px-3 py-2 text-xs font-bold ${
                          item.is_published
                            ? "bg-green-100 text-green-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {item.is_published
                          ? "Published"
                          : "Draft"}
                      </span>

                      {!item.is_available && (
                        <span className="rounded-full bg-red-100 px-3 py-2 text-xs font-bold text-red-700">
                          Unavailable
                        </span>
                      )}
                    </div>

                    <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                      {item.category}
                    </p>

                    <h3 className="font-serif text-3xl">
                      {item.name}
                    </h3>

                    <p className="mt-4 flex-1 text-sm leading-7 text-[#80756D]">
                      {item.description ||
                        "No description added yet."}
                    </p>

                    {/* READ-ONLY PRICE */}

                    <div className="mt-6 border-t border-[#E9DED3] pt-5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-[#80756D]">
                          Administrator Price
                        </span>

                        <strong className="text-sm text-[#B96B4B]">
                          {formatPrice(item.price)}
                        </strong>
                      </div>

                      <p className="mt-2 flex items-center gap-2 text-xs text-[#80756D]">
                        <LockKeyhole size={14} />
                        Price editing is restricted
                      </p>
                    </div>

                    {/* EDIT AND DELETE */}

                    <div className="mt-6 space-y-3">
                      <button
                        type="button"
                        onClick={() =>
                          openEditModal(item)
                        }
                        disabled={
                          saving ||
                          deletingId !== null
                        }
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-50"
                      >
                        <Edit3 size={17} />
                        Edit Dish Content
                      </button>

                      {!item.is_published && (
                        <button
                          type="button"
                          onClick={() =>
                            void deleteDraft(item)
                          }
                          disabled={
                            saving ||
                            deletingId !== null
                          }
                          className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-5 py-3.5 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2
                              size={17}
                              className="animate-spin"
                            />
                          ) : (
                            <Trash2 size={16} />
                          )}
                          Delete Draft
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* PERMISSIONS */}

        <section className="mt-12 rounded-2xl bg-[#211A17] p-8 text-white">
          <div className="flex items-start gap-4">
            <ShieldCheck
              size={27}
              className="shrink-0 text-[#D99B74]"
            />

            <div>
              <h3 className="font-serif text-3xl">
                Editor Permissions
              </h3>

              <p className="mt-4 text-sm leading-8 text-[#C6B5A9]">
                Your role can create and update dish names,
                descriptions and categories. You can also
                view dish availability. Prices, availability
                controls, publication status, orders,
                reservations and staff management are
                controlled by the Main Admin.
              </p>

              <p className="mt-3 text-xs text-[#D99B74]">
                New dishes remain drafts until an
                administrator adds pricing and publishes them.
              </p>
            </div>
          </div>
        </section>

        {/* NAVIGATION */}

        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/editor"
            className="flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowLeft size={18} />
            Back to Editor Dashboard
          </Link>

          <Link
            href="/menu"
            className="flex items-center gap-2 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white"
          >
            View Public Menu
            <ArrowRight size={18} />
          </Link>
        </div>
      </div>

      {/* ADD / EDIT MODAL */}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#120D0B]/80 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="editor-dish-modal-title"
            className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-[#FFFCF8] shadow-2xl"
          >
            {/* MODAL HEADER */}

            <div className="flex items-center justify-between gap-4 bg-[#211A17] px-7 py-6 text-white">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#D99B74]">
                  Savoria Menu Workspace
                </p>

                <h2
                  id="editor-dish-modal-title"
                  className="font-serif text-3xl"
                >
                  {editingItem
                    ? "Edit Dish Content"
                    : "Create Dish Draft"}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close dish editor"
                className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-50"
              >
                <X size={23} />
              </button>
            </div>

            {/* EDIT FORM */}

            <form onSubmit={saveDish}>
              <div className="max-h-[65vh] space-y-6 overflow-y-auto p-7">

                {/* MODAL ERROR */}

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}

                {/* NAME */}

                <div>
                  <label
                    htmlFor="editor-dish-name"
                    className="mb-3 block text-sm font-bold"
                  >
                    Dish Name
                  </label>

                  <input
                    id="editor-dish-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={150}
                    value={form.name}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    disabled={saving}
                    placeholder="e.g. Chicken Karahi"
                    className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  />
                </div>

                {/* DESCRIPTION */}

                <div>
                  <label
                    htmlFor="editor-dish-description"
                    className="mb-3 block text-sm font-bold"
                  >
                    Description
                  </label>

                  <textarea
                    id="editor-dish-description"
                    rows={5}
                    maxLength={2000}
                    value={form.description}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    disabled={saving}
                    placeholder="Describe the ingredients, flavour and preparation..."
                    className="w-full resize-y rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  />
                </div>

                {/* CATEGORY */}

                <div>
                  <label
                    htmlFor="editor-dish-category"
                    className="mb-3 block text-sm font-bold"
                  >
                    Category
                  </label>

                  <select
                    id="editor-dish-category"
                    value={form.category}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        category: event.target.value,
                      }))
                    }
                    disabled={saving}
                    className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  >
                    {Array.from(
                      new Set([
                        ...CATEGORIES,
                        form.category,
                      ])
                    ).map((category) => (
                      <option
                        key={category}
                        value={category}
                      >
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                {/* ADMIN-ONLY SETTINGS */}

                <div className="rounded-xl border border-[#E7D9CA] bg-[#F4EDE3] p-5">
                  <div className="flex items-center gap-3">
                    <LockKeyhole
                      size={21}
                      className="text-[#B96B4B]"
                    />

                    <p className="text-sm font-semibold">
                      Administrator-Controlled Settings
                    </p>
                  </div>

                  <p className="mt-3 text-xs leading-7 text-[#80756D]">
                    Dish pricing, availability and publishing
                    cannot be changed in the Menu Editor
                    workspace. Only the Main Admin can
                    manage them.
                  </p>
                </div>
              </div>

              {/* MODAL ACTIONS */}

              <div className="flex flex-wrap justify-end gap-3 border-t border-[#E7D9CA] p-6">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-lg border border-[#D8C9BA] px-6 py-3.5 text-sm font-semibold disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Loader2
                        size={18}
                        className="animate-spin"
                      />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={19} />
                      {editingItem
                        ? "Save Changes"
                        : "Create Draft"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* FOOTER */}

      <footer className="bg-[#211A17] px-6 py-10 text-center text-[#E9DED2]">
        <Link
          href="/"
          className="font-serif text-4xl"
        >
          Savoria
          <span className="text-[#D99B74]">
            .
          </span>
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