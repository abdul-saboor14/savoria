"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Armchair,
  CalendarCheck,
  CheckCircle2,
  CircleOff,
  ClipboardList,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
  AlertCircle,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type RestaurantTable = {
  id: number | string;
  table_name: string;
  seating_capacity: number;
  is_active: boolean;
  upcoming_bookings: number;
  created_at: string;
  updated_at: string;
};

type TableForm = {
  table_name: string;
  seating_capacity: number;
  is_active: boolean;
};

const EMPTY_FORM: TableForm = {
  table_name: "",
  seating_capacity: 2,
  is_active: true,
};

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}

async function parseResponse(response: Response) {
  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      result?.error || `Request failed (${response.status}).`
    );
  }

  return result;
}

export default function AdminTablesPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "all" | "active" | "inactive"
  >("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTable, setEditingTable] =
    useState<RestaurantTable | null>(null);

  const [form, setForm] = useState<TableForm>(EMPTY_FORM);

  const [lastUpdated, setLastUpdated] = useState("");

  const role = session?.user.role ?? "user";
  const isAdmin = Boolean(session) && role === "admin";

  const loadTables = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/tables", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const data = await parseResponse(response);

      if (!Array.isArray(data.tables)) {
        throw new Error("Invalid restaurant tables response.");
      }

      setTables(data.tables);

      setLastUpdated(
        new Date().toLocaleTimeString("en-PK", {
          timeZone: "Asia/Karachi",
          hour: "numeric",
          minute: "2-digit",
        })
      );
    } catch (err) {
      setError(getErrorMessage(err));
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
        role === "menu_editor" ? "/editor" : "/account"
      );
      return;
    }

    void loadTables();
  }, [
    sessionLoading,
    session,
    isAdmin,
    role,
    router,
    loadTables,
  ]);

  const stats = useMemo(() => {
    return {
      total: tables.length,
      active: tables.filter((table) => table.is_active).length,
      inactive: tables.filter((table) => !table.is_active).length,
      seats: tables.reduce(
        (sum, table) =>
          sum +
          (table.is_active
            ? Number(table.seating_capacity)
            : 0),
        0
      ),
      bookings: tables.reduce(
        (sum, table) =>
          sum + Number(table.upcoming_bookings || 0),
        0
      ),
    };
  }, [tables]);

  const filteredTables = useMemo(() => {
    const query = search.trim().toLowerCase();

    return tables.filter((table) => {
      const matchesSearch =
        table.table_name.toLowerCase().includes(query) ||
        String(table.id).includes(query);

      const matchesStatus =
        filter === "all" ||
        (filter === "active" && table.is_active) ||
        (filter === "inactive" && !table.is_active);

      return matchesSearch && matchesStatus;
    });
  }, [tables, search, filter]);

  function openAddModal() {
    setEditingTable(null);
    setForm({ ...EMPTY_FORM });
    setError("");
    setModalOpen(true);
  }

  function openEditModal(table: RestaurantTable) {
    setEditingTable(table);
    setForm({
      table_name: table.table_name,
      seating_capacity: Number(table.seating_capacity),
      is_active: table.is_active,
    });
    setError("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingTable(null);
  }

  async function saveTable(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setError("");
    setNotice("");

    const tableName = form.table_name.trim();

    if (tableName.length < 2 || tableName.length > 100) {
      setError("Table name must contain 2–100 characters.");
      return;
    }

    if (
      !Number.isSafeInteger(form.seating_capacity) ||
      form.seating_capacity < 1 ||
      form.seating_capacity > 20
    ) {
      setError("Seating capacity must be between 1 and 20.");
      return;
    }

    setSaving(true);

    try {
      const isEditing = editingTable !== null;

      const response = await fetch("/api/admin/tables", {
        method: isEditing ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...(isEditing
            ? { id: Number(editingTable.id) }
            : {}),
          table_name: tableName,
          seating_capacity: form.seating_capacity,
          is_active: form.is_active,
        }),
      });

      await parseResponse(response);

      setModalOpen(false);
      setEditingTable(null);

      setNotice(
        isEditing
          ? `${tableName} updated successfully.`
          : `${tableName} created successfully.`
      );

      await loadTables();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleTable(table: RestaurantTable) {
    if (busyId !== null) return;

    const nextActive = !table.is_active;

    const message = nextActive
      ? `Activate ${table.table_name}?`
      : `Deactivate ${table.table_name}? Existing upcoming confirmed bookings may prevent this action.`;

    if (!window.confirm(message)) return;

    setBusyId(String(table.id));
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/tables", {
        method: "PATCH",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: Number(table.id),
          is_active: nextActive,
        }),
      });

      await parseResponse(response);

      setNotice(
        `${table.table_name} ${
          nextActive ? "activated" : "deactivated"
        } successfully.`
      );

      await loadTables();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function deleteTable(table: RestaurantTable) {
    if (busyId !== null) return;

    if (Number(table.upcoming_bookings) > 0) {
      setError(
        "This table has upcoming confirmed reservations and cannot be deleted."
      );
      return;
    }

    const confirmed = window.confirm(
      `Permanently delete ${table.table_name}? Tables with reservation history cannot be deleted.`
    );

    if (!confirmed) return;

    setBusyId(String(table.id));
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/tables", {
        method: "DELETE",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: Number(table.id),
        }),
      });

      await parseResponse(response);

      setNotice(`${table.table_name} deleted successfully.`);

      await loadTables();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (sessionLoading || !session || !isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED]">
        <div className="flex items-center gap-3 text-[#80756D]">
          <Loader2
            size={26}
            className="animate-spin text-[#B96B4B]"
          />
          Verifying administrator access...
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      {/* HEADER */}
      <header className="bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link href="/" className="font-serif text-4xl font-semibold">
            Savoria<span className="text-[#D99B74]">.</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-5 text-sm">
            <Link
              href="/admin"
              className="flex items-center gap-2 text-[#E6D5C9] hover:text-white"
            >
              <ArrowLeft size={17} />
              Admin Dashboard
            </Link>

            <Link
              href="/admin/reservations"
              className="text-[#E6D5C9] hover:text-white"
            >
              Reservations
            </Link>

            <span className="rounded-lg border border-[#B96B4B] px-4 py-2 text-xs font-semibold text-[#E8B092]">
              Main Admin
            </span>
          </nav>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden bg-[#30231E] px-6 py-16 text-white">
        <div className="pointer-events-none absolute -right-20 -top-32 h-96 w-96 rounded-full border border-[#B96B4B]/20" />

        <div className="mx-auto max-w-7xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.3em] text-[#D99B74]">
            Savoria Restaurant Operations
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Table{" "}
            <em className="text-[#D99B74]">Management.</em>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            Organise your restaurant floor, manage seating
            capacities, and prepare tables for incoming
            reservations.
          </p>

          <div className="mt-7 flex items-center gap-3 text-xs text-[#D8BAA5]">
            <ShieldCheck size={19} />
            Main Administrator Access
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}
      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        {/* TITLE AND ACTION */}
        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Restaurant Floor Inventory
            </p>

            <h2 className="font-serif text-3xl md:text-5xl">
              Your Dining Tables
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              Configure the physical tables available for guests.
              {lastUpdated && ` Updated at ${lastUpdated} PKT.`}
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-3 rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C]"
          >
            <Plus size={20} />
            Add New Table
          </button>
        </div>

        {/* NOTICES */}
        {error && (
          <div
            role="alert"
            className="mb-7 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle size={21} className="shrink-0" />

            <span className="flex-1">{error}</span>

            <button
              type="button"
              onClick={() => setError("")}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-7 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2 size={21} className="shrink-0" />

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

        {/* STATISTICS */}
        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            title="Total Tables"
            value={stats.total}
            icon={<Armchair size={23} />}
          />

          <StatCard
            title="Active Tables"
            value={stats.active}
            icon={<CheckCircle2 size={23} />}
          />

          <StatCard
            title="Inactive Tables"
            value={stats.inactive}
            icon={<CircleOff size={23} />}
          />

          <StatCard
            title="Available Seats"
            value={stats.seats}
            icon={<Users size={23} />}
          />

          <StatCard
            title="Upcoming Bookings"
            value={stats.bookings}
            icon={<CalendarCheck size={23} />}
          />
        </div>

        {/* FILTER SECTION */}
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
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tables..."
                aria-label="Search restaurant tables"
                className="w-full rounded-xl border border-[#E0D4C7] bg-white py-4 pl-12 pr-4 text-sm outline-none focus:border-[#B96B4B]"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadTables()}
              disabled={loading || busyId !== null}
              className="flex items-center gap-2 rounded-lg border border-[#D8C9BA] px-5 py-3 text-sm font-semibold disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {(["all", "active", "inactive"] as const).map(
              (option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setFilter(option)}
                  aria-pressed={filter === option}
                  className={`rounded-full px-5 py-3 text-xs font-bold capitalize transition ${
                    filter === option
                      ? "bg-[#B96B4B] text-white"
                      : "border border-[#E0D4C7] bg-white text-[#80756D]"
                  }`}
                >
                  {option === "all" ? "All Tables" : option}
                </button>
              )
            )}
          </div>
        </section>

        {/* TABLE CARDS */}
        {loading ? (
          <div className="flex min-h-80 items-center justify-center gap-3">
            <Loader2
              size={28}
              className="animate-spin text-[#B96B4B]"
            />
            Loading restaurant tables...
          </div>
        ) : filteredTables.length === 0 ? (
          <section className="rounded-2xl border border-[#E7D9CA] bg-white px-6 py-20 text-center">
            <Armchair
              size={52}
              className="mx-auto text-[#B96B4B]"
            />

            <h3 className="mt-6 font-serif text-3xl">
              {tables.length === 0
                ? "No tables configured yet."
                : "No matching tables found."}
            </h3>

            <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-[#80756D]">
              {tables.length === 0
                ? "Create your first restaurant table to begin configuring seating capacity and reservation assignments."
                : "Try another search term or status filter."}
            </p>

            {tables.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-8 inline-flex items-center gap-3 rounded-xl bg-[#B96B4B] px-7 py-4 text-sm font-bold text-white"
              >
                <Plus size={20} />
                Create First Table
              </button>
            )}
          </section>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {filteredTables.map((table) => {
              const busy = busyId === String(table.id);

              return (
                <article
                  key={String(table.id)}
                  className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] shadow-sm"
                >
                  <div className="border-b border-[#E9DED3] p-7">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F2E3D7] text-[#B96B4B]">
                        <Armchair size={33} strokeWidth={1.5} />
                      </div>

                      <span
                        className={`rounded-full px-4 py-2 text-xs font-bold ${
                          table.is_active
                            ? "bg-green-100 text-green-800"
                            : "bg-stone-200 text-stone-700"
                        }`}
                      >
                        {table.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <p className="mt-7 text-[11px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                      Table #{String(table.id)}
                    </p>

                    <h3 className="mt-3 font-serif text-3xl">
                      {table.table_name}
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-4 p-7">
                    <div className="rounded-xl bg-[#F8F3EC] p-5">
                      <Users
                        size={21}
                        className="text-[#B96B4B]"
                      />

                      <p className="mt-4 font-serif text-3xl">
                        {table.seating_capacity}
                      </p>

                      <p className="mt-2 text-xs text-[#80756D]">
                        Seating Capacity
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#F8F3EC] p-5">
                      <CalendarCheck
                        size={21}
                        className="text-[#B96B4B]"
                      />

                      <p className="mt-4 font-serif text-3xl">
                        {table.upcoming_bookings}
                      </p>

                      <p className="mt-2 text-xs text-[#80756D]">
                        Upcoming Bookings
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-[#E9DED3] p-6">
                    <button
                      type="button"
                      onClick={() => openEditModal(table)}
                      disabled={busyId !== null}
                      className="flex w-full items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#A65B3C] disabled:opacity-50"
                    >
                      <Edit3 size={17} />
                      Edit Table
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleTable(table)}
                      disabled={busyId !== null}
                      className="flex w-full items-center justify-center gap-3 rounded-lg border border-[#D8C9BA] px-5 py-3.5 text-sm font-semibold disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : table.is_active ? (
                        <CircleOff size={18} />
                      ) : (
                        <CheckCircle2 size={18} />
                      )}

                      {table.is_active
                        ? "Deactivate Table"
                        : "Activate Table"}
                    </button>

                    <button
                      type="button"
                      onClick={() => void deleteTable(table)}
                      disabled={
                        busyId !== null ||
                        Number(table.upcoming_bookings) > 0
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-5 py-3 text-xs font-bold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 size={16} />
                      Delete Table
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* INFORMATION */}
        <div className="mt-12 rounded-2xl border border-[#E7D9CA] bg-[#F4EDE3] p-7">
          <div className="flex items-start gap-4">
            <ShieldCheck
              size={25}
              className="shrink-0 text-[#B96B4B]"
            />

            <div>
              <h3 className="font-serif text-2xl">
                Reservation Protection
              </h3>

              <p className="mt-3 text-sm leading-8 text-[#80756D]">
                Savoria prevents conflicting confirmed bookings
                for the same table. Changes that would invalidate
                upcoming confirmed reservations are rejected.
                Tables with reservation history cannot be
                permanently deleted.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/admin"
            className="flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowLeft size={18} />
            Back to Dashboard
          </Link>

          <Link
            href="/admin/reservations"
            className="flex items-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white"
          >
            Manage Reservations
            <ArrowRight size={18} />
          </Link>
        </div>
      </div>

      {/* ADD / EDIT MODAL */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#120D0B]/75 p-4"
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="table-modal-title"
            className="my-auto w-full max-w-lg overflow-hidden rounded-2xl bg-[#FFFCF8] shadow-2xl"
          >
            <div className="flex items-center justify-between bg-[#211A17] px-7 py-6 text-white">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#D99B74]">
                  Restaurant Floor
                </p>

                <h2
                  id="table-modal-title"
                  className="font-serif text-3xl"
                >
                  {editingTable ? "Edit Table" : "Add New Table"}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close table form"
                className="rounded-lg p-2 text-white hover:bg-white/10 disabled:opacity-50"
              >
                <X size={23} />
              </button>
            </div>

            <form onSubmit={(event) => void saveTable(event)}>
              <div className="space-y-6 p-7">
                <div>
                  <label
                    htmlFor="table-name"
                    className="mb-3 block text-sm font-bold"
                  >
                    Table Name
                  </label>

                  <input
                    id="table-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={form.table_name}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        table_name: event.target.value,
                      }))
                    }
                    placeholder="e.g. Table 01"
                    disabled={saving}
                    className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="table-capacity"
                    className="mb-3 block text-sm font-bold"
                  >
                    Seating Capacity
                  </label>

                  <select
                    id="table-capacity"
                    value={form.seating_capacity}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        seating_capacity: Number(event.target.value),
                      }))
                    }
                    disabled={saving}
                    className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  >
                    {Array.from({ length: 20 }, (_, index) => {
                      const count = index + 1;

                      return (
                        <option key={count} value={count}>
                          {count} {count === 1 ? "Seat" : "Seats"}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#E7D9CA] bg-[#F8F3EC] p-5">
                  <div>
                    <p className="text-sm font-bold">
                      Active Table
                    </p>

                    <p className="mt-2 text-xs leading-6 text-[#80756D]">
                      Active tables can receive confirmed reservations.
                    </p>
                  </div>

                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        is_active: event.target.checked,
                      }))
                    }
                    disabled={saving}
                    className="h-5 w-5 accent-[#B96B4B]"
                  />
                </label>

                {editingTable &&
                  Number(editingTable.upcoming_bookings) > 0 && (
                    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-5 text-xs leading-6 text-amber-900">
                      <AlertCircle
                        size={19}
                        className="shrink-0"
                      />

                      This table has upcoming confirmed bookings.
                      You cannot deactivate it or reduce its
                      capacity below the number of guests
                      already assigned.
                    </div>
                  )}
              </div>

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
                  className="flex items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white hover:bg-[#A65B3C] disabled:opacity-50"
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
                      <CheckCircle2 size={18} />
                      {editingTable
                        ? "Save Changes"
                        : "Create Table"}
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

      <p className="mt-6 font-serif text-4xl">{value}</p>
    </div>
  );
}