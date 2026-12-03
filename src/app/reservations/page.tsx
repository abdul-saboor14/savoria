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
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Users,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type ReservationWindow = {
  id: string;
  weekday: number;
  window_name: string;
  opens_at: string;
  closes_at: string;
};

type ScheduleResponse = {
  configured: boolean;
  timezone: string;
  reservation_duration_minutes: number;
  slot_interval_minutes: number;
  windows: ReservationWindow[];
};

type Reservation = {
  id: number | string;
  reservation_date: string;
  reservation_time: string;
  guest_count: number | string;
  status: string;
  special_requests: string | null;
  created_at: string;
};

type TimeSession = {
  id: string;
  name: string;
  slots: string[];
};

const DEFAULT_DURATION = 90;
const DEFAULT_INTERVAL = 30;

function getPakistanNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

function addDays(dateString: string, days: number) {
  const date = new Date(`${dateString}T12:00:00Z`);

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

function getWeekday(dateString: string) {
  const date = new Date(`${dateString}T12:00:00Z`);

  return date.getUTCDay();
}

function dateOnly(value: string) {
  return value.slice(0, 10);
}

function minutesFromTime(value: string) {
  const match = /^(\d{2}):(\d{2})/.exec(value);

  if (!match) return -1;

  return Number(match[1]) * 60 + Number(match[2]);
}

function timeFromMinutes(minutes: number) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;

  return `${String(hour).padStart(2, "0")}:${String(
    minute
  ).padStart(2, "0")}`;
}

function formatTime(value: string) {
  const minutes = minutesFromTime(value);

  if (minutes < 0) return value;

  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;

  return `${hour % 12 || 12}:${String(minute).padStart(
    2,
    "0"
  )} ${hour >= 12 ? "PM" : "AM"}`;
}

function formatDate(value: string) {
  const date = new Date(`${dateOnly(value)}T12:00:00Z`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-PK", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function isPastReservation(reservation: Reservation) {
  const start = new Date(
    `${dateOnly(reservation.reservation_date)}T${reservation.reservation_time.slice(
      0,
      5
    )}:00+05:00`
  ).getTime();

  return Number.isFinite(start) && start <= Date.now();
}

function statusStyle(status: string) {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-800";

    case "confirmed":
      return "bg-blue-100 text-blue-800";

    case "completed":
      return "bg-green-100 text-green-800";

    case "cancelled":
      return "bg-red-100 text-red-700";

    default:
      return "bg-stone-100 text-stone-700";
  }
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

export default function CustomerReservationsPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const role = session?.user.role ?? "user";
  const isCustomer = Boolean(session) && role === "user";

  const [today, setToday] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");

  const [guestCount, setGuestCount] = useState(2);
  const [specialRequests, setSpecialRequests] = useState("");

  const [schedule, setSchedule] =
    useState<ScheduleResponse | null>(null);

  const [reservations, setReservations] = useState<
    Reservation[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<
    string | null
  >(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadReservations = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [hoursResponse, bookingResponse] =
        await Promise.all([
          fetch("/api/reservation-hours", {
            cache: "no-store",
            credentials: "same-origin",
          }),

          fetch("/api/reservations", {
            cache: "no-store",
            credentials: "same-origin",
          }),
        ]);

      const hoursData = await parseResponse(hoursResponse);
      const bookingData = await parseResponse(bookingResponse);

      if (
        typeof hoursData.configured !== "boolean" ||
        !Array.isArray(hoursData.windows)
      ) {
        throw new Error(
          "The restaurant booking schedule is invalid."
        );
      }

      if (!Array.isArray(bookingData.reservations)) {
        throw new Error(
          "Unable to load your reservation history."
        );
      }

      setSchedule(hoursData);
      setReservations(bookingData.reservations);
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const now = getPakistanNow();

    setToday(now.date);
    setSelectedDate(now.date);
  }, []);

  useEffect(() => {
    if (sessionLoading) return;

    if (!session) {
      router.replace("/login");
      return;
    }

    if (!isCustomer) {
      router.replace(
        role === "admin" ? "/admin" : "/editor"
      );
      return;
    }

    void loadReservations();
  }, [
    sessionLoading,
    session,
    role,
    isCustomer,
    router,
    loadReservations,
  ]);

  const maxDate = useMemo(() => {
    return today ? addDays(today, 90) : "";
  }, [today]);

  const selectedWeekday = useMemo(() => {
    if (!selectedDate) return -1;

    return getWeekday(selectedDate);
  }, [selectedDate]);

  const timeSessions = useMemo<TimeSession[]>(() => {
    if (!schedule || !schedule.configured) {
      return [];
    }

    const duration =
      schedule.reservation_duration_minutes ||
      DEFAULT_DURATION;

    const interval =
      schedule.slot_interval_minutes ||
      DEFAULT_INTERVAL;

    if (
      !Number.isInteger(duration) ||
      !Number.isInteger(interval) ||
      duration <= 0 ||
      interval <= 0
    ) {
      return [];
    }

    const now = getPakistanNow();

    const windows = schedule.windows.filter(
      (window) => window.weekday === selectedWeekday
    );

    return windows.map((window) => {
      const opens = minutesFromTime(window.opens_at);
      const closes = minutesFromTime(window.closes_at);

      const slots: string[] = [];

      if (opens >= 0 && closes > opens) {
        for (
          let minute = opens;
          minute + duration <= closes;
          minute += interval
        ) {
          const time = timeFromMinutes(minute);

          if (selectedDate < now.date) {
            continue;
          }

          if (selectedDate === now.date) {
            const currentMinutes =
              minutesFromTime(now.time);

            // Match the existing backend rule:
            // a booking must be at least 15 minutes away.

            if (minute < currentMinutes + 15) {
              continue;
            }
          }

          slots.push(time);
        }
      }

      return {
        id: window.id,
        name: window.window_name,
        slots,
      };
    });
  }, [schedule, selectedWeekday, selectedDate]);

  const availableTimes = useMemo(() => {
    return Array.from(
      new Set(timeSessions.flatMap((session) => session.slots))
    );
  }, [timeSessions]);

  const selectedTimeIsValid =
    availableTimes.includes(selectedTime);

  const sortedReservations = useMemo(() => {
    return [...reservations].sort((a, b) => {
      const aTime = `${dateOnly(
        a.reservation_date
      )}T${a.reservation_time}`;

      const bTime = `${dateOnly(
        b.reservation_date
      )}T${b.reservation_time}`;

      return bTime.localeCompare(aTime);
    });
  }, [reservations]);

  const upcomingCount = reservations.filter(
    (reservation) =>
      ["pending", "confirmed"].includes(
        reservation.status
      ) && !isPastReservation(reservation)
  ).length;

  const confirmedCount = reservations.filter(
    (reservation) =>
      reservation.status === "confirmed" &&
      !isPastReservation(reservation)
  ).length;

  const canSubmit =
    isCustomer &&
    !loading &&
    !submitting &&
    schedule?.configured === true &&
    selectedDate.length > 0 &&
    selectedTimeIsValid &&
    guestCount >= 1 &&
    guestCount <= 20 &&
    specialRequests.length <= 1000;

  async function submitReservation(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!canSubmit) {
      setError(
        "Please choose a valid dining date and reservation time."
      );
      return;
    }

    setSubmitting(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        credentials: "same-origin",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          reservation_date: selectedDate,
          reservation_time: selectedTime,
          guest_count: guestCount,
          special_requests: specialRequests.trim(),
        }),
      });

      await parseResponse(response);

      setSelectedTime("");
      setSpecialRequests("");

      setNotice(
        "Your reservation request was submitted successfully. The restaurant administrator must confirm your booking and assign a table."
      );

      await loadReservations();
    } catch (err) {
      setError(getError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelReservation(
    reservation: Reservation
  ) {
    if (cancellingId !== null || submitting) {
      return;
    }

    const confirmed = window.confirm(
      `Cancel reservation #${reservation.id} on ${formatDate(
        reservation.reservation_date
      )} at ${formatTime(
        reservation.reservation_time
      )}?\n\nPending linked food preorders may also be cancelled.`
    );

    if (!confirmed) return;

    setCancellingId(String(reservation.id));
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/reservations", {
        method: "DELETE",
        credentials: "same-origin",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          id: Number(reservation.id),
        }),
      });

      await parseResponse(response);

      setNotice(
        `Reservation #${reservation.id} was cancelled successfully.`
      );

      await loadReservations();
    } catch (err) {
      setError(getError(err));
    } finally {
      setCancellingId(null);
    }
  }

  if (sessionLoading || !session || !isCustomer) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED] text-[#211A17]">
        <Loader2
          size={26}
          className="mr-3 animate-spin text-[#B96B4B]"
        />

        Verifying customer account...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      {/* HEADER */}

      <header className="bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link href="/" className="font-serif text-4xl">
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

      <section className="bg-[#30231E] px-6 py-16 text-white">
        <div className="mx-auto max-w-7xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.3em] text-[#D99B74]">
            Savoria Dining Experience
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Reserve Your{" "}
            <em className="text-[#D99B74]">Table.</em>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            Choose your preferred dining date, select a
            reservation session, and request your place
            at Savoria.
          </p>

          <div className="mt-8 flex items-center gap-3 text-xs text-[#D8BAA5]">
            <ShieldCheck size={19} />
            Reservations are confirmed by our restaurant team
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        <Link
          href="/account/dashboard"
          className="mb-9 inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
        >
          <ArrowLeft size={18} />
          My Account Dashboard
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

        {/* OVERVIEW */}

        <div className="mb-10 grid gap-4 sm:grid-cols-3">
          <StatCard
            title="My Reservations"
            value={reservations.length}
            icon={<CalendarDays size={23} />}
          />

          <StatCard
            title="Upcoming"
            value={upcomingCount}
            icon={<Clock3 size={23} />}
          />

          <StatCard
            title="Confirmed"
            value={confirmedCount}
            icon={<CalendarCheck size={23} />}
          />
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_370px]">
          {/* BOOKING FORM */}

          <form
            onSubmit={(event) =>
              void submitReservation(event)
            }
            className="space-y-7"
          >
            <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
              <div className="border-b border-[#E9DED3] p-7 md:p-8">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                  Step 01
                </p>

                <h2 className="mt-3 font-serif text-3xl">
                  Choose Your Dining Date
                </h2>

                <p className="mt-4 text-sm leading-7 text-[#80756D]">
                  Reservation times are based on the restaurant's
                  configured weekly schedule.
                </p>
              </div>

              <div className="p-7 md:p-8">
                <label
                  htmlFor="reservation-date"
                  className="mb-3 block text-sm font-bold"
                >
                  Dining Date
                </label>

                <input
                  id="reservation-date"
                  type="date"
                  required
                  value={selectedDate}
                  min={today || undefined}
                  max={maxDate || undefined}
                  onChange={(event) => {
                    setSelectedDate(event.target.value);
                    setSelectedTime("");
                    setNotice("");
                  }}
                  disabled={submitting}
                  className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                />

                {selectedDate && (
                  <p className="mt-4 text-sm font-semibold text-[#B96B4B]">
                    {formatDate(selectedDate)}
                  </p>
                )}
              </div>
            </section>

            {/* DYNAMIC TIME WINDOWS */}

            <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
              <div className="border-b border-[#E9DED3] p-7 md:p-8">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                  Step 02
                </p>

                <h2 className="mt-3 font-serif text-3xl">
                  Select Dining Time
                </h2>

                <p className="mt-4 text-sm leading-7 text-[#80756D]">
                  Choose a time within one of Savoria's
                  active reservation sessions.
                </p>
              </div>

              <div className="space-y-7 p-7 md:p-8">
                {loading ? (
                  <div className="flex items-center gap-3 py-8 text-sm text-[#80756D]">
                    <Loader2
                      size={22}
                      className="animate-spin text-[#B96B4B]"
                    />
                    Loading reservation hours...
                  </div>
                ) : !schedule?.configured ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
                    <h3 className="font-semibold text-amber-900">
                      Reservation Schedule Not Configured
                    </h3>

                    <p className="mt-3 text-sm leading-7 text-amber-900">
                      Online reservations are not available
                      until the restaurant configures its
                      booking hours. Please check again later.
                    </p>
                  </div>
                ) : availableTimes.length === 0 ? (
                  <div className="rounded-xl border border-[#E7D9CA] bg-[#F4EDE3] p-6">
                    <Clock3
                      size={28}
                      className="text-[#B96B4B]"
                    />

                    <h3 className="mt-4 font-serif text-2xl">
                      No Booking Times Available
                    </h3>

                    <p className="mt-3 text-sm leading-7 text-[#80756D]">
                      This day has no eligible reservation
                      times, or today's booking times
                      have already passed.
                      Please choose another date.
                    </p>
                  </div>
                ) : (
                  timeSessions.map((bookingSession) =>
                    bookingSession.slots.length > 0 ? (
                      <div key={bookingSession.id}>
                        <div className="mb-4 flex items-center gap-3">
                          <Clock3
                            size={20}
                            className="text-[#B96B4B]"
                          />

                          <h3 className="font-serif text-2xl">
                            {bookingSession.name}
                          </h3>
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          {bookingSession.slots.map((time) => {
                            const selected =
                              selectedTime === time;

                            return (
                              <button
                                key={`${bookingSession.id}-${time}`}
                                type="button"
                                aria-pressed={selected}
                                disabled={submitting}
                                onClick={() =>
                                  setSelectedTime(time)
                                }
                                className={`rounded-xl border px-4 py-4 text-sm font-semibold transition disabled:opacity-50 ${
                                  selected
                                    ? "border-[#B96B4B] bg-[#B96B4B] text-white"
                                    : "border-[#D8C9BA] bg-white text-[#655A53] hover:border-[#B96B4B]"
                                }`}
                              >
                                {formatTime(time)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null
                  )
                )}

                <p className="text-xs leading-7 text-[#80756D]">
                  Each booking lasts{" "}
                  {schedule?.reservation_duration_minutes ??
                    DEFAULT_DURATION}{" "}
                  minutes. Displayed times follow the
                  restaurant's configured schedule;
                  table availability is confirmed by staff.
                </p>

                <button
                  type="button"
                  onClick={() => void loadReservations()}
                  disabled={loading || submitting}
                  className="inline-flex items-center gap-2 text-xs font-bold text-[#B96B4B] disabled:opacity-50"
                >
                  <RefreshCw
                    size={16}
                    className={loading ? "animate-spin" : ""}
                  />
                  Refresh Booking Hours
                </button>
              </div>
            </section>

            {/* GUESTS AND REQUESTS */}

            <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
              <div className="border-b border-[#E9DED3] p-7 md:p-8">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                  Step 03
                </p>

                <h2 className="mt-3 font-serif text-3xl">
                  Guest Details
                </h2>
              </div>

              <div className="space-y-6 p-7 md:p-8">
                <div>
                  <label
                    htmlFor="guest-count"
                    className="mb-3 block text-sm font-bold"
                  >
                    Number of Guests
                  </label>

                  <select
                    id="guest-count"
                    value={guestCount}
                    disabled={submitting}
                    onChange={(event) =>
                      setGuestCount(Number(event.target.value))
                    }
                    className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm"
                  >
                    {Array.from(
                      { length: 20 },
                      (_, index) => index + 1
                    ).map((count) => (
                      <option key={count} value={count}>
                        {count}{" "}
                        {count === 1 ? "Guest" : "Guests"}
                      </option>
                    ))}
                  </select>

                  <p className="mt-3 text-xs leading-6 text-[#80756D]">
                    The restaurant administrator will assign
                    a suitable table when confirming.
                    Large groups may require direct assistance.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="special-requests"
                    className="mb-3 block text-sm font-bold"
                  >
                    Special Requests (Optional)
                  </label>

                  <textarea
                    id="special-requests"
                    rows={5}
                    maxLength={1000}
                    value={specialRequests}
                    disabled={submitting}
                    onChange={(event) =>
                      setSpecialRequests(event.target.value)
                    }
                    placeholder="e.g. A quiet table, birthday celebration..."
                    className="w-full resize-y rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  />

                  <p className="mt-3 text-right text-xs text-[#80756D]">
                    {specialRequests.length}/1000
                  </p>
                </div>
              </div>
            </section>

            <button
              type="submit"
              disabled={!canSubmit}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#B96B4B] px-7 py-5 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2
                    size={19}
                    className="animate-spin"
                  />
                  Submitting Request...
                </>
              ) : (
                <>
                  <CalendarCheck size={20} />
                  Request Reservation
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <p className="text-center text-xs leading-6 text-[#80756D]">
              Submitting a reservation request does not
              guarantee a table. Confirmation is required.
            </p>
          </form>

          {/* SIDEBAR */}

          <aside className="space-y-6 lg:sticky lg:top-6">
            <div className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
              <div className="bg-[#211A17] p-7 text-white">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D99B74]">
                  Your Dining Request
                </p>

                <h2 className="mt-3 font-serif text-3xl">
                  Booking Summary
                </h2>
              </div>

              <div className="space-y-6 p-7">
                <SummaryRow
                  label="Dining Date"
                  value={
                    selectedDate
                      ? formatDate(selectedDate)
                      : "Not selected"
                  }
                  icon={<CalendarDays size={20} />}
                />

                <SummaryRow
                  label="Reservation Time"
                  value={
                    selectedTimeIsValid
                      ? `${formatTime(selectedTime)} PKT`
                      : "Not selected"
                  }
                  icon={<Clock3 size={20} />}
                />

                <SummaryRow
                  label="Number of Guests"
                  value={`${guestCount} ${
                    guestCount === 1 ? "Guest" : "Guests"
                  }`}
                  icon={<Users size={20} />}
                />

                <div className="rounded-xl bg-[#F4EDE3] p-5">
                  <p className="flex items-center gap-2 text-sm font-bold">
                    <ShieldCheck
                      size={19}
                      className="text-[#B96B4B]"
                    />
                    Confirmation Required
                  </p>

                  <p className="mt-3 text-xs leading-7 text-[#80756D]">
                    The restaurant team reviews your request,
                    assigns a dining table, and confirms
                    your reservation.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#211A17] p-7 text-white">
              <UtensilsCrossed
                size={30}
                className="text-[#D99B74]"
              />

              <h3 className="mt-5 font-serif text-3xl">
                Planning Your Meal?
              </h3>

              <p className="mt-4 text-sm leading-8 text-[#C6B5A9]">
                Once your table is confirmed, you'll
                be able to select that reservation
                at checkout and preorder dishes
                from the Savoria menu.
              </p>

              <Link
                href="/menu"
                className="mt-7 inline-flex items-center gap-3 rounded-lg bg-[#B96B4B] px-5 py-3.5 text-sm font-bold text-white"
              >
                Explore Menu
                <ArrowRight size={17} />
              </Link>
            </div>
          </aside>
        </div>

        {/* CUSTOMER BOOKING HISTORY */}

        <section className="mt-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
                My Dining History
              </p>

              <h2 className="font-serif text-4xl">
                Your Reservations
              </h2>

              <p className="mt-4 text-sm text-[#80756D]">
                Track the status of your reservation requests.
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadReservations()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D8C9BA] bg-white px-5 py-3 text-sm font-semibold disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-3 rounded-2xl bg-white p-16">
              <Loader2
                size={25}
                className="animate-spin text-[#B96B4B]"
              />
              Loading reservations...
            </div>
          ) : sortedReservations.length === 0 ? (
            <div className="rounded-2xl border border-[#E7D9CA] bg-white px-6 py-16 text-center">
              <CalendarDays
                size={45}
                className="mx-auto text-[#B96B4B]"
              />

              <h3 className="mt-6 font-serif text-3xl">
                No Reservations Yet
              </h3>

              <p className="mt-4 text-sm text-[#80756D]">
                Your reservation requests will appear here.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {sortedReservations.map((reservation) => {
                const canCancel =
                  ["pending", "confirmed"].includes(
                    reservation.status
                  ) && !isPastReservation(reservation);

                const cancelling =
                  cancellingId === String(reservation.id);

                return (
                  <article
                    key={String(reservation.id)}
                    className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E9DED3] p-6">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#B96B4B]">
                          Savoria Booking
                        </p>

                        <h3 className="mt-3 font-serif text-2xl">
                          Reservation #{reservation.id}
                        </h3>
                      </div>

                      <span
                        className={`rounded-full px-4 py-2 text-xs font-bold capitalize ${statusStyle(
                          reservation.status
                        )}`}
                      >
                        {reservation.status}
                      </span>
                    </div>

                    <div className="space-y-4 p-6">
                      <SummaryRow
                        label="Dining Date"
                        value={formatDate(
                          reservation.reservation_date
                        )}
                        icon={<CalendarDays size={19} />}
                      />

                      <SummaryRow
                        label="Dining Time"
                        value={`${formatTime(
                          reservation.reservation_time
                        )} PKT`}
                        icon={<Clock3 size={19} />}
                      />

                      <SummaryRow
                        label="Guests"
                        value={`${reservation.guest_count}`}
                        icon={<Users size={19} />}
                      />

                      {reservation.special_requests && (
                        <div className="rounded-lg bg-[#F4EDE3] p-4">
                          <p className="text-xs font-bold text-[#B96B4B]">
                            Special Requests
                          </p>

                          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-[#655A53]">
                            {reservation.special_requests}
                          </p>
                        </div>
                      )}

                      {reservation.status === "confirmed" &&
                        !isPastReservation(reservation) && (
                          <Link
                            href="/menu"
                            className="inline-flex items-center gap-2 text-sm font-bold text-[#B96B4B]"
                          >
                            Preorder Food
                            <ArrowRight size={17} />
                          </Link>
                        )}

                      {canCancel && (
                        <button
                          type="button"
                          onClick={() =>
                            void cancelReservation(reservation)
                          }
                          disabled={
                            cancellingId !== null || submitting
                          }
                          className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-5 py-3.5 text-sm font-bold text-red-700 disabled:opacity-50"
                        >
                          {cancelling ? (
                            <Loader2
                              size={17}
                              className="animate-spin"
                            />
                          ) : (
                            <XCircle size={17} />
                          )}

                          Cancel Reservation
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* FOOTER */}

      <footer className="bg-[#211A17] px-6 py-10 text-center text-[#E9DED2]">
        <Link href="/" className="font-serif text-4xl">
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

function SummaryRow({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-1 shrink-0 text-[#B96B4B]">
        {icon}
      </span>

      <div>
        <p className="text-xs text-[#80756D]">
          {label}
        </p>

        <p className="mt-2 text-sm font-semibold">
          {value}
        </p>
      </div>
    </div>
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
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#93867B]">
          {title}
        </p>

        <span className="text-[#B96B4B]">
          {icon}
        </span>
      </div>

      <p className="mt-6 font-serif text-4xl">
        {value}
      </p>
    </div>
  );
}