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
  CalendarDays,
  CheckCircle2,
  Clock3,
  Coffee,
  Edit3,
  Loader2,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type ReservationWindow = {
  id: number | string;
  weekday: number;
  window_name: string;
  opens_at: string;
  closes_at: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type WindowForm = {
  weekday: number;
  window_name: string;
  opens_at: string;
  closes_at: string;
  is_active: boolean;
};

const DAYS = [
  { id: 0, name: "Sunday", short: "Sun" },
  { id: 1, name: "Monday", short: "Mon" },
  { id: 2, name: "Tuesday", short: "Tue" },
  { id: 3, name: "Wednesday", short: "Wed" },
  { id: 4, name: "Thursday", short: "Thu" },
  { id: 5, name: "Friday", short: "Fri" },
  { id: 6, name: "Saturday", short: "Sat" },
];

const EMPTY_FORM: WindowForm = {
  weekday: 1,
  window_name: "Lunch",
  opens_at: "12:00",
  closes_at: "15:00",
  is_active: true,
};

function formatTime(value: string) {
  const match = /^(\d{2}):(\d{2})/.exec(value);

  if (!match) return value;

  const hour = Number(match[1]);

  return `${hour % 12 || 12}:${match[2]} ${
    hour >= 12 ? "PM" : "AM"
  }`;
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
        `Request failed (${response.status}).`
    );
  }

  return data;
}

function getSessionIcon(name: string) {
  const lower = name.toLowerCase();

  if (
    lower.includes("breakfast") ||
    lower.includes("morning")
  ) {
    return <Coffee size={19} />;
  }

  if (
    lower.includes("dinner") ||
    lower.includes("evening")
  ) {
    return <Moon size={19} />;
  }

  return <Sun size={19} />;
}

export default function ReservationHoursPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const role = session?.user.role ?? "user";
  const isAdmin = Boolean(session) && role === "admin";

  const [windows, setWindows] = useState<
    ReservationWindow[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(
    null
  );

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [modalOpen, setModalOpen] = useState(false);

  const [editingWindow, setEditingWindow] =
    useState<ReservationWindow | null>(null);

  const [form, setForm] = useState<WindowForm>({
    ...EMPTY_FORM,
  });

  const [lastUpdated, setLastUpdated] = useState("");

  const loadWindows = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch(
        "/api/admin/reservation-hours",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const data = await parseResponse(response);

      if (!Array.isArray(data.windows)) {
        throw new Error(
          "Invalid reservation schedule response."
        );
      }

      setWindows(data.windows);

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
        role === "menu_editor"
          ? "/editor"
          : "/account/dashboard"
      );

      return;
    }

    void loadWindows();
  }, [
    sessionLoading,
    session,
    isAdmin,
    role,
    router,
    loadWindows,
  ]);

  const statistics = useMemo(() => {
    const active = windows.filter(
      (window) => window.is_active
    );

    return {
      total: windows.length,
      active: active.length,
      inactive: windows.length - active.length,
      configuredDays: new Set(
        active.map((window) => Number(window.weekday))
      ).size,
    };
  }, [windows]);

  const weeklySchedule = useMemo(() => {
    return DAYS.map((day) => ({
      ...day,

      windows: windows
        .filter(
          (window) =>
            Number(window.weekday) === day.id
        )
        .sort((a, b) =>
          a.opens_at.localeCompare(b.opens_at)
        ),
    }));
  }, [windows]);

  function openAddModal(weekday = 1) {
    setError("");
    setNotice("");
    setEditingWindow(null);

    setForm({
      ...EMPTY_FORM,
      weekday,
    });

    setModalOpen(true);
  }

  function openEditModal(window: ReservationWindow) {
    setError("");
    setNotice("");
    setEditingWindow(window);

    setForm({
      weekday: Number(window.weekday),
      window_name: window.window_name,
      opens_at: window.opens_at.slice(0, 5),
      closes_at: window.closes_at.slice(0, 5),
      is_active: window.is_active,
    });

    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingWindow(null);
  }

  async function saveWindow(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    setError("");
    setNotice("");

    const name = form.window_name.trim();

    if (name.length < 2 || name.length > 100) {
      setError(
        "Window name must contain 2–100 characters."
      );
      return;
    }

    if (form.closes_at <= form.opens_at) {
      setError(
        "Closing time must be later than opening time."
      );
      return;
    }

    const openingMinutes =
      Number(form.opens_at.slice(0, 2)) * 60 +
      Number(form.opens_at.slice(3, 5));

    const closingMinutes =
      Number(form.closes_at.slice(0, 2)) * 60 +
      Number(form.closes_at.slice(3, 5));

    if (closingMinutes - openingMinutes < 90) {
      setError(
        "Reservation windows must be at least 90 minutes long."
      );
      return;
    }

    setSaving(true);

    try {
      const editing = editingWindow !== null;

      const response = await fetch(
        "/api/admin/reservation-hours",
        {
          method: editing ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            ...(editing
              ? { id: Number(editingWindow.id) }
              : {}),

            weekday: form.weekday,
            window_name: name,
            opens_at: form.opens_at,
            closes_at: form.closes_at,
            is_active: form.is_active,
          }),
        }
      );

      await parseResponse(response);

      setModalOpen(false);
      setEditingWindow(null);

      setNotice(
        editing
          ? `${name} reservation window updated successfully.`
          : `${name} reservation window created successfully.`
      );

      await loadWindows();
    } catch (err) {
      setError(getError(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleWindow(
    window: ReservationWindow
  ) {
    if (busyId || saving) return;

    const nextActive = !window.is_active;

    const confirmed = globalThis.window.confirm(
      `${
        nextActive ? "Activate" : "Deactivate"
      } "${window.window_name}" on ${
        DAYS.find(
          (day) => day.id === Number(window.weekday)
        )?.name
      }?`
    );

    if (!confirmed) return;

    setBusyId(String(window.id));
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        "/api/admin/reservation-hours",
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            id: Number(window.id),
            is_active: nextActive,
          }),
        }
      );

      await parseResponse(response);

      setNotice(
        `"${window.window_name}" ${
          nextActive ? "activated" : "deactivated"
        } successfully.`
      );

      await loadWindows();
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function deleteWindow(
    window: ReservationWindow
  ) {
    if (busyId || saving) return;

    const confirmed = globalThis.window.confirm(
      `Permanently delete "${window.window_name}"?\n\nThe system will reject deletion if it would leave upcoming reservations outside the schedule.`
    );

    if (!confirmed) return;

    setBusyId(String(window.id));
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        "/api/admin/reservation-hours",
        {
          method: "DELETE",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            id: Number(window.id),
          }),
        }
      );

      await parseResponse(response);

      setNotice(
        `"${window.window_name}" deleted successfully.`
      );

      await loadWindows();
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusyId(null);
    }
  }

  if (sessionLoading || !session || !isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED] text-[#211A17]">
        <Loader2
          size={26}
          className="mr-3 animate-spin text-[#B96B4B]"
        />

        Verifying administrator access...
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
              href="/admin"
              className="flex items-center gap-2 text-[#E6D5C9]"
            >
              <ArrowLeft size={17} />
              Dashboard
            </Link>

            <Link
              href="/admin/settings"
              className="text-[#E6D5C9]"
            >
              Settings
            </Link>

            <Link
              href="/admin/reservations"
              className="text-[#E6D5C9]"
            >
              Reservations
            </Link>

            <span className="rounded-lg border border-[#B96B4B] px-4 py-2 text-xs font-bold text-[#E8B092]">
              Main Admin
            </span>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="relative overflow-hidden bg-[#30231E] px-6 py-16 text-white">
        <div className="pointer-events-none absolute -right-20 -top-32 h-96 w-96 rounded-full border border-[#B96B4B]/20" />

        <div className="relative mx-auto max-w-7xl">
          <p className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            <CalendarDays size={19} />
            Savoria Restaurant Operations
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Reservation{" "}
            <em className="text-[#D99B74]">
              Schedule.
            </em>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            Define when Savoria accepts dining reservations.
            Create lunch and dinner windows and maintain
            your weekly booking schedule.
          </p>

          <div className="mt-8 flex items-center gap-3 text-xs text-[#D8BAA5]">
            <ShieldCheck size={19} />
            Main Administrator Access Only
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Weekly Booking Configuration
            </p>

            <h2 className="font-serif text-4xl">
              Manage Reservation Hours
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              All times use Pakistan Standard Time (PKT).
              {lastUpdated &&
                ` Last refreshed ${lastUpdated}.`}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setError("");
                void loadWindows();
              }}
              disabled={loading || saving || busyId !== null}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm font-semibold disabled:opacity-50"
            >
              <RefreshCw
                size={18}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => openAddModal()}
              disabled={saving || busyId !== null}
              className="inline-flex items-center gap-3 rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-50"
            >
              <Plus size={20} />
              Add Booking Window
            </button>
          </div>
        </div>

        {/* FEEDBACK */}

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
            className="mb-8 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2
              size={21}
              className="shrink-0"
            />

            <span className="flex-1">{notice}</span>

            <button
              type="button"
              onClick={() => setNotice("")}
              className="text-xs font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* STATISTICS */}

        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Windows"
            value={statistics.total}
            icon={<Clock3 size={23} />}
          />

          <StatCard
            title="Active Windows"
            value={statistics.active}
            icon={<CheckCircle2 size={23} />}
          />

          <StatCard
            title="Inactive Windows"
            value={statistics.inactive}
            icon={<AlertCircle size={23} />}
          />

          <StatCard
            title="Configured Days"
            value={statistics.configuredDays}
            icon={<CalendarDays size={23} />}
            suffix="/ 7"
          />
        </div>

        {/* SCHEDULE INFORMATION */}

        {windows.length === 0 && !loading && (
          <section className="mb-10 rounded-2xl border border-amber-200 bg-amber-50 p-7">
            <div className="flex items-start gap-4">
              <AlertCircle
                size={25}
                className="shrink-0 text-amber-800"
              />

              <div>
                <h3 className="font-serif text-2xl text-amber-950">
                  No Reservation Schedule Configured
                </h3>

                <p className="mt-3 text-sm leading-8 text-amber-900">
                  Your restaurant currently has no structured
                  booking windows. Until you configure the
                  first window, the database preserves its
                  previous reservation-hour behaviour.
                </p>

                <p className="mt-3 text-sm leading-8 text-amber-900">
                  Start by adding the actual lunch and dinner
                  reservation periods for your restaurant.
                  Once a schedule exists, only active
                  configured windows permit new bookings.
                </p>

                <button
                  type="button"
                  onClick={() => openAddModal()}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3.5 text-sm font-bold text-white"
                >
                  <Plus size={18} />
                  Create First Window
                </button>
              </div>
            </div>
          </section>
        )}

        {/* SEVEN-DAY SCHEDULE */}

        <section>
          <div className="mb-7">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Seven-Day Schedule
            </p>

            <h2 className="font-serif text-3xl md:text-4xl">
              Weekly Reservations
            </h2>

            <p className="mt-4 text-sm leading-7 text-[#80756D]">
              Each booking occupies its assigned table for
              90 minutes. The full reservation must fit
              inside an active booking window.
            </p>
          </div>

          {loading ? (
            <div className="flex min-h-80 items-center justify-center gap-3">
              <Loader2
                size={28}
                className="animate-spin text-[#B96B4B]"
              />
              Loading weekly schedule...
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {weeklySchedule.map((day) => {
                const activeCount = day.windows.filter(
                  (window) => window.is_active
                ).length;

                return (
                  <article
                    key={day.id}
                    className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9DED3] bg-[#F4EDE3] p-6">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                          {day.short}
                        </p>

                        <h3 className="mt-2 font-serif text-3xl">
                          {day.name}
                        </h3>
                      </div>

                      <span className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#655A53]">
                        {activeCount} Active
                      </span>
                    </div>

                    <div className="space-y-4 p-6">
                      {day.windows.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#D8C9BA] p-7 text-center">
                          <Clock3
                            size={30}
                            className="mx-auto text-[#B96B4B]"
                          />

                          <p className="mt-4 text-sm font-semibold">
                            No reservation windows
                          </p>

                          <p className="mt-2 text-xs leading-6 text-[#80756D]">
                            No booking sessions are configured
                            for this day.
                          </p>
                        </div>
                      ) : (
                        day.windows.map((window) => {
                          const busy =
                            busyId === String(window.id);

                          return (
                            <div
                              key={String(window.id)}
                              className={`rounded-xl border p-5 ${
                                window.is_active
                                  ? "border-[#E0D4C7] bg-white"
                                  : "border-[#E5E0DA] bg-[#F4F1ED]"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-4">
                                <div className="flex min-w-0 items-start gap-3">
                                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F2E3D7] text-[#B96B4B]">
                                    {getSessionIcon(
                                      window.window_name
                                    )}
                                  </div>

                                  <div className="min-w-0">
                                    <h4 className="break-words font-serif text-xl">
                                      {window.window_name}
                                    </h4>

                                    <p className="mt-2 text-sm font-semibold text-[#655A53]">
                                      {formatTime(
                                        window.opens_at
                                      )}{" "}
                                      –{" "}
                                      {formatTime(
                                        window.closes_at
                                      )}
                                    </p>
                                  </div>
                                </div>

                                <span
                                  className={`shrink-0 rounded-full px-3 py-2 text-[10px] font-bold ${
                                    window.is_active
                                      ? "bg-green-100 text-green-800"
                                      : "bg-stone-200 text-stone-700"
                                  }`}
                                >
                                  {window.is_active
                                    ? "Active"
                                    : "Inactive"}
                                </span>
                              </div>

                              <div className="mt-5 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openEditModal(window)
                                  }
                                  disabled={
                                    busyId !== null || saving
                                  }
                                  className="inline-flex items-center gap-2 rounded-lg bg-[#B96B4B] px-4 py-3 text-xs font-bold text-white disabled:opacity-50"
                                >
                                  <Edit3 size={15} />
                                  Edit
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void toggleWindow(window)
                                  }
                                  disabled={
                                    busyId !== null || saving
                                  }
                                  className="inline-flex items-center gap-2 rounded-lg border border-[#D8C9BA] px-4 py-3 text-xs font-semibold disabled:opacity-50"
                                >
                                  {busy ? (
                                    <Loader2
                                      size={15}
                                      className="animate-spin"
                                    />
                                  ) : (
                                    <CheckCircle2 size={15} />
                                  )}

                                  {window.is_active
                                    ? "Deactivate"
                                    : "Activate"}
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void deleteWindow(window)
                                  }
                                  disabled={
                                    busyId !== null || saving
                                  }
                                  className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-3 text-xs font-semibold text-red-700 disabled:opacity-50"
                                >
                                  <Trash2 size={15} />
                                  Delete
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          openAddModal(day.id)
                        }
                        disabled={saving || busyId !== null}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#B96B4B] px-4 py-4 text-sm font-bold text-[#B96B4B] transition hover:bg-[#F4EDE3] disabled:opacity-50"
                      >
                        <Plus size={18} />
                        Add {day.name} Window
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* INFORMATION */}

        <section className="mt-12 rounded-2xl bg-[#211A17] p-8 text-white md:p-10">
          <div className="flex items-start gap-4">
            <ShieldCheck
              size={29}
              className="shrink-0 text-[#D99B74]"
            />

            <div>
              <h3 className="font-serif text-3xl">
                Booking Schedule Protection
              </h3>

              <p className="mt-5 text-sm leading-8 text-[#C6B5A9]">
                Reservation windows determine when new
                customer bookings are allowed. The database
                validates new reservation requests against
                the active schedule.
              </p>

              <p className="mt-4 text-sm leading-8 text-[#C6B5A9]">
                Schedule changes are checked against upcoming
                reservations. If a proposed update conflicts
                with an existing booking, the management API
                is designed to reject it.
              </p>

              <p className="mt-4 text-xs text-[#D99B74]">
                All configured times use Asia/Karachi.
                Overnight booking windows are not currently
                supported.
              </p>
            </div>
          </div>
        </section>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/admin/settings"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowLeft size={18} />
            Restaurant Settings
          </Link>

          <Link
            href="/admin/reservations"
            className="inline-flex items-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white"
          >
            Manage Reservations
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
            aria-labelledby="reservation-window-modal-title"
            className="my-auto w-full max-w-xl overflow-hidden rounded-2xl bg-[#FFFCF8] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 bg-[#211A17] px-7 py-6 text-white">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#D99B74]">
                  Savoria Booking Configuration
                </p>

                <h2
                  id="reservation-window-modal-title"
                  className="font-serif text-3xl"
                >
                  {editingWindow
                    ? "Edit Booking Window"
                    : "Add Booking Window"}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close reservation window form"
                className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-50"
              >
                <X size={23} />
              </button>
            </div>

            <form
              onSubmit={(event) =>
                void saveWindow(event)
              }
            >
              <div className="max-h-[65vh] space-y-6 overflow-y-auto p-7">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="window-weekday"
                    className="mb-3 block text-sm font-bold"
                  >
                    Day of the Week
                  </label>

                  <select
                    id="window-weekday"
                    value={form.weekday}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        weekday: Number(
                          event.target.value
                        ),
                      }))
                    }
                    disabled={saving}
                    className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  >
                    {DAYS.map((day) => (
                      <option
                        key={day.id}
                        value={day.id}
                      >
                        {day.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="window-name"
                    className="mb-3 block text-sm font-bold"
                  >
                    Window Name
                  </label>

                  <input
                    id="window-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={form.window_name}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        window_name:
                          event.target.value,
                      }))
                    }
                    disabled={saving}
                    placeholder="e.g. Lunch, Dinner"
                    className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="window-opens"
                      className="mb-3 block text-sm font-bold"
                    >
                      Opening Time
                    </label>

                    <input
                      id="window-opens"
                      type="time"
                      required
                      value={form.opens_at}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          opens_at:
                            event.target.value,
                        }))
                      }
                      disabled={saving}
                      className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="window-closes"
                      className="mb-3 block text-sm font-bold"
                    >
                      Closing Time
                    </label>

                    <input
                      id="window-closes"
                      type="time"
                      required
                      value={form.closes_at}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          closes_at:
                            event.target.value,
                        }))
                      }
                      disabled={saving}
                      className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#E7D9CA] bg-[#F8F3EC] p-5">
                  <div>
                    <p className="text-sm font-bold">
                      Active Booking Window
                    </p>

                    <p className="mt-2 text-xs leading-6 text-[#80756D]">
                      Active windows permit new customer
                      reservation requests during the
                      configured hours.
                    </p>
                  </div>

                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        is_active:
                          event.target.checked,
                      }))
                    }
                    disabled={saving}
                    className="h-5 w-5 accent-[#B96B4B]"
                  />
                </label>

                <div className="rounded-xl border border-[#E7D9CA] bg-[#F4EDE3] p-5">
                  <div className="flex items-center gap-3">
                    <Clock3
                      size={21}
                      className="text-[#B96B4B]"
                    />

                    <p className="text-sm font-bold">
                      Reservation Duration
                    </p>
                  </div>

                  <p className="mt-3 text-xs leading-7 text-[#80756D]">
                    Each reservation lasts 90 minutes.
                    The complete seating period must fit
                    within this window. For example,
                    a 6:00 PM–10:00 PM window permits
                    the last reservation to start at
                    8:30 PM.
                  </p>
                </div>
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
                      {editingWindow
                        ? "Save Changes"
                        : "Create Window"}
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

function StatCard({
  title,
  value,
  icon,
  suffix,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  suffix?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#93867B]">
          {title}
        </p>

        <span className="text-[#B96B4B]">
          {icon}
        </span>
      </div>

      <p className="mt-6 font-serif text-4xl">
        {value}
        {suffix && (
          <span className="ml-1 text-xl text-[#80756D]">
            {suffix}
          </span>
        )}
      </p>
    </div>
  );
}