"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  Search,
  UtensilsCrossed,
  ChefHat,
  ImageIcon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type MenuItem = {
  id: number | string;
  name: string;
  description: string;
  category: string;
  price: string | number | null;
  image_url: string | null;
  is_available: boolean;
  is_published: boolean;
};

type MenuForm = {
  name: string;
  description: string;
  category: string;
  price: string;
  image_url: string;
  is_available: boolean;
  is_published: boolean;
};

const categories = [
  "Starters",
  "Main Course",
  "Pakistani Cuisine",
  "BBQ & Grills",
  "Pasta",
  "Pizza",
  "Burgers",
  "Desserts",
  "Beverages",
  "Other",
];

const emptyForm: MenuForm = {
  name: "",
  description: "",
  category: "Main Course",
  price: "",
  image_url: "",
  is_available: true,
  is_published: false,
};

const inputClass =
  "w-full rounded-xl border border-[#E1D5C8] bg-[#FFFCF8] px-4 py-3 text-sm text-[#211A17] outline-none transition focus:border-[#B96B4B] focus:ring-2 focus:ring-[#B96B4B]/15";

function formatPrice(price: string | number | null) {
  if (price === null) return "Price not set";

  const numeric = Number(price);

  if (!Number.isFinite(numeric)) return "Price unavailable";

  return `PKR ${numeric.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function AdminMenuPage() {
  const router = useRouter();

  const { data: session, isPending } = authClient.useSession();

  const role = session?.user.role ?? "user";
  const isAdmin = role === "admin";
  const isEditor = role === "menu_editor";
  const canManage = isAdmin || isEditor;

  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MenuForm>({ ...emptyForm });

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/menu", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load menu.");
      }

      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load menu items."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isPending) return;

    if (!session) {
      router.replace("/admin/login");
      return;
    }

    if (!canManage) {
      router.replace("/account");
      return;
    }

    void loadMenu();
  }, [isPending, session, canManage, router, loadMenu]);

  function openCreateForm() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function openEditForm(item: MenuItem) {
    setEditingId(String(item.id));

    setForm({
      name: item.name,
      description: item.description ?? "",
      category: item.category,
      price: item.price === null ? "" : String(item.price),
      image_url: item.image_url ?? "",
      is_available: item.is_available,
      is_published: item.is_published,
    });

    setError("");
    setSuccess("");
    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function closeForm() {
    if (saving) return;

    setShowForm(false);
    setEditingId(null);
    setForm({ ...emptyForm });
  }

  function updateForm<K extends keyof MenuForm>(
    key: K,
    value: MenuForm[K]
  ) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function saveDish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving || !canManage) return;

    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      setError("Please enter a dish name.");
      return;
    }

    if (form.name.trim().length > 150) {
      setError("Dish name must not exceed 150 characters.");
      return;
    }

    if (!form.category.trim()) {
      setError("Please choose a category.");
      return;
    }

    if (isAdmin && form.price.trim()) {
      const price = Number(form.price);

      if (
        !Number.isFinite(price) ||
        price < 0 ||
        price > 99999999.99 ||
        !/^\d+(\.\d{1,2})?$/.test(form.price.trim())
      ) {
        setError("Enter a valid price with up to two decimal places.");
        return;
      }
    }

    if (isAdmin && form.is_published && !form.price.trim()) {
      setError("Set a dish price before publishing it.");
      return;
    }

    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      image_url: form.image_url.trim() || null,
      is_available: form.is_available,
    };

    if (editingId) {
      payload.id = Number(editingId);
    }

    // Only administrators may send pricing or publication
    // fields. Editors never include them in API requests.
    if (isAdmin) {
      payload.price = form.price.trim()
        ? Number(form.price)
        : null;

      payload.is_published = form.is_published;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/menu", {
        method: editingId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save dish.");
      }

      const message = editingId
        ? "Dish updated successfully."
        : "New dish created successfully.";

      setShowForm(false);
      setEditingId(null);
      setForm({ ...emptyForm });

      await loadMenu();
      setSuccess(message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save dish."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteDish(item: MenuItem) {
    if (!canManage) return;

    if (isEditor && item.is_published) {
      setError("Only the Main Admin can delete published dishes.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete "${item.name}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingId(String(item.id));
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/menu", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          id: Number(item.id),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to delete dish.");
      }

      await loadMenu();
      setSuccess(`"${item.name}" deleted successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete dish."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const filteredItems = items.filter((item) => {
    const query = search.trim().toLowerCase();

    const matchesSearch =
      item.name.toLowerCase().includes(query) ||
      item.description?.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);

    const matchesCategory =
      categoryFilter === "All" ||
      item.category === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  const publishedCount = items.filter(
    (item) => item.is_published
  ).length;

  const draftCount = items.filter(
    (item) => !item.is_published
  ).length;

  const availableCount = items.filter(
    (item) => item.is_available
  ).length;

  if (isPending || !session || !canManage) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F4EDE3]">
        <div className="flex items-center gap-3 text-[#80756D]">
          <Loader2 className="animate-spin" size={24} />
          <span>Verifying staff access...</span>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F1EA] text-[#211A17]">
      {/* HEADER */}

      <header className="border-b border-[#E5D9CB] bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-[1450px] flex-wrap items-center justify-between gap-5 px-5 py-5 md:px-10">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="font-serif text-3xl font-semibold"
            >
              Savoria<span className="text-[#D99B74]">.</span>
            </Link>

            <span className="hidden border-l border-white/20 pl-6 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#CBB9AC] sm:block">
              Menu Studio
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href={isAdmin ? "/admin" : "/editor"}
              className="inline-flex items-center gap-2 text-xs text-[#E0CFC4] transition hover:text-white"
            >
              <ArrowLeft size={16} />
              Dashboard
            </Link>

            <span className="rounded-full border border-[#B96B4B]/60 bg-[#B96B4B]/10 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-[#E8B092]">
              {isAdmin ? "Main Admin" : "Menu Editor"}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1450px] px-5 py-9 md:px-10 md:py-12">
        {/* TITLE */}

        <div className="mb-9 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[#B96B4B]">
              <ChefHat size={17} />
              Restaurant Operations
            </p>

            <h1 className="font-serif text-4xl md:text-6xl">
              Menu <em className="text-[#B96B4B]">Management.</em>
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-7 text-[#80756D]">
              Create beautiful dishes, organise categories,
              and manage the Savoria dining menu.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-4 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#A95D3E]"
          >
            <Plus size={19} />
            Add New Dish
          </button>
        </div>

        {/* STATUS MESSAGES */}

        {error && (
          <div
            role="alert"
            className="mb-7 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle size={21} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-7 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2 size={21} className="shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* SUMMARY CARDS */}

        <div className="mb-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total Dishes"
            value={items.length}
            icon={<UtensilsCrossed size={23} />}
          />

          <SummaryCard
            title="Published"
            value={publishedCount}
            icon={<Eye size={23} />}
          />

          <SummaryCard
            title="Draft Dishes"
            value={draftCount}
            icon={<EyeOff size={23} />}
          />

          <SummaryCard
            title="Available"
            value={availableCount}
            icon={<CheckCircle2 size={23} />}
          />
        </div>

        {/* EDITOR NOTICE */}

        {isEditor && (
          <div className="mb-8 flex items-start gap-4 rounded-xl border border-[#DFC6B4] bg-[#F0E1D5] p-6">
            <ShieldCheck
              size={24}
              className="shrink-0 text-[#B96B4B]"
            />

            <div>
              <h2 className="font-semibold">
                Restricted Menu Editor Access
              </h2>

              <p className="mt-2 text-sm leading-7 text-[#80756D]">
                You can create draft dishes and update dish
                information. Only the Main Admin can set prices,
                publish dishes, or remove published items.
              </p>
            </div>
          </div>
        )}

        {/* ADD / EDIT FORM */}

        {showForm && (
          <section className="mb-10 overflow-hidden rounded-2xl border border-[#E4D7C9] bg-[#FFFCF8] shadow-sm">
            <div className="flex items-center justify-between border-b border-[#E9DED3] px-6 py-5 md:px-8">
              <div>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                  Dish Editor
                </p>

                <h2 className="font-serif text-2xl md:text-3xl">
                  {editingId ? "Edit Dish" : "Create New Dish"}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeForm}
                aria-label="Close dish form"
                disabled={saving}
                className="rounded-lg p-2 text-[#80756D] hover:bg-[#F4EDE3]"
              >
                <X size={23} />
              </button>
            </div>

            <form onSubmit={saveDish} className="p-6 md:p-8">
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="dish-name"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Dish Name *
                  </label>

                  <input
                    id="dish-name"
                    value={form.name}
                    onChange={(event) =>
                      updateForm("name", event.target.value)
                    }
                    placeholder="e.g. Signature Chicken Karahi"
                    maxLength={150}
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="dish-category"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Category *
                  </label>

                  <select
                    id="dish-category"
                    value={form.category}
                    onChange={(event) =>
                      updateForm("category", event.target.value)
                    }
                    className={inputClass}
                  >
                    {!categories.includes(form.category) && (
                      <option value={form.category}>
                        {form.category}
                      </option>
                    )}

                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="dish-description"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Description
                  </label>

                  <textarea
                    id="dish-description"
                    value={form.description}
                    onChange={(event) =>
                      updateForm("description", event.target.value)
                    }
                    placeholder="Describe the ingredients, flavour and dining experience..."
                    rows={4}
                    maxLength={5000}
                    className={`${inputClass} resize-y`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="dish-image"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Dish Image URL
                  </label>

                  <div className="relative">
                    <ImageIcon
                      size={19}
                      className="absolute top-3.5 left-4 text-[#B96B4B]"
                    />

                    <input
                      id="dish-image"
                      type="url"
                      value={form.image_url}
                      onChange={(event) =>
                        updateForm("image_url", event.target.value)
                      }
                      placeholder="https://example.com/dish.jpg"
                      maxLength={2000}
                      className={`${inputClass} pl-11`}
                    />
                  </div>
                </div>

                {isAdmin && (
                  <div>
                    <label
                      htmlFor="dish-price"
                      className="mb-2 block text-sm font-semibold"
                    >
                      Price (PKR)
                    </label>

                    <input
                      id="dish-price"
                      type="number"
                      min="0"
                      max="99999999.99"
                      step="0.01"
                      value={form.price}
                      onChange={(event) =>
                        updateForm("price", event.target.value)
                      }
                      placeholder="e.g. 1499"
                      className={inputClass}
                    />
                  </div>
                )}

                <div className="flex flex-col justify-center gap-4 rounded-xl border border-[#E9DED3] bg-[#F6F0E8] p-5">
                  <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={form.is_available}
                      onChange={(event) =>
                        updateForm(
                          "is_available",
                          event.target.checked
                        )
                      }
                      className="h-4 w-4 accent-[#B96B4B]"
                    />
                    Available for ordering
                  </label>

                  {isAdmin && (
                    <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={form.is_published}
                        onChange={(event) =>
                          updateForm(
                            "is_published",
                            event.target.checked
                          )
                        }
                        className="h-4 w-4 accent-[#B96B4B]"
                      />
                      Publish on public menu
                    </label>
                  )}
                </div>
              </div>

              {form.image_url.trim() && (
                <div className="mt-6 overflow-hidden rounded-xl border border-[#E9DED3]">
                  <img
                    src={form.image_url}
                    alt="Dish image preview"
                    className="h-52 w-full object-cover sm:h-72"
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                </div>
              )}

              <div className="mt-8 flex flex-wrap justify-end gap-3 border-t border-[#E9DED3] pt-7">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-lg border border-[#D8CABC] px-6 py-3.5 text-sm font-semibold text-[#80756D] hover:bg-[#F4EDE3]"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-7 py-3.5 text-sm font-bold text-white hover:bg-[#A95D3E] disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Save size={18} />
                  )}

                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Create Dish"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* MENU LIST */}

        <section className="overflow-hidden rounded-2xl border border-[#E4D7C9] bg-[#FFFCF8]">
          <div className="flex flex-wrap items-center justify-between gap-5 border-b border-[#E9DED3] px-6 py-6 md:px-8">
            <div>
              <h2 className="font-serif text-3xl">
                Your Dishes
              </h2>

              <p className="mt-2 text-sm text-[#80756D]">
                Manage your restaurant's food collection.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadMenu()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E1D5C8] px-4 py-3 text-xs font-semibold text-[#80756D] transition hover:bg-[#F4EDE3] disabled:opacity-60"
            >
              <RefreshCw
                size={16}
                className={loading ? "animate-spin" : ""}
              />
              Refresh Menu
            </button>
          </div>

          {/* SEARCH AND FILTER */}

          <div className="grid gap-4 border-b border-[#E9DED3] px-6 py-6 md:grid-cols-[1fr_230px] md:px-8">
            <div className="relative">
              <Search
                size={19}
                className="absolute top-3.5 left-4 text-[#A99B90]"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search dishes by name or category..."
                aria-label="Search menu dishes"
                className={`${inputClass} pl-12`}
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(event) =>
                setCategoryFilter(event.target.value)
              }
              aria-label="Filter by category"
              className={inputClass}
            >
              <option value="All">All Categories</option>

              {Array.from(
                new Set(items.map((item) => item.category))
              )
                .sort()
                .map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
            </select>
          </div>

          {loading ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-4">
              <Loader2
                size={33}
                className="animate-spin text-[#B96B4B]"
              />

              <p className="text-sm text-[#80756D]">
                Loading restaurant menu...
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center px-6 py-14 text-center">
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#F0E1D5] text-[#B96B4B]">
                <UtensilsCrossed size={32} />
              </div>

              <h3 className="font-serif text-3xl">
                {items.length === 0
                  ? "Your menu starts here."
                  : "No matching dishes."}
              </h3>

              <p className="mt-4 max-w-sm text-sm leading-7 text-[#80756D]">
                {items.length === 0
                  ? "Add your first dish to begin building the Savoria restaurant menu."
                  : "Try another search or category to find the dish you're looking for."}
              </p>

              {items.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white"
                >
                  <Plus size={17} />
                  Add First Dish
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-5 p-6 md:grid-cols-2 md:p-8 xl:grid-cols-3">
              {filteredItems.map((item) => (
                <article
                  key={String(item.id)}
                  className="overflow-hidden rounded-xl border border-[#E8DED3] bg-white transition hover:shadow-lg hover:shadow-[#211A17]/5"
                >
                  <div className="relative h-48 bg-[#EDE1D5]">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-3 text-[#B96B4B]">
                        <ChefHat size={43} strokeWidth={1.2} />
                        <span className="text-xs tracking-widest">
                          SAVORIA
                        </span>
                      </div>
                    )}

                    <span
                      className={`absolute top-4 right-4 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider ${
                        item.is_published
                          ? "bg-[#E5F2E7] text-[#347449]"
                          : "bg-[#FFF0DF] text-[#9B622C]"
                      }`}
                    >
                      {item.is_published ? "Published" : "Draft"}
                    </span>
                  </div>

                  <div className="p-6">
                    <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                      {item.category}
                    </p>

                    <h3 className="font-serif text-[27px] leading-tight">
                      {item.name}
                    </h3>

                    <p className="mt-3 line-clamp-3 min-h-[63px] text-[13px] leading-6 text-[#80756D]">
                      {item.description || "No description added yet."}
                    </p>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E9DED3] pt-5">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-[#A99B90]">
                          Price
                        </p>

                        <p className="mt-1 font-semibold text-[#B96B4B]">
                          {formatPrice(item.price)}
                        </p>
                      </div>

                      <span
                        className={`text-xs font-semibold ${
                          item.is_available
                            ? "text-[#347449]"
                            : "text-[#B06043]"
                        }`}
                      >
                        {item.is_available
                          ? "Available"
                          : "Unavailable"}
                      </span>
                    </div>

                    <div className="mt-6 flex gap-3">
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#D8CABC] px-4 py-3 text-xs font-bold transition hover:border-[#B96B4B] hover:bg-[#F8F0E9]"
                      >
                        <Pencil size={15} />
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => void deleteDish(item)}
                        disabled={
                          deletingId === String(item.id) ||
                          (isEditor && item.is_published)
                        }
                        className="flex items-center justify-center gap-2 rounded-lg border border-red-200 px-4 py-3 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                        title={
                          isEditor && item.is_published
                            ? "Only admins can delete published dishes"
                            : "Delete dish"
                        }
                      >
                        {deletingId === String(item.id) ? (
                          <Loader2
                            size={16}
                            className="animate-spin"
                          />
                        ) : (
                          <Trash2 size={16} />
                        )}
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* FOOTER */}

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#E5D9CB] pt-7">
          <p className="flex items-center gap-2 text-xs text-[#80756D]">
            <ShieldCheck size={16} className="text-[#B96B4B]" />
            Menu changes are stored in NeonDB.
          </p>

          <Link
            href={isAdmin ? "/admin" : "/editor"}
            className="inline-flex items-center gap-2 text-xs font-bold text-[#B96B4B]"
          >
            Back to Dashboard
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </main>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#E7DACD] bg-[#FFFCF8] p-6">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#93867B]">
          {title}
        </span>

        <span className="text-[#B96B4B]">{icon}</span>
      </div>

      <p className="mt-6 font-serif text-4xl">{value}</p>
    </div>
  );
}