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
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChefHat,
  Crown,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  UserRoundPlus,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type StaffRole = "admin" | "menu_editor" | "waiter";
type ManagedRole = "menu_editor" | "waiter";
type StaffAction = "suspend" | "reactivate";

type StaffMember = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  banned: boolean | null;
  ban_reason?: string | null;
  created_at: string;
};

type CreateForm = {
  name: string;
  email: string;
  password: string;
  role: ManagedRole;
};

const emptyForm: CreateForm = {
  name: "",
  email: "",
  password: "",
  role: "menu_editor",
};

const roleLabels: Record<StaffRole, string> = {
  admin: "Main Administrator",
  menu_editor: "Menu Editor",
  waiter: "Waiter",
};

const inputClass =
  "w-full rounded-lg border border-[#D8CABC] " +
  "bg-white px-4 py-3 text-sm text-[#211A17] " +
  "outline-none transition focus:border-[#B96B4B] " +
  "focus:ring-2 focus:ring-[#B96B4B]/20 " +
  "disabled:opacity-60";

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

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
}

export default function AdminStaffPage() {
  const router = useRouter();

  const { data: session, isPending } =
    authClient.useSession();

  const sessionId = session?.user.id;
  const sessionRole = session?.user.role;

  const isAdmin =
    Boolean(sessionId) && sessionRole === "admin";

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(
    null
  );

  const [showCreate, setShowCreate] = useState(false);
  const [showPassword, setShowPassword] =
    useState(false);

  const [form, setForm] = useState<CreateForm>({
    ...emptyForm,
  });

  // Edit staff modal state
  const [editingStaff, setEditingStaff] =
    useState<StaffMember | null>(null);
  const [editingName, setEditingName] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadStaff = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/staff", {
        credentials: "same-origin",
        cache: "no-store",
      });

      const data = await parseResponse(response);

      if (!Array.isArray(data.staff)) {
        throw new Error("Invalid staff response.");
      }

      setStaff(data.staff);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isPending) return;

    if (!sessionId) {
      router.replace("/admin/login");
      return;
    }

    if (!isAdmin) {
      router.replace(
        sessionRole === "menu_editor"
          ? "/editor"
          : sessionRole === "waiter"
            ? "/waiter"
            : "/account/dashboard"
      );
      return;
    }

    void loadStaff();
  }, [
    isPending,
    sessionId,
    sessionRole,
    isAdmin,
    router,
    loadStaff,
  ]);

  const stats = useMemo(
    () => ({
      total: staff.length,
      admins: staff.filter(
        (person) => person.role === "admin"
      ).length,
      editors: staff.filter(
        (person) => person.role === "menu_editor"
      ).length,
      waiters: staff.filter(
        (person) => person.role === "waiter"
      ).length,
      suspended: staff.filter(
        (person) => person.banned === true
      ).length,
    }),
    [staff]
  );

  function updateForm<K extends keyof CreateForm>(
    key: K,
    value: CreateForm[K]
  ) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function clearMessages() {
    setError("");
    setNotice("");
  }

  async function createStaff(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (busy) return;

    if (form.password.length < 12) {
      setError(
        "Temporary password must contain at least 12 characters."
      );
      return;
    }

    setBusy(true);
    clearMessages();

    try {
      const response = await fetch(
        "/api/staff/create",
        {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: form.name.trim(),
            email: form.email.trim().toLowerCase(),
            password: form.password,
            role: form.role,
          }),
        }
      );

      const data = await parseResponse(response);

      setForm({ ...emptyForm });
      setShowCreate(false);
      setShowPassword(false);

      await loadStaff();

      setNotice(
        data.message ||
          "Staff account created successfully."
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function updateStaffRole(
    person: StaffMember,
    nextRole: ManagedRole
  ) {
    if (
      busy ||
      person.role === "admin" ||
      person.role === nextRole
    ) {
      return;
    }

    if (
      !window.confirm(
        `Change ${person.name}'s role to ${
          roleLabels[nextRole]
        }?\n\nTheir active sessions will be revoked.`
      )
    ) {
      return;
    }

    setBusy(true);
    setBusyId(person.id);
    clearMessages();

    try {
      const response = await fetch("/api/staff", {
        method: "PATCH",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: person.email,
          role: nextRole,
        }),
      });

      const data = await parseResponse(response);

      await loadStaff();

      setNotice(
        data.message || "Staff role updated successfully."
      );
    } catch (err) {
      setError(errorMessage(err));
      await loadStaff();
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  async function changeStaffStatus(
    person: StaffMember,
    action: StaffAction
  ) {
    if (busy || person.role === "admin") return;

    const suspending = action === "suspend";

    const confirmation = suspending
      ? `Suspend ${person.name}?\n\nTheir active sessions will be revoked and they will no longer be able to sign in.`
      : `Reactivate ${person.name}?\n\nThey will be able to sign in again using their existing credentials.`;

    if (!window.confirm(confirmation)) return;

    setBusy(true);
    setBusyId(person.id);
    clearMessages();

    try {
      const response = await fetch("/api/staff", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: person.id,
          action,
        }),
      });

      const data = await parseResponse(response);

      await loadStaff();

      setNotice(
        data.message ||
          (suspending
            ? "Staff account suspended."
            : "Staff account reactivated.")
      );
    } catch (err) {
      setError(errorMessage(err));
      await loadStaff();
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  function openEditStaff(person: StaffMember) {
    if (busy || person.role === "admin") return;

    clearMessages();
    setEditingStaff(person);
    setEditingName(person.name);
  }

  function closeEditStaff() {
    if (busy) return;

    setEditingStaff(null);
    setEditingName("");
  }

  async function saveStaffDetails(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!editingStaff || busy) return;

    const name = editingName.trim();

    if (name.length < 2 || name.length > 100) {
      setError(
        "Staff name must contain 2–100 characters."
      );
      return;
    }

    if (name === editingStaff.name) {
      closeEditStaff();
      return;
    }

    setBusy(true);
    setBusyId(editingStaff.id);
    clearMessages();

    try {
      const response = await fetch(
        "/api/staff/profile",
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: editingStaff.id,
            name,
          }),
        }
      );

      const data = await parseResponse(response);

      setEditingStaff(null);
      setEditingName("");

      await loadStaff();

      setNotice(
        data.message ||
          "Staff details updated successfully."
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  if (isPending || !sessionId || !isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F4EDE3] text-[#211A17]">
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
            className="font-serif text-3xl font-semibold"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <Link
            href="/admin"
            className="flex items-center gap-2 text-sm text-[#E6D5C9] hover:text-white"
          >
            <ArrowLeft size={18} />
            Main Dashboard
          </Link>
        </div>
      </header>

      {/* HERO */}

      <section className="bg-[#30231E] px-6 py-14 text-white">
        <div className="mx-auto max-w-7xl">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            Savoria Administration
          </p>

          <h1 className="font-serif text-5xl md:text-6xl">
            Staff{" "}
            <em className="text-[#D99B74]">
              Management.
            </em>
          </h1>

          <p className="mt-6 max-w-2xl text-sm leading-8 text-[#E8DCD3]">
            Create employee accounts, edit staff
            details, assign roles, and control
            access to restaurant operations.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 py-10 md:px-8">
        {/* NOTIFICATIONS */}

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertTriangle
              size={20}
              className="shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-6 flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2 size={20} />
            <span>{notice}</span>
          </div>
        )}

        {/* STATISTICS */}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Total Accounts", stats.total],
            ["Administrators", stats.admins],
            ["Menu Editors", stats.editors],
            ["Waiters", stats.waiters],
            ["Suspended", stats.suspended],
          ].map(([label, value]) => (
            <div
              key={String(label)}
              className="rounded-xl border border-[#E6D8CB] bg-white p-5"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[#80756D]">
                {label}
              </p>

              <p className="mt-4 font-serif text-4xl text-[#B96B4B]">
                {value}
              </p>
            </div>
          ))}
        </div>

        {/* CREATE STAFF */}

        <section className="mt-9 overflow-hidden rounded-2xl border border-[#E6D8CB] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-5 p-7">
            <div>
              <h2 className="font-serif text-3xl">
                Staff Accounts
              </h2>

              <p className="mt-3 text-sm leading-7 text-[#80756D]">
                Only the Main Administrator can create
                and manage employee accounts.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowCreate((current) => !current);
                setForm({ ...emptyForm });
                setShowPassword(false);
                clearMessages();
              }}
              disabled={busy}
              className="flex items-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-50"
            >
              <Plus size={19} />

              {showCreate
                ? "Close Form"
                : "Create Staff Account"}
            </button>
          </div>

          {showCreate && (
            <form
              onSubmit={createStaff}
              className="border-t border-[#E6D8CB] bg-[#FFFCF8] p-7"
            >
              <div className="mb-7 flex items-center gap-3">
                <UserRoundPlus
                  size={25}
                  className="text-[#B96B4B]"
                />

                <h3 className="font-serif text-2xl">
                  New Staff Account
                </h3>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="staff-name"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Full Name
                  </label>

                  <input
                    id="staff-name"
                    required
                    minLength={2}
                    maxLength={100}
                    value={form.name}
                    onChange={(event) =>
                      updateForm(
                        "name",
                        event.target.value
                      )
                    }
                    placeholder="Employee name"
                    disabled={busy}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="staff-email"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Email Address
                  </label>

                  <input
                    id="staff-email"
                    type="email"
                    required
                    maxLength={254}
                    value={form.email}
                    onChange={(event) =>
                      updateForm(
                        "email",
                        event.target.value
                      )
                    }
                    placeholder="staff@example.com"
                    disabled={busy}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="staff-role"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Staff Role
                  </label>

                  <select
                    id="staff-role"
                    value={form.role}
                    onChange={(event) =>
                      updateForm(
                        "role",
                        event.target.value as ManagedRole
                      )
                    }
                    disabled={busy}
                    className={inputClass}
                  >
                    <option value="menu_editor">
                      Menu Editor
                    </option>

                    <option value="waiter">
                      Waiter
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="staff-password"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Temporary Password
                  </label>

                  <div className="relative">
                    <input
                      id="staff-password"
                      type={
                        showPassword
                          ? "text"
                          : "password"
                      }
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(event) =>
                        updateForm(
                          "password",
                          event.target.value
                        )
                      }
                      placeholder="Minimum 12 characters"
                      disabled={busy}
                      className={`${inputClass} pr-12`}
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setShowPassword(
                          (current) => !current
                        )
                      }
                      disabled={busy}
                      aria-label={
                        showPassword
                          ? "Hide password"
                          : "Show password"
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B96B4B]"
                    >
                      {showPassword ? (
                        <EyeOff size={19} />
                      ) : (
                        <Eye size={19} />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <p className="mt-5 text-xs leading-6 text-[#80756D]">
                Share temporary credentials privately.
                A mandatory first-login password change
                will be added before production use.
              </p>

              <button
                type="submit"
                disabled={busy}
                className="mt-7 flex items-center justify-center gap-3 rounded-lg bg-[#211A17] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#3A2B24] disabled:opacity-60"
              >
                {busy ? (
                  <Loader2
                    size={19}
                    className="animate-spin"
                  />
                ) : (
                  <UserRoundPlus size={19} />
                )}

                {busy
                  ? "Creating Account..."
                  : "Create Staff Account"}
              </button>
            </form>
          )}
        </section>

        {/* TEAM DIRECTORY */}

        <section className="mt-9 overflow-hidden rounded-2xl border border-[#E6D8CB] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6D8CB] p-7">
            <div>
              <h2 className="font-serif text-3xl">
                Team Directory
              </h2>

              <p className="mt-2 text-sm text-[#80756D]">
                Edit details, manage staff roles, and
                control account status.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadStaff()}
              disabled={loading || busy}
              className="flex items-center gap-2 rounded-lg border border-[#D8CABC] px-4 py-3 text-sm font-semibold disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="flex min-h-44 items-center justify-center gap-3 text-[#80756D]">
              <Loader2
                className="animate-spin"
                size={22}
              />
              Loading staff accounts...
            </div>
          ) : staff.length === 0 ? (
            <div className="p-12 text-center">
              <Users
                size={42}
                className="mx-auto text-[#B96B4B]"
              />

              <h3 className="mt-5 font-serif text-2xl">
                No Staff Accounts Found
              </h3>
            </div>
          ) : (
            <div className="divide-y divide-[#E6D8CB]">
              {staff.map((person) => {
                const protectedAdmin =
                  person.role === "admin";

                const suspended =
                  person.banned === true;

                const working =
                  busy && busyId === person.id;

                return (
                  <div
                    key={person.id}
                    className="flex flex-wrap items-center justify-between gap-6 p-6"
                  >
                    {/* EMPLOYEE DETAILS */}

                    <div className="flex items-start gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F1E3D8] text-[#B96B4B]">
                        {person.role === "admin" ? (
                          <Crown size={23} />
                        ) : person.role === "menu_editor" ? (
                          <ChefHat size={23} />
                        ) : (
                          <UtensilsCrossed size={23} />
                        )}
                      </div>

                      <div>
                        <h3 className="text-lg font-semibold">
                          {person.name}
                        </h3>

                        <p className="mt-1 break-all text-sm text-[#80756D]">
                          {person.email}
                        </p>

                        <p className="mt-2 text-xs text-[#80756D]">
                          {roleLabels[person.role]}
                          {" · "}
                          Added {formatDate(
                            person.created_at
                          )}
                        </p>

                        <span
                          className={`mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${
                            suspended
                              ? "bg-red-50 text-red-700"
                              : "bg-green-50 text-green-700"
                          }`}
                        >
                          {suspended
                            ? "Suspended"
                            : "Active"}
                        </span>
                      </div>
                    </div>

                    {/* ACCOUNT ACTIONS */}

                    <div className="flex flex-wrap items-center gap-3">
                      {protectedAdmin ? (
                        <span className="flex items-center gap-2 rounded-lg border border-[#D9B985] bg-[#FBF0DC] px-4 py-3 text-xs font-bold text-[#8A5A23]">
                          <ShieldCheck size={16} />
                          Protected Admin
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              openEditStaff(person)
                            }
                            disabled={busy}
                            className="flex items-center gap-2 rounded-lg border border-[#D8CABC] px-4 py-3 text-sm font-semibold hover:bg-[#F4EDE3] disabled:opacity-50"
                          >
                            <Pencil size={16} />
                            Edit Details
                          </button>

                          <select
                            aria-label={`Role for ${person.name}`}
                            value={person.role}
                            onChange={(event) =>
                              void updateStaffRole(
                                person,
                                event.target.value as ManagedRole
                              )
                            }
                            disabled={busy}
                            className="rounded-lg border border-[#D8CABC] bg-white px-4 py-3 text-sm disabled:opacity-50"
                          >
                            <option value="menu_editor">
                              Menu Editor
                            </option>

                            <option value="waiter">
                              Waiter
                            </option>
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              void changeStaffStatus(
                                person,
                                suspended
                                  ? "reactivate"
                                  : "suspend"
                              )
                            }
                            disabled={busy}
                            className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold disabled:opacity-50 ${
                              suspended
                                ? "border-green-200 text-green-700 hover:bg-green-50"
                                : "border-red-200 text-red-700 hover:bg-red-50"
                            }`}
                          >
                            {working ? (
                              <Loader2
                                size={17}
                                className="animate-spin"
                              />
                            ) : suspended ? (
                              <RotateCcw size={17} />
                            ) : (
                              <Ban size={17} />
                            )}

                            {suspended
                              ? "Reactivate"
                              : "Suspend"}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ROLE PERMISSIONS */}

        <section className="mt-9 rounded-2xl border border-[#E6D8CB] bg-[#FFFCF8] p-7">
          <h2 className="font-serif text-2xl">
            Role Permissions
          </h2>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="rounded-xl bg-[#F4EDE3] p-5">
              <Crown
                size={22}
                className="text-[#B96B4B]"
              />

              <h3 className="mt-3 font-bold">
                Main Admin
              </h3>

              <p className="mt-3 text-xs leading-6 text-[#80756D]">
                Full access to menus, orders,
                reservations, tables, settings,
                and staff management.
              </p>
            </div>

            <div className="rounded-xl bg-[#F4EDE3] p-5">
              <ChefHat
                size={22}
                className="text-[#B96B4B]"
              />

              <h3 className="mt-3 font-bold">
                Menu Editor
              </h3>

              <p className="mt-3 text-xs leading-6 text-[#80756D]">
                Can create and edit authorised menu
                content. Cannot change prices,
                publish dishes, or manage accounts.
              </p>
            </div>

            <div className="rounded-xl bg-[#F4EDE3] p-5">
              <UtensilsCrossed
                size={22}
                className="text-[#B96B4B]"
              />

              <h3 className="mt-3 font-bold">
                Waiter
              </h3>

              <p className="mt-3 text-xs leading-6 text-[#80756D]">
                Can view restaurant orders and mark
                eligible preparing orders as completed.
                Cannot manage menu prices or staff.
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-start gap-3 text-sm text-[#80756D]">
            <ShieldCheck
              size={20}
              className="shrink-0 text-[#B96B4B]"
            />

            <p className="leading-7">
              Staff permissions must be enforced by
              server-side APIs. Suspending employees
              revokes their current sessions and
              prevents further sign-ins.
            </p>
          </div>
        </section>
      </div>

      {/* EDIT STAFF POPUP */}

      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-staff-title"
            className="w-full max-w-lg rounded-2xl bg-[#FFFCF8] p-7 shadow-2xl sm:p-9"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                  Staff Management
                </p>

                <h2
                  id="edit-staff-title"
                  className="mt-3 font-serif text-3xl text-[#211A17]"
                >
                  Edit Staff Details
                </h2>
              </div>

              <button
                type="button"
                onClick={closeEditStaff}
                disabled={busy}
                aria-label="Close edit staff form"
                className="rounded-lg p-2 text-[#80756D] hover:bg-[#F4EDE3] disabled:opacity-50"
              >
                <X size={22} />
              </button>
            </div>

            <p className="mt-4 break-all text-sm text-[#80756D]">
              {editingStaff.email}
            </p>

            <form
              onSubmit={saveStaffDetails}
              className="mt-8"
            >
              <label
                htmlFor="edit-staff-name"
                className="mb-2 block text-sm font-semibold"
              >
                Employee Name
              </label>

              <input
                id="edit-staff-name"
                type="text"
                required
                autoFocus
                minLength={2}
                maxLength={100}
                value={editingName}
                onChange={(event) =>
                  setEditingName(event.target.value)
                }
                disabled={busy}
                className={inputClass}
              />

              <p className="mt-3 text-xs leading-6 text-[#80756D]">
                This updates the employee's display
                name only. Their email address,
                password and role remain unchanged.
              </p>

              <div className="mt-8 flex flex-wrap justify-end gap-3 border-t border-[#E6D8CB] pt-6">
                <button
                  type="button"
                  onClick={closeEditStaff}
                  disabled={busy}
                  className="rounded-lg border border-[#D8CABC] px-5 py-3 text-sm font-semibold disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    busy ||
                    editingName.trim().length < 2
                  }
                  className="flex items-center gap-2 rounded-lg bg-[#B96B4B] px-5 py-3 text-sm font-bold text-white hover:bg-[#A65B3C] disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2
                      size={18}
                      className="animate-spin"
                    />
                  ) : (
                    <Save size={18} />
                  )}

                  {busy
                    ? "Saving..."
                    : "Save Changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}