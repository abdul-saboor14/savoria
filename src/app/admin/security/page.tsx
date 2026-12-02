"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  UserCog,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";
import LogoutButton from "@/components/LogoutButton";

type StaffMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  banned: boolean | null;
};

const inputStyle =
  "w-full rounded-xl border border-[#D8C9BA] " +
  "bg-white px-4 py-3.5 text-sm text-[#211A17] " +
  "outline-none focus:border-[#B96B4B] " +
  "focus:ring-2 focus:ring-[#B96B4B]/20";

async function readResponse(response: Response) {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.error || "Request failed. Please try again."
    );
  }

  return data;
}

function getError(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong.";
}

export default function AdminSecurityPage() {
  const router = useRouter();

  const { data: session, isPending } =
    authClient.useSession();

  const role = session?.user.role ?? "user";
  const isAdmin = Boolean(session) && role === "admin";

  const [currentPassword, setCurrentPassword] =
    useState("");
  const [newAdminPassword, setNewAdminPassword] =
    useState("");
  const [confirmAdminPassword, setConfirmAdminPassword] =
    useState("");

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [selectedStaffId, setSelectedStaffId] =
    useState("");
  const [newStaffPassword, setNewStaffPassword] =
    useState("");
  const [confirmStaffPassword, setConfirmStaffPassword] =
    useState("");

  const [showAdminPasswords, setShowAdminPasswords] =
    useState(false);
  const [showStaffPasswords, setShowStaffPasswords] =
    useState(false);

  const [loadingStaff, setLoadingStaff] = useState(true);
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);

  const [adminError, setAdminError] = useState("");
  const [adminNotice, setAdminNotice] = useState("");
  const [staffError, setStaffError] = useState("");
  const [staffNotice, setStaffNotice] = useState("");

  const loadStaff = useCallback(async () => {
    setLoadingStaff(true);
    setStaffError("");

    try {
      const response = await fetch("/api/staff", {
        credentials: "same-origin",
        cache: "no-store",
      });

      const data = await readResponse(response);

      if (!Array.isArray(data.staff)) {
        throw new Error("Invalid staff directory.");
      }

      const members = (data.staff as StaffMember[]).filter(
        (person) =>
          person.role === "menu_editor" ||
          person.role === "waiter"
      );

      setStaff(members);

      setSelectedStaffId((previous) =>
        members.some((member) => member.id === previous)
          ? previous
          : ""
      );
    } catch (error) {
      setStaffError(getError(error));
    } finally {
      setLoadingStaff(false);
    }
  }, []);

  useEffect(() => {
    if (isPending) return;

    if (!session) {
      router.replace("/admin/login");
      return;
    }

    if (!isAdmin) {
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
  }, [isPending, session, isAdmin, role, router, loadStaff]);

  const selectedStaff = staff.find(
    (person) => person.id === selectedStaffId
  );

  async function changeAdminPassword(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (savingAdmin) return;

    setAdminError("");
    setAdminNotice("");

    if (newAdminPassword.length < 12) {
      setAdminError(
        "New password must contain at least 12 characters."
      );
      return;
    }

    if (newAdminPassword !== confirmAdminPassword) {
      setAdminError("New passwords do not match.");
      return;
    }

    if (currentPassword === newAdminPassword) {
      setAdminError(
        "Your new password must be different."
      );
      return;
    }

    setSavingAdmin(true);

    try {
      const response = await fetch(
        "/api/admin/security/password",
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            currentPassword,
            newPassword: newAdminPassword,
          }),
        }
      );

      const data = await readResponse(response);

      setCurrentPassword("");
      setNewAdminPassword("");
      setConfirmAdminPassword("");

      setAdminNotice(
        data.message ||
          "Administrator password changed successfully."
      );
    } catch (error) {
      setAdminError(getError(error));
    } finally {
      setSavingAdmin(false);
    }
  }

  async function resetStaffPassword(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (savingStaff) return;

    setStaffError("");
    setStaffNotice("");

    if (!selectedStaff) {
      setStaffError("Select a staff account first.");
      return;
    }

    if (selectedStaff.banned === true) {
      setStaffError(
        "Reactivate this staff account before resetting its password."
      );
      return;
    }

    if (newStaffPassword.length < 12) {
      setStaffError(
        "Password must contain at least 12 characters."
      );
      return;
    }

    if (newStaffPassword !== confirmStaffPassword) {
      setStaffError("New passwords do not match.");
      return;
    }

    const confirmed = window.confirm(
      `Reset the password for ${selectedStaff.name}?\n\nTheir existing sessions will be revoked.`
    );

    if (!confirmed) return;

    setSavingStaff(true);

    try {
      const response = await fetch(
        "/api/admin/security/password",
        {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: selectedStaff.id,
            newPassword: newStaffPassword,
          }),
        }
      );

      const data = await readResponse(response);

      setNewStaffPassword("");
      setConfirmStaffPassword("");

      setStaffNotice(
        data.message ||
          "Staff password reset successfully."
      );
    } catch (error) {
      setStaffError(getError(error));
    } finally {
      setSavingStaff(false);
    }
  }

  if (isPending || !session || !isAdmin) {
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
      <header className="bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-6">
          <Link href="/" className="font-serif text-3xl">
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/admin"
              className="flex items-center gap-2 text-sm text-[#E6D5C9] hover:text-white"
            >
              <ArrowLeft size={17} />
              Dashboard
            </Link>

            <LogoutButton redirectTo="/admin/login" />
          </div>
        </div>
      </header>

      <section className="bg-[#30231E] px-6 py-14 text-white">
        <div className="mx-auto max-w-6xl">
          <div className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.2em] text-[#D99B74]">
            <ShieldCheck size={18} />
            Main Administrator Only
          </div>

          <h1 className="font-serif text-5xl md:text-6xl">
            Security{" "}
            <em className="text-[#D99B74]">
              & Passwords.
            </em>
          </h1>

          <p className="mt-6 max-w-2xl text-sm leading-8 text-[#E8DCD3]">
            Manage your administrator password and issue
            new passwords to authorised employees.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl items-start gap-8 px-5 py-12 lg:grid-cols-2">
        {/* ADMIN PASSWORD */}

        <section className="rounded-2xl border border-[#E6D8CB] bg-[#FFFCF8] p-7 md:p-9">
          <div className="flex items-center gap-3 text-[#B96B4B]">
            <LockKeyhole size={27} />
            <span className="text-xs font-bold uppercase tracking-wider">
              Administrator Security
            </span>
          </div>

          <h2 className="mt-5 font-serif text-3xl">
            Change My Password
          </h2>

          <p className="mt-3 text-sm leading-7 text-[#80756D]">
            Enter your existing password before choosing
            a new one.
          </p>

          {adminError && (
            <p
              role="alert"
              className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700"
            >
              {adminError}
            </p>
          )}

          {adminNotice && (
            <p
              role="status"
              className="mt-6 flex items-start gap-2 rounded-lg bg-green-50 p-4 text-sm text-green-800"
            >
              <CheckCircle2 size={18} />
              {adminNotice}
            </p>
          )}

          <form
            onSubmit={changeAdminPassword}
            className="mt-8 space-y-5"
          >
            <div>
              <label
                htmlFor="current-admin-password"
                className="mb-2 block text-sm font-semibold"
              >
                Current Password
              </label>

              <input
                id="current-admin-password"
                type={showAdminPasswords ? "text" : "password"}
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(event) =>
                  setCurrentPassword(event.target.value)
                }
                disabled={savingAdmin}
                className={inputStyle}
              />
            </div>

            <div>
              <label
                htmlFor="new-admin-password"
                className="mb-2 block text-sm font-semibold"
              >
                New Password
              </label>

              <input
                id="new-admin-password"
                type={showAdminPasswords ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={newAdminPassword}
                onChange={(event) =>
                  setNewAdminPassword(event.target.value)
                }
                disabled={savingAdmin}
                className={inputStyle}
              />
            </div>

            <div>
              <label
                htmlFor="confirm-admin-password"
                className="mb-2 block text-sm font-semibold"
              >
                Confirm New Password
              </label>

              <input
                id="confirm-admin-password"
                type={showAdminPasswords ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={12}
                value={confirmAdminPassword}
                onChange={(event) =>
                  setConfirmAdminPassword(event.target.value)
                }
                disabled={savingAdmin}
                className={inputStyle}
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setShowAdminPasswords((value) => !value)
              }
              className="flex items-center gap-2 text-xs font-semibold text-[#B96B4B]"
            >
              {showAdminPasswords ? (
                <EyeOff size={17} />
              ) : (
                <Eye size={17} />
              )}
              {showAdminPasswords
                ? "Hide Passwords"
                : "Show Passwords"}
            </button>

            <button
              type="submit"
              disabled={savingAdmin}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#B96B4B] px-5 py-4 text-sm font-bold text-white hover:bg-[#A65B3C] disabled:opacity-50"
            >
              {savingAdmin ? (
                <Loader2
                  size={19}
                  className="animate-spin"
                />
              ) : (
                <KeyRound size={19} />
              )}
              {savingAdmin
                ? "Updating Password..."
                : "Change My Password"}
            </button>
          </form>
        </section>

        {/* STAFF PASSWORD */}

        <section className="rounded-2xl border border-[#E6D8CB] bg-[#FFFCF8] p-7 md:p-9">
          <div className="flex items-center gap-3 text-[#B96B4B]">
            <UserCog size={27} />
            <span className="text-xs font-bold uppercase tracking-wider">
              Employee Security
            </span>
          </div>

          <h2 className="mt-5 font-serif text-3xl">
            Reset Staff Password
          </h2>

          <p className="mt-3 text-sm leading-7 text-[#80756D]">
            Assign a replacement password to an employee.
            Existing staff sessions will be revoked.
          </p>

          {staffError && (
            <p
              role="alert"
              className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700"
            >
              {staffError}
            </p>
          )}

          {staffNotice && (
            <p
              role="status"
              className="mt-6 flex items-start gap-2 rounded-lg bg-green-50 p-4 text-sm text-green-800"
            >
              <CheckCircle2 size={18} />
              {staffNotice}
            </p>
          )}

          <form
            onSubmit={resetStaffPassword}
            className="mt-8 space-y-5"
          >
            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <label
                  htmlFor="staff-account"
                  className="text-sm font-semibold"
                >
                  Select Employee
                </label>

                <button
                  type="button"
                  onClick={() => void loadStaff()}
                  disabled={loadingStaff || savingStaff}
                  className="flex items-center gap-1 text-xs font-semibold text-[#B96B4B] disabled:opacity-50"
                >
                  <RefreshCw
                    size={15}
                    className={
                      loadingStaff ? "animate-spin" : ""
                    }
                  />
                  Refresh
                </button>
              </div>

              <select
                id="staff-account"
                required
                value={selectedStaffId}
                onChange={(event) => {
                  setSelectedStaffId(event.target.value);
                  setStaffError("");
                  setStaffNotice("");
                }}
                disabled={loadingStaff || savingStaff}
                className={inputStyle}
              >
                <option value="">
                  {loadingStaff
                    ? "Loading employees..."
                    : "Choose a staff member"}
                </option>

                {staff.map((person) => (
                  <option
                    key={person.id}
                    value={person.id}
                    disabled={person.banned === true}
                  >
                    {person.name} — {person.email}
                    {person.banned === true
                      ? " (Suspended)"
                      : ""}
                  </option>
                ))}
              </select>
            </div>

            {selectedStaff && (
              <div className="rounded-lg border border-[#E6D8CB] bg-[#F4EDE3] p-4 text-xs text-[#655A53]">
                <p>
                  <strong>Role:</strong>{" "}
                  {selectedStaff.role === "menu_editor"
                    ? "Menu Editor"
                    : "Waiter"}
                </p>

                <p className="mt-2">
                  <strong>Status:</strong>{" "}
                  {selectedStaff.banned
                    ? "Suspended"
                    : "Active"}
                </p>
              </div>
            )}

            <div>
              <label
                htmlFor="new-staff-password"
                className="mb-2 block text-sm font-semibold"
              >
                New Staff Password
              </label>

              <input
                id="new-staff-password"
                type={showStaffPasswords ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={newStaffPassword}
                onChange={(event) =>
                  setNewStaffPassword(event.target.value)
                }
                disabled={savingStaff}
                className={inputStyle}
              />
            </div>

            <div>
              <label
                htmlFor="confirm-staff-password"
                className="mb-2 block text-sm font-semibold"
              >
                Confirm Staff Password
              </label>

              <input
                id="confirm-staff-password"
                type={showStaffPasswords ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={12}
                value={confirmStaffPassword}
                onChange={(event) =>
                  setConfirmStaffPassword(event.target.value)
                }
                disabled={savingStaff}
                className={inputStyle}
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setShowStaffPasswords((value) => !value)
              }
              className="flex items-center gap-2 text-xs font-semibold text-[#B96B4B]"
            >
              {showStaffPasswords ? (
                <EyeOff size={17} />
              ) : (
                <Eye size={17} />
              )}
              {showStaffPasswords
                ? "Hide Passwords"
                : "Show Passwords"}
            </button>

            <button
              type="submit"
              disabled={
                savingStaff ||
                loadingStaff ||
                !selectedStaff ||
                selectedStaff.banned === true
              }
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#211A17] px-5 py-4 text-sm font-bold text-white hover:bg-[#3A2B24] disabled:opacity-50"
            >
              {savingStaff ? (
                <Loader2
                  size={19}
                  className="animate-spin"
                />
              ) : (
                <KeyRound size={19} />
              )}
              {savingStaff
                ? "Resetting Password..."
                : "Reset Staff Password"}
            </button>
          </form>
        </section>

        <div className="lg:col-span-2">
          <p className="text-sm leading-7 text-[#80756D]">
            Passwords are processed by Better Auth and are
            never displayed after submission. Share new
            staff credentials privately. Staff password-change
            restrictions still require server-level
            enforcement before production deployment.
          </p>
        </div>
      </div>
    </main>
  );
}