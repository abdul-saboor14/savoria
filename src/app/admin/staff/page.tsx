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
  CheckCircle2,
  ChefHat,
  Clock3,
  Crown,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCog,
  UserRound,
  Users,
  UtensilsCrossed,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type StaffRole = "admin" | "menu_editor" | "waiter";

type AssignableRole = "user" | "menu_editor" | "waiter";

type StaffMember = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  email_verified: boolean;
  created_at: string;
};

type StaffStatistics = {
  total: number;
  admins: number;
  editors: number;
  waiters: number;
};

const ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Main Admin",
  menu_editor: "Menu Editor",
  waiter: "Waiter",
};

function errorMessage(error: unknown): string {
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

function formatDate(value: string) {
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

function roleBadge(role: StaffRole) {
  if (role === "admin") {
    return "border-[#D9B985] bg-[#FBF0DC] text-[#8A5A23]";
  }

  if (role === "menu_editor") {
    return "border-blue-200 bg-blue-50 text-blue-800";
  }

  return "border-green-200 bg-green-50 text-green-800";
}

function roleIcon(role: StaffRole) {
  if (role === "admin") return <Crown size={18} />;

  if (role === "menu_editor") {
    return <ChefHat size={18} />;
  }

  return <UtensilsCrossed size={18} />;
}

export default function AdminStaffPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const isAdmin =
    Boolean(session) && session?.user.role === "admin";

  const [staff, setStaff] = useState<StaffMember[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [email, setEmail] = useState("");
  const [selectedRole, setSelectedRole] =
    useState<AssignableRole>("menu_editor");

  const [editingEmail, setEditingEmail] = useState<
    string | null
  >(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/staff", {
        credentials: "same-origin",
        cache: "no-store",
      });

      const data = await parseResponse(response);

      if (!Array.isArray(data.staff)) {
        throw new Error("Invalid staff API response.");
      }

      setStaff(data.staff);
    } catch (err) {
      setError(errorMessage(err));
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
      const role = session.user.role;

      router.replace(
        role === "menu_editor"
          ? "/editor"
          : role === "waiter"
          ? "/waiter"
          : "/account/dashboard"
      );

      return;
    }

    void loadStaff();
  }, [
    sessionLoading,
    session,
    isAdmin,
    router,
    loadStaff,
  ]);

  const statistics = useMemo<StaffStatistics>(() => {
    return {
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
    };
  }, [staff]);

  async function updateStaffRole(
    accountEmail: string,
    role: AssignableRole
  ) {
    if (saving) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/staff", {
        method: "PATCH",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: accountEmail,
          role,
        }),
      });

      const data = await parseResponse(response);

      setNotice(
        data.message || "Staff role updated successfully."
      );

      await loadStaff();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignRole(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setError("Please enter a registered account email.");
      return;
    }

    await updateStaffRole(cleanEmail, selectedRole);

    setEmail("");
  }

  async function handleRemoveStaff(person: StaffMember) {
    if (saving || person.role === "admin") return;

    const confirmed = window.confirm(
      `Remove ${person.name}'s staff access?\n\nTheir account will become a Customer account. They will need to sign in again.`
    );

    if (!confirmed) return;

    await updateStaffRole(person.email, "user");
  }

  async function handleChangeRole(
    person: StaffMember,
    nextRole: "menu_editor" | "waiter"
  ) {
    if (saving || person.role === "admin") return;

    if (person.role === nextRole) return;

    const confirmed = window.confirm(
      `Change ${person.name}'s role from ${
        ROLE_LABELS[person.role]
      } to ${ROLE_LABELS[nextRole]}?\n\nTheir active sessions will be revoked.`
    );

    if (!confirmed) return;

    setEditingEmail(person.email);

    try {
      await updateStaffRole(person.email, nextRole);
    } finally {
      setEditingEmail(null);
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
              className="flex items-center gap-2 text-[#E6D5C9] hover:text-white"
            >
              <ArrowLeft size={17} />
              Dashboard
            </Link>

            <Link
              href="/admin/menu"
              className="text-[#E6D5C9] hover:text-white"
            >
              Menu
            </Link>

            <Link
              href="/admin/orders"
              className="text-[#E6D5C9] hover:text-white"
            >
              Orders
            </Link>

            <Link
              href="/admin/settings"
              className="text-[#E6D5C9] hover:text-white"
            >
              Settings
            </Link>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="bg-[#30231E] px-6 py-16 text-white">
        <div className="mx-auto max-w-7xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            Savoria Administration
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Staff{" "}
            <em className="text-[#D99B74]">Management.</em>
          </h1>

          <p className="mt-6 max-w-2xl text-sm leading-8 text-[#E8DCD3]">
            Manage your restaurant team, assign staff roles,
            and control access to Savoria's operations.
          </p>

          <div className="mt-7 flex items-center gap-3 text-xs text-[#D8BAA5]">
            <ShieldCheck size={19} />
            Main Administrator Access Only
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        {error && (
          <div
            role="alert"
            className="mb-7 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle size={21} className="shrink-0" />

            <p className="flex-1">{error}</p>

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
            className="mb-7 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2 size={21} className="shrink-0" />

            <p className="flex-1">{notice}</p>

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

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Staff"
            value={statistics.total}
            icon={<Users size={23} />}
          />

          <StatCard
            label="Main Admins"
            value={statistics.admins}
            icon={<Crown size={23} />}
          />

          <StatCard
            label="Menu Editors"
            value={statistics.editors}
            icon={<ChefHat size={23} />}
          />

          <StatCard
            label="Waiters"
            value={statistics.waiters}
            icon={<UtensilsCrossed size={23} />}
          />
        </div>

        <div className="mt-10 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_350px]">
          {/* STAFF LIST */}

          <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9DED3] p-7">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B96B4B]">
                  Restaurant Team
                </p>

                <h2 className="mt-3 font-serif text-3xl">
                  Staff Accounts
                </h2>

                <p className="mt-3 text-sm text-[#80756D]">
                  Manage existing team members.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadStaff()}
                disabled={loading || saving}
                className="inline-flex items-center gap-2 rounded-xl border border-[#D8C9BA] px-4 py-3 text-sm font-semibold disabled:opacity-50"
              >
                <RefreshCw
                  size={17}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh
              </button>
            </div>

            {loading ? (
              <div className="flex min-h-64 items-center justify-center gap-3">
                <Loader2
                  size={24}
                  className="animate-spin text-[#B96B4B]"
                />
                Loading staff...
              </div>
            ) : staff.length === 0 ? (
              <div className="p-14 text-center">
                <Users
                  size={44}
                  className="mx-auto text-[#B96B4B]"
                />

                <h3 className="mt-5 font-serif text-2xl">
                  No Staff Accounts Found
                </h3>

                <p className="mt-3 text-sm text-[#80756D]">
                  Assign a staff role using the form.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E9DED3]">
                {staff.map((person) => {
                  const protectedAccount =
                    person.role === "admin";

                  const isUpdating =
                    editingEmail === person.email;

                  return (
                    <article
                      key={person.id}
                      className="p-6 md:p-7"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-5">
                        <div className="flex min-w-0 items-start gap-4">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F2E3D7] text-[#B96B4B]">
                            <UserRound size={24} />
                          </div>

                          <div className="min-w-0">
                            <h3 className="break-words font-serif text-xl">
                              {person.name}
                            </h3>

                            <p className="mt-2 flex items-center gap-2 break-all text-sm text-[#80756D]">
                              <Mail
                                size={15}
                                className="shrink-0"
                              />
                              {person.email}
                            </p>

                            <p className="mt-3 text-xs text-[#93867B]">
                              Joined {formatDate(person.created_at)}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold ${roleBadge(
                            person.role
                          )}`}
                        >
                          {roleIcon(person.role)}
                          {ROLE_LABELS[person.role]}
                        </span>
                      </div>

                      {protectedAccount ? (
                        <div className="mt-5 flex items-center gap-2 rounded-lg bg-[#F4EDE3] p-4 text-xs text-[#655A53]">
                          <ShieldCheck
                            size={17}
                            className="shrink-0 text-[#B96B4B]"
                          />
                          Protected administrator account
                        </div>
                      ) : (
                        <div className="mt-6 flex flex-wrap items-center gap-3">
                          <label className="text-xs font-bold text-[#655A53]">
                            Change Role
                            <select
                              value={person.role}
                              disabled={saving}
                              onChange={(event) =>
                                void handleChangeRole(
                                  person,
                                  event.target.value as
                                    | "menu_editor"
                                    | "waiter"
                                )
                              }
                              className="mt-2 block w-full rounded-lg border border-[#D8C9BA] bg-white px-4 py-3 text-sm text-[#211A17] disabled:opacity-50"
                            >
                              <option value="menu_editor">
                                Menu Editor
                              </option>

                              <option value="waiter">
                                Waiter
                              </option>
                            </select>
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              void handleRemoveStaff(person)
                            }
                            disabled={saving}
                            className="mt-5 rounded-lg border border-red-200 px-5 py-3 text-xs font-bold text-red-700 disabled:opacity-50"
                          >
                            {isUpdating
                              ? "Updating..."
                              : "Remove Staff Access"}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* ASSIGN ROLE FORM */}

          <aside className="space-y-6 lg:sticky lg:top-6">
            <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
              <div className="bg-[#211A17] p-7 text-white">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D99B74]">
                  Staff Role Assignment
                </p>

                <h2 className="mt-3 font-serif text-3xl">
                  Assign Staff
                </h2>
              </div>

              <form
                onSubmit={(event) =>
                  void handleAssignRole(event)
                }
                className="space-y-6 p-7"
              >
                <div>
                  <label
                    htmlFor="staff-email"
                    className="mb-3 block text-sm font-bold"
                  >
                    Registered Email Address
                  </label>

                  <input
                    id="staff-email"
                    type="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(event) =>
                      setEmail(event.target.value)
                    }
                    disabled={saving}
                    placeholder="staff@example.com"
                    className="w-full rounded-xl border border-[#D8C9BA] bg-white px-4 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  />

                  <p className="mt-3 text-xs leading-6 text-[#80756D]">
                    The person must already have a Savoria account.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="staff-role"
                    className="mb-3 block text-sm font-bold"
                  >
                    Assign Role
                  </label>

                  <select
                    id="staff-role"
                    value={selectedRole}
                    disabled={saving}
                    onChange={(event) =>
                      setSelectedRole(
                        event.target.value as AssignableRole
                      )
                    }
                    className="w-full rounded-xl border border-[#D8C9BA] bg-white px-4 py-4 text-sm outline-none focus:border-[#B96B4B]"
                  >
                    <option value="menu_editor">
                      Menu Editor
                    </option>

                    <option value="waiter">
                      Waiter
                    </option>

                    <option value="user">
                      Customer — Remove Staff Access
                    </option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={saving || !email.trim()}
                  className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#B96B4B] px-5 py-4 text-sm font-bold text-white disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Loader2
                        size={19}
                        className="animate-spin"
                      />
                      Updating...
                    </>
                  ) : (
                    <>
                      <UserCog size={19} />
                      Update Account Role
                    </>
                  )}
                </button>
              </form>
            </section>

            <section className="rounded-2xl bg-[#211A17] p-7 text-white">
              <ShieldCheck
                size={29}
                className="text-[#D99B74]"
              />

              <h3 className="mt-5 font-serif text-2xl">
                Protected Access
              </h3>

              <p className="mt-4 text-xs leading-7 text-[#C6B5A9]">
                Only Main Administrators can assign staff roles.
                Administrator accounts are protected, and
                staff sessions are revoked after a role change.
              </p>
            </section>

            <section className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-7">
              <h3 className="font-serif text-2xl">
                Role Permissions
              </h3>

              <div className="mt-6 space-y-5">
                <RoleDescription
                  icon={<Crown size={19} />}
                  title="Main Admin"
                  description="Full restaurant management and staff administration."
                />

                <RoleDescription
                  icon={<ChefHat size={19} />}
                  title="Menu Editor"
                  description="Manage dishes without changing prices or publishing settings."
                />

                <RoleDescription
                  icon={<UtensilsCrossed size={19} />}
                  title="Waiter"
                  description="View restaurant orders and mark preparing orders completed."
                />

                <RoleDescription
                  icon={<UserRound size={19} />}
                  title="Customer"
                  description="Make reservations and place food preorders."
                />
              </div>
            </section>
          </aside>
        </div>

        <div className="mt-12 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowLeft size={18} />
            Back to Admin Dashboard
          </Link>
        </div>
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
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wider text-[#93867B]">
          {label}
        </p>

        <span className="text-[#B96B4B]">{icon}</span>
      </div>

      <p className="mt-6 font-serif text-4xl">{value}</p>
    </div>
  );
}

function RoleDescription({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F2E3D7] text-[#B96B4B]">
        {icon}
      </div>

      <div>
        <p className="text-sm font-bold">{title}</p>

        <p className="mt-2 text-xs leading-6 text-[#80756D]">
          {description}
        </p>
      </div>
    </div>
  );
}