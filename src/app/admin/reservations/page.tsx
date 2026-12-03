"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Armchair,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  UserRound,
  X,
  XCircle,
  ClipboardList,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type ReservationStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled";

type Reservation = {
  id: number | string;
  customer_id: string;
  customer_name: string | null;
  customer_email: string | null;
  reservation_date: string;
  reservation_time: string;
  guest_count: number;
  status: ReservationStatus;
  special_requests: string | null;
  table_id: number | string | null;
  table_name: string | null;
  table_capacity: number | null;
  created_at: string;
  updated_at: string;
};

type RestaurantTable = {
  id: number | string;
  table_name: string;
  seating_capacity: number;
  is_active: boolean;
};

type StatusFilter = "all" | ReservationStatus;

const FILTERS: StatusFilter[] = [
  "all",
  "pending",
  "confirmed",
  "completed",
  "cancelled",
];

const COLORS = {
  dark: "#211A17",
  copper: "#B96B4B",
  paper: "#F8F4ED",
};

function dateOnly(value: string) {
  return value.slice(0, 10);
}

function formatDate(value: string) {
  const date = new Date(`${dateOnly(value)}T12:00:00Z`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-PK", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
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

function formatCreatedDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function reservationStartMs(reservation: Reservation) {
  const date = dateOnly(reservation.reservation_date);
  const time = reservation.reservation_time.slice(0, 5);

  const timestamp = new Date(
    `${date}T${time}:00+05:00`
  ).getTime();

  return timestamp;
}

function isUpcoming(reservation: Reservation) {
  const start = reservationStartMs(reservation);

  return Number.isFinite(start) && start > Date.now();
}

function timeRangesOverlap(
  first: Reservation,
  second: Reservation
) {
  const firstStart = reservationStartMs(first);
  const secondStart = reservationStartMs(second);

  if (
    !Number.isFinite(firstStart) ||
    !Number.isFinite(secondStart)
  ) {
    return false;
  }

  const duration = 90 * 60 * 1000;

  return (
    firstStart < secondStart + duration &&
    secondStart < firstStart + duration
  );
}

function statusClass(status: ReservationStatus) {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-800";
    case "confirmed":
      return "bg-blue-100 text-blue-800";
    case "completed":
      return "bg-green-100 text-green-800";
    case "cancelled":
      return "bg-red-100 text-red-700";
  }
}

function getError(error: unknown) {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}

async function parseResponse(response: Response) {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.error || `Request failed (${response.status}).`
    );
  }

  return data;
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#93867B]">
          {label}
        </p>

        <span className="text-[#B96B4B]">{icon}</span>
      </div>

      <p className="mt-5 font-serif text-4xl">{value}</p>
    </div>
  );
}

export default function AdminReservationsPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const [reservations, setReservations] = useState<
    Reservation[]
  >([]);

  const [tables, setTables] = useState<RestaurantTable[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("all");
  const [dateFilter, setDateFilter] = useState("");

  const [selectedReservation, setSelectedReservation] =
    useState<Reservation | null>(null);

  const [selectedTableId, setSelectedTableId] =
    useState<string>("");

  const [lastUpdated, setLastUpdated] = useState("");

  const role = session?.user.role ?? "user";
  const isAdmin = Boolean(session) && role === "admin";

  const loadReservations = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/admin/reservations",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const data = await parseResponse(response);

      if (
        !Array.isArray(data.reservations) ||
        !Array.isArray(data.tables)
      ) {
        throw new Error(
          "Invalid reservations or tables response."
        );
      }

      setReservations(data.reservations);
      setTables(data.tables);

      setLastUpdated(
        new Date().toLocaleTimeString("en-PK", {
          timeZone: "Asia/Karachi",
          timeStyle: "short",
        })
      );
    } catch (err) {
      setError(getError(err));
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

    void loadReservations();
  }, [
    sessionLoading,
    session,
    isAdmin,
    role,
    router,
    loadReservations,
  ]);

  const statistics = useMemo(
    () => ({
      total: reservations.length,
      pending: reservations.filter(
        (r) => r.status === "pending"
      ).length,
      confirmed: reservations.filter(
        (r) => r.status === "confirmed"
      ).length,
      completed: reservations.filter(
        (r) => r.status === "completed"
      ).length,
      cancelled: reservations.filter(
        (r) => r.status === "cancelled"
      ).length,
    }),
    [reservations]
  );

  const filteredReservations = useMemo(() => {
    const query = search.trim().toLowerCase();

    return reservations.filter((reservation) => {
      const matchesStatus =
        statusFilter === "all" ||
        reservation.status === statusFilter;

      const matchesDate =
        !dateFilter ||
        dateOnly(reservation.reservation_date) ===
          dateFilter;

      const searchable = [
        String(reservation.id),
        reservation.customer_name ?? "",
        reservation.customer_email ?? "",
        reservation.table_name ?? "",
        reservation.special_requests ?? "",
      ]
        .join(" ")
        .toLowerCase();

      return (
        matchesStatus &&
        matchesDate &&
        (!query || searchable.includes(query))
      );
    });
  }, [reservations, statusFilter, dateFilter, search]);

  const tableOptions = useMemo(() => {
    if (!selectedReservation) return [];

    return tables.map((table) => {
      const capacityFits =
        Number(table.seating_capacity) >=
        Number(selectedReservation.guest_count);

      const conflictingReservation =
        reservations.find(
          (other) =>
            other.status === "confirmed" &&
            String(other.id) !==
              String(selectedReservation.id) &&
            String(other.table_id) === String(table.id) &&
            timeRangesOverlap(
              selectedReservation,
              other
            )
        );

      let unavailableReason = "";

      if (!table.is_active) {
        unavailableReason = "Inactive";
      } else if (!capacityFits) {
        unavailableReason = "Insufficient seats";
      } else if (conflictingReservation) {
        unavailableReason = `Reserved — Booking #${conflictingReservation.id}`;
      }

      return {
        ...table,
        available: unavailableReason === "",
        unavailableReason,
      };
    });
  }, [tables, reservations, selectedReservation]);

  const availableTables = tableOptions.filter(
    (table) => table.available
  );

  function openConfirmation(reservation: Reservation) {
    setError("");
    setNotice("");
    setSelectedTableId("");
    setSelectedReservation(reservation);
  }

  function closeConfirmation() {
    if (saving) return;

    setSelectedReservation(null);
    setSelectedTableId("");
  }

  async function updateReservation(
    reservation: Reservation,
    nextStatus: ReservationStatus,
    tableId?: number
  ) {
    if (saving) return;

    if (
      nextStatus === "confirmed" &&
      (!tableId || !Number.isSafeInteger(tableId))
    ) {
      setError("Select a valid table before confirming.");
      return;
    }

    if (nextStatus !== "confirmed") {
      const confirmed = window.confirm(
        `Change reservation #${reservation.id} to ${nextStatus}?`
      );

      if (!confirmed) return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        "/api/admin/reservations",
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            id: Number(reservation.id),
            status: nextStatus,
            ...(nextStatus === "confirmed"
              ? { table_id: tableId }
              : {}),
          }),
        }
      );

      const data = await parseResponse(response);

      if (!data.reservation) {
        throw new Error(
          "The server did not return the updated reservation."
        );
      }

      setReservations((current) =>
        current.map((item) =>
          String(item.id) === String(reservation.id)
            ? {
                ...item,
                ...data.reservation,
              }
            : item
        )
      );

      setSelectedReservation(null);
      setSelectedTableId("");

      setNotice(
        `Reservation #${reservation.id} updated to ${nextStatus}.`
      );
    } catch (err) {
      setError(getError(err));
    } finally {
      setSaving(false);
    }
  }

  const selectedTable = tableOptions.find(
    (table) => String(table.id) === selectedTableId
  );

  if (sessionLoading || !session || !isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED]">
        <Loader2
          className="mr-3 animate-spin text-[#B96B4B]"
          size={25}
        />
        Verifying administrator access...
      </main>
    );
  }

  return (
    <main
      className="min-h-screen text-[#211A17]"
      style={{ background: COLORS.paper }}
    >
      {/* HEADER */}
      <header className="bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link href="/" className="font-serif text-4xl">
            Savoria<span className="text-[#D99B74]">.</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-5 text-sm">
            <Link
              href="/admin"
              className="flex items-center gap-2 text-[#E6D5C9]"
            >
              <ArrowLeft size={17} />
              Dashboard
            </Link>

            <Link
              href="/admin/tables"
              className="flex items-center gap-2 text-[#E6D5C9]"
            >
              <Armchair size={17} />
              Manage Tables
            </Link>

            <Link
              href="/admin/orders"
              className="text-[#E6D5C9]"
            >
              Orders
            </Link>

            <span className="rounded-lg border border-[#B96B4B] px-4 py-2 text-xs font-bold text-[#E8B092]">
              Main Admin
            </span>
          </nav>
        </div>
      </header>

      {/* HERO */}
      <section className="bg-[#30231E] px-6 py-16 text-white">
        <div className="mx-auto max-w-7xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.3em] text-[#D99B74]">
            SAVORIA RESTAURANT OPERATIONS
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Reservation{" "}
            <em className="text-[#D99B74]">
              Management.
            </em>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            Review guest requests, assign dining tables,
            and manage confirmed reservations from one
            central dashboard.
          </p>

          <div className="mt-8 flex items-center gap-3 text-xs text-[#D8BAA5]">
            <ShieldCheck size={19} />
            Protected by administrator permissions
          </div>
        </div>
      </section>

      {/* CONTENT */}
      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Booking Overview
            </p>

            <h2 className="font-serif text-4xl">
              Guest Reservations
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              {tables.filter((table) => table.is_active)
                .length}{" "}
              active restaurant tables
              {lastUpdated &&
                ` · Refreshed ${lastUpdated} PKT`}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/admin/tables"
              className="inline-flex items-center gap-2 rounded-lg border border-[#D8C9BA] bg-white px-5 py-3.5 text-sm font-bold"
            >
              <Armchair size={18} />
              Manage Tables
            </Link>

            <button
              type="button"
              onClick={() => void loadReservations()}
              disabled={loading || saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3.5 text-sm font-bold text-white disabled:opacity-50"
            >
              <RefreshCw
                size={18}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>
        </div>

        {/* FEEDBACK */}
        {error && (
          <div
            role="alert"
            className="mb-7 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle size={21} className="shrink-0" />
            <span className="flex-1">{error}</span>

            <button
              onClick={() => setError("")}
              type="button"
              className="font-bold underline"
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
              onClick={() => setNotice("")}
              type="button"
              className="font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {tables.length === 0 && !loading && (
          <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <div className="flex items-start gap-3">
              <AlertCircle
                size={22}
                className="shrink-0 text-amber-700"
              />

              <div>
                <h3 className="font-semibold text-amber-900">
                  No restaurant tables configured
                </h3>

                <p className="mt-2 text-sm leading-7 text-amber-800">
                  Create physical dining tables before
                  confirming customer bookings.
                </p>

                <Link
                  href="/admin/tables"
                  className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-amber-900 underline"
                >
                  Configure Tables
                  <ArrowRight size={17} />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* STATISTICS */}
        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Total Bookings"
            value={statistics.total}
            icon={<CalendarDays size={23} />}
          />

          <StatCard
            label="Pending"
            value={statistics.pending}
            icon={<Clock3 size={23} />}
          />

          <StatCard
            label="Confirmed"
            value={statistics.confirmed}
            icon={<CalendarCheck size={23} />}
          />

          <StatCard
            label="Completed"
            value={statistics.completed}
            icon={<CheckCircle2 size={23} />}
          />

          <StatCard
            label="Cancelled"
            value={statistics.cancelled}
            icon={<XCircle size={23} />}
          />
        </div>

        {/* FILTERS */}
        <div className="mb-9 rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-6">
          <div className="grid gap-4 md:grid-cols-[1fr_230px]">
            <div className="relative">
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
                placeholder="Search booking, customer, or table..."
                className="w-full rounded-xl border border-[#E0D4C7] bg-white py-4 pl-12 pr-4 text-sm outline-none focus:border-[#B96B4B]"
              />
            </div>

            <input
              type="date"
              value={dateFilter}
              onChange={(event) =>
                setDateFilter(event.target.value)
              }
              aria-label="Filter by reservation date"
              className="rounded-xl border border-[#E0D4C7] bg-white px-4 py-4 text-sm"
            />
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                aria-pressed={statusFilter === filter}
                className={`rounded-full px-5 py-3 text-xs font-bold capitalize ${
                  statusFilter === filter
                    ? "bg-[#B96B4B] text-white"
                    : "border border-[#E0D4C7] bg-white text-[#80756D]"
                }`}
              >
                {filter === "all"
                  ? "All Reservations"
                  : filter}
              </button>
            ))}
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <p className="text-xs text-[#80756D]">
              {filteredReservations.length} matching bookings
            </p>

            <button
              type="button"
              onClick={() => {
                setSearch("");
                setDateFilter("");
                setStatusFilter("all");
              }}
              className="text-xs font-semibold text-[#B96B4B] underline"
            >
              Clear Filters
            </button>
          </div>
        </div>

        {/* BOOKING CARDS */}
        {loading ? (
          <div className="flex min-h-80 items-center justify-center gap-3">
            <Loader2
              size={28}
              className="animate-spin text-[#B96B4B]"
            />
            Loading reservations...
          </div>
        ) : filteredReservations.length === 0 ? (
          <div className="rounded-2xl border border-[#E7D9CA] bg-white px-6 py-20 text-center">
            <ClipboardList
              size={48}
              className="mx-auto text-[#B96B4B]"
            />

            <h3 className="mt-6 font-serif text-3xl">
              No matching reservations
            </h3>

            <p className="mt-4 text-sm text-[#80756D]">
              New customer booking requests will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-7">
            {filteredReservations.map((reservation) => {
              const upcoming = isUpcoming(reservation);

              return (
                <article
                  key={String(reservation.id)}
                  className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]"
                >
                  {/* CARD HEADER */}
                  <div className="flex flex-wrap items-start justify-between gap-5 border-b border-[#E9DED3] p-6 md:p-8">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                        Savoria Reservation
                      </p>

                      <h3 className="mt-3 font-serif text-3xl">
                        Booking #{reservation.id}
                      </h3>

                      <p className="mt-3 text-xs text-[#80756D]">
                        Requested{" "}
                        {formatCreatedDate(
                          reservation.created_at
                        )}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-4 py-2 text-xs font-bold capitalize ${statusClass(
                        reservation.status
                      )}`}
                    >
                      {reservation.status}
                    </span>
                  </div>

                  {/* CUSTOMER */}
                  <div className="grid gap-5 border-b border-[#E9DED3] bg-[#F9F4ED] p-6 sm:grid-cols-2 md:p-8">
                    <div className="flex items-center gap-3">
                      <UserRound
                        size={20}
                        className="text-[#B96B4B]"
                      />
                      <div>
                        <p className="text-xs text-[#80756D]">
                          Customer
                        </p>
                        <p className="mt-1 font-semibold">
                          {reservation.customer_name ||
                            "Unknown Customer"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Mail
                        size={20}
                        className="shrink-0 text-[#B96B4B]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs text-[#80756D]">
                          Email
                        </p>
                        <p className="mt-1 break-all text-sm font-semibold">
                          {reservation.customer_email ||
                            "Unavailable"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* RESERVATION DETAILS */}
                  <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4 md:p-8">
                    <DetailCard
                      title="Dining Date"
                      value={formatDate(
                        reservation.reservation_date
                      )}
                      icon={<CalendarDays size={22} />}
                    />

                    <DetailCard
                      title="Dining Time"
                      value={`${formatTime(
                        reservation.reservation_time
                      )} PKT`}
                      icon={<Clock3 size={22} />}
                    />

                    <DetailCard
                      title="Guests"
                      value={`${reservation.guest_count} ${
                        reservation.guest_count === 1
                          ? "Guest"
                          : "Guests"
                      }`}
                      icon={<Users size={22} />}
                    />

                    <DetailCard
                      title="Assigned Table"
                      value={
                        reservation.table_name ||
                        "Not Assigned"
                      }
                      icon={<Armchair size={22} />}
                    />
                  </div>

                  {reservation.special_requests && (
                    <div className="mx-6 mb-7 rounded-xl bg-[#F4EDE3] p-5 md:mx-8">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                        Special Requests
                      </p>

                      <p className="whitespace-pre-wrap text-sm leading-7 text-[#655A53]">
                        {reservation.special_requests}
                      </p>
                    </div>
                  )}

                  {/* ACTIONS */}
                  <div className="border-t border-[#E9DED3] bg-[#F4EDE3] p-6 md:p-8">
                    <div className="mb-5 flex items-center gap-3">
                      <ShieldCheck
                        size={22}
                        className="text-[#B96B4B]"
                      />

                      <h4 className="font-serif text-2xl">
                        Manage Reservation
                      </h4>
                    </div>

                    {reservation.status === "pending" ? (
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            openConfirmation(reservation)
                          }
                          disabled={!upcoming || saving}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white disabled:opacity-50"
                        >
                          <Armchair size={18} />
                          Assign Table & Confirm
                        </button>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void updateReservation(
                              reservation,
                              "cancelled"
                            )
                          }
                          className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-6 py-3.5 text-sm font-bold text-red-600 disabled:opacity-50"
                        >
                          <XCircle size={18} />
                          Cancel Request
                        </button>
                      </div>
                    ) : reservation.status === "confirmed" ? (
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={upcoming || saving}
                          onClick={() =>
                            void updateReservation(
                              reservation,
                              "completed"
                            )
                          }
                          className="inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white disabled:opacity-50"
                        >
                          <CheckCircle2 size={18} />
                          Mark Completed
                        </button>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void updateReservation(
                              reservation,
                              "cancelled"
                            )
                          }
                          className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-6 py-3.5 text-sm font-bold text-red-600 disabled:opacity-50"
                        >
                          <XCircle size={18} />
                          Cancel Booking
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-[#80756D]">
                        This booking is {reservation.status}.
                        No further changes are available.
                      </p>
                    )}

                    {reservation.status === "pending" &&
                      !upcoming && (
                        <p className="mt-4 text-xs text-amber-800">
                          This reservation time has passed.
                          It can no longer be confirmed.
                        </p>
                      )}

                    {reservation.status === "confirmed" &&
                      reservation.table_name && (
                        <p className="mt-4 text-xs text-[#80756D]">
                          Assigned to{" "}
                          <strong>
                            {reservation.table_name}
                          </strong>
                          . The database prevents overlapping
                          confirmed bookings for the same table.
                        </p>
                      )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowLeft size={18} />
            Back to Dashboard
          </Link>

          <Link
            href="/admin/tables"
            className="inline-flex items-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white"
          >
            Manage Restaurant Tables
            <ArrowRight size={18} />
          </Link>
        </div>
      </div>

      {/* TABLE SELECTION MODAL */}
      {selectedReservation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#120D0B]/80 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="assignment-title"
            className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-[#FFFCF8] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 bg-[#211A17] px-7 py-6 text-white">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#D99B74]">
                  Confirm Guest Reservation
                </p>

                <h2
                  id="assignment-title"
                  className="font-serif text-3xl"
                >
                  Assign a Dining Table
                </h2>
              </div>

              <button
                type="button"
                onClick={closeConfirmation}
                disabled={saving}
                aria-label="Close table selection"
                className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-50"
              >
                <X size={23} />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-6 overflow-y-auto p-7">
              <div className="rounded-xl bg-[#F4EDE3] p-6">
                <p className="text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                  Booking #{selectedReservation.id}
                </p>

                <h3 className="mt-3 font-serif text-2xl">
                  {selectedReservation.customer_name ||
                    "Savoria Guest"}
                </h3>

                <div className="mt-5 grid gap-3 text-sm text-[#655A53] sm:grid-cols-2">
                  <span className="flex items-center gap-2">
                    <CalendarDays size={17} />
                    {formatDate(
                      selectedReservation.reservation_date
                    )}
                  </span>

                  <span className="flex items-center gap-2">
                    <Clock3 size={17} />
                    {formatTime(
                      selectedReservation.reservation_time
                    )}
                  </span>

                  <span className="flex items-center gap-2">
                    <Users size={17} />
                    {selectedReservation.guest_count} guests
                  </span>

                  <span className="flex items-center gap-2">
                    <Armchair size={17} />
                    90-minute reservation
                  </span>
                </div>
              </div>

              <div>
                <h3 className="font-serif text-2xl">
                  Select an Available Table
                </h3>

                <p className="mt-3 text-sm leading-7 text-[#80756D]">
                  Only active tables with enough seats and
                  no known overlapping confirmed reservations
                  can be selected.
                </p>
              </div>

              {tables.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
                  <p className="text-sm font-semibold text-amber-900">
                    No restaurant tables exist yet.
                  </p>

                  <Link
                    href="/admin/tables"
                    className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#B96B4B] underline"
                  >
                    Create Restaurant Tables
                    <ArrowRight size={16} />
                  </Link>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {tableOptions.map((table) => {
                    const selected =
                      selectedTableId === String(table.id);

                    return (
                      <button
                        key={String(table.id)}
                        type="button"
                        disabled={!table.available || saving}
                        onClick={() =>
                          setSelectedTableId(String(table.id))
                        }
                        aria-pressed={selected}
                        className={`rounded-xl border p-5 text-left transition ${
                          selected
                            ? "border-[#B96B4B] bg-[#F5E6D9] ring-1 ring-[#B96B4B]"
                            : "border-[#E0D4C7] bg-white"
                        } ${
                          !table.available
                            ? "cursor-not-allowed opacity-50"
                            : "hover:border-[#B96B4B]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <Armchair
                            size={25}
                            className="text-[#B96B4B]"
                          />

                          {selected && (
                            <CheckCircle2
                              size={20}
                              className="text-[#B96B4B]"
                            />
                          )}
                        </div>

                        <h4 className="mt-4 font-serif text-xl">
                          {table.table_name}
                        </h4>

                        <p className="mt-2 text-xs text-[#80756D]">
                          {table.seating_capacity} seats
                        </p>

                        <p
                          className={`mt-3 text-xs font-bold ${
                            table.available
                              ? "text-green-700"
                              : "text-red-700"
                          }`}
                        >
                          {table.available
                            ? "Available"
                            : table.unavailableReason}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {availableTables.length === 0 &&
                tables.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-7 text-amber-900">
                    No suitable tables are currently available
                    for this booking. Review your existing
                    reservations or configure additional tables.
                  </div>
                )}

              <p className="text-xs leading-6 text-[#80756D]">
                Available tables are estimated from the latest
                loaded bookings. The server and database will
                verify the assignment again when you confirm.
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-[#E7D9CA] p-6">
              <button
                type="button"
                onClick={closeConfirmation}
                disabled={saving}
                className="rounded-lg border border-[#D8C9BA] px-6 py-3.5 text-sm font-semibold disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  saving ||
                  !selectedTable ||
                  !selectedTable.available
                }
                onClick={() =>
                  void updateReservation(
                    selectedReservation,
                    "confirmed",
                    Number(selectedTableId)
                  )
                }
                className="inline-flex items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2
                      size={19}
                      className="animate-spin"
                    />
                    Confirming...
                  </>
                ) : (
                  <>
                    <CalendarCheck size={19} />
                    Confirm Reservation
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* FOOTER */}
      <footer
        className="px-6 py-10 text-center text-[#E9DED2]"
        style={{ background: COLORS.dark }}
      >
        <Link href="/" className="font-serif text-4xl">
          Savoria<span style={{ color: COLORS.copper }}>.</span>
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

function DetailCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#E7D9CA] bg-white p-5">
      <span className="text-[#B96B4B]">{icon}</span>

      <p className="mt-4 text-xs text-[#80756D]">
        {title}
      </p>

      <p className="mt-2 text-sm font-semibold">
        {value}
      </p>
    </div>
  );
}