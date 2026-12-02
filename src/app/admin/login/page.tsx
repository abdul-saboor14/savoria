"use client";

import {
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  Users,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type LoginMode = "admin" | "staff";
type StaffRole = "menu_editor" | "waiter";

function isStaffRole(role: unknown): role is StaffRole {
  return role === "menu_editor" || role === "waiter";
}

export default function ManagementLoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialMode: LoginMode =
    searchParams.get("tab") === "staff"
      ? "staff"
      : "admin";

  const [mode, setMode] = useState<LoginMode>(initialMode);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function switchMode(nextMode: LoginMode) {
    if (loading) return;

    setMode(nextMode);
    setPassword("");
    setShowPassword(false);
    setError("");

    router.replace(
      nextMode === "staff"
        ? "/admin/login?tab=staff"
        : "/admin/login",
      { scroll: false }
    );
  }

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });

      if (result.error) {
        setError(
          result.error.message ||
            "Invalid email address or password."
        );
        return;
      }

      const sessionResult = await authClient.getSession();

      if (
        sessionResult.error ||
        !sessionResult.data
      ) {
        setError(
          "Unable to verify your account. Please try again."
        );
        return;
      }

      const role = sessionResult.data.user.role;

      // Main Administrator login:
      // only the admin role is accepted.

      if (mode === "admin" && role === "admin") {
        router.replace("/admin");
        router.refresh();
        return;
      }

      // Staff login:
      // menu editors and waiters are sent to
      // their own restricted dashboards.

      if (mode === "staff" && isStaffRole(role)) {
        router.replace(
          role === "menu_editor"
            ? "/editor"
            : "/waiter"
        );

        router.refresh();
        return;
      }

      // The account was authenticated but its role
      // does not match the selected login mode.
      //
      // End the newly authenticated session so
      // credentials alone cannot grant staff access.

      const signOutResult = await authClient.signOut();

      if (signOutResult.error) {
        setError(
          "The selected login portal does not match this account. Please sign out before trying again."
        );
        return;
      }

      if (role === "user") {
        setError(
          "Customer accounts cannot use this portal. Please use Customer Sign In."
        );
        return;
      }

      if (mode === "admin") {
        setError(
          "This portal is reserved for the Main Administrator. Staff members must use the Staff tab."
        );
      } else {
        setError(
          "This portal is reserved for Menu Editors and Waiters. The Main Administrator must use the Admin tab."
        );
      }
    } catch {
      setError(
        "Unable to sign in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const isAdminMode = mode === "admin";

  const inputClass =
    "w-full rounded-lg border border-[#D8CABC] " +
    "bg-[#FFFCF7] px-4 py-4 text-sm text-[#211A17] " +
    "outline-none transition focus:border-[#B96B4B] " +
    "focus:ring-2 focus:ring-[#B96B4B]/20 " +
    "disabled:opacity-60";

  return (
    <main className="min-h-screen bg-[#F4EDE3] text-[#211A17]">
      <div className="grid min-h-screen lg:grid-cols-2">

        {/* LEFT — BRANDING */}

        <section
          className="relative hidden min-h-screen flex-col justify-between bg-[#211A17] p-12 text-white lg:flex xl:p-16"
          style={{
            backgroundImage:
              "linear-gradient(180deg,rgba(22,15,12,.55),rgba(22,15,12,.9)),url('https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1400&q=85')",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <Link
            href="/"
            className="font-serif text-4xl font-bold"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <div className="max-w-xl">
            <p className="mb-6 text-xs font-semibold uppercase tracking-[0.3em] text-[#E7B596]">
              Private Management Portal
            </p>

            <h1 className="font-serif text-5xl leading-tight xl:text-7xl">
              Excellence
              <br />
              begins
              <br />
              <em className="text-[#D99B74]">
                behind the scenes.
              </em>
            </h1>

            <p className="mt-8 max-w-md text-sm leading-8 text-[#E0CFC4]">
              Welcome to the Savoria management suite.
              Every memorable dining experience
              starts with a dedicated team.
            </p>
          </div>

          <div className="flex items-center gap-3 border-t border-white/20 pt-6 text-xs tracking-widest text-[#D5C5BA]">
            <ShieldCheck
              size={18}
              className="text-[#D99B74]"
            />
            AUTHORISED PERSONNEL ONLY
          </div>
        </section>

        {/* RIGHT — AUTHENTICATION */}

        <section className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-10">
          <div className="w-full max-w-[440px]">

            <Link
              href="/"
              className="mb-9 inline-flex items-center gap-2 text-sm text-[#80756D] transition hover:text-[#B96B4B]"
            >
              <ArrowLeft size={17} />
              Back to Savoria
            </Link>

            <div className="mb-8 flex h-14 w-14 items-center justify-center rounded-xl bg-[#E8D7C9] text-[#B96B4B]">
              {isAdminMode ? (
                <ShieldCheck size={28} />
              ) : (
                <Users size={28} />
              )}
            </div>

            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.3em] text-[#B96B4B]">
              Savoria Management
            </p>

            <h1 className="font-serif text-4xl sm:text-5xl">
              {isAdminMode
                ? "Admin Sign In"
                : "Staff Sign In"}
            </h1>

            <p className="mt-4 text-sm leading-7 text-[#80756D]">
              {isAdminMode
                ? "Sign in to manage restaurant operations, accounts, menus, and reservations."
                : "Sign in with your administrator-provided staff credentials."}
            </p>

            {/* LOGIN TABS */}

            <div
              role="tablist"
              aria-label="Management login type"
              className="mt-8 grid grid-cols-2 gap-2 rounded-xl border border-[#E1D4C7] bg-[#EDE1D5] p-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={isAdminMode}
                onClick={() => switchMode("admin")}
                disabled={loading}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-3.5 text-sm font-bold transition ${
                  isAdminMode
                    ? "bg-[#211A17] text-white shadow-sm"
                    : "text-[#80756D] hover:bg-white/60"
                }`}
              >
                <ShieldCheck size={18} />
                Main Admin
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={!isAdminMode}
                onClick={() => switchMode("staff")}
                disabled={loading}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-3.5 text-sm font-bold transition ${
                  !isAdminMode
                    ? "bg-[#211A17] text-white shadow-sm"
                    : "text-[#80756D] hover:bg-white/60"
                }`}
              >
                <Users size={18} />
                Staff
              </button>
            </div>

            {/* LOGIN FORM */}

            <form
              onSubmit={handleLogin}
              className="mt-8"
            >
              <div className="mb-6">
                <label
                  htmlFor="management-email"
                  className="mb-3 block text-sm font-semibold"
                >
                  Email Address
                </label>

                <input
                  id="management-email"
                  type="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder={
                    isAdminMode
                      ? "Administrator email"
                      : "Staff email"
                  }
                  autoComplete="email"
                  maxLength={254}
                  required
                  disabled={loading}
                  className={inputClass}
                />
              </div>

              <div className="mb-7">
                <label
                  htmlFor="management-password"
                  className="mb-3 block text-sm font-semibold"
                >
                  Password
                </label>

                <div className="relative">
                  <input
                    id="management-password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    value={password}
                    onChange={(event) =>
                      setPassword(event.target.value)
                    }
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    disabled={loading}
                    className={`${inputClass} pr-14`}
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(
                        (current) => !current
                      )
                    }
                    disabled={loading}
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#B96B4B] disabled:opacity-50"
                  >
                    {showPassword ? (
                      <EyeOff size={20} />
                    ) : (
                      <Eye size={20} />
                    )}
                  </button>
                </div>
              </div>

              {/* ERRORS */}

              {error && (
                <div
                  role="alert"
                  className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700"
                >
                  {error}
                </div>
              )}

              {/* SUBMIT */}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2
                      size={19}
                      className="animate-spin"
                    />
                    Verifying Credentials...
                  </>
                ) : (
                  <>
                    {isAdminMode
                      ? "Access Admin Dashboard"
                      : "Access Staff Dashboard"}
                    <ArrowRight size={19} />
                  </>
                )}
              </button>
            </form>

            {/* ACCESS INFORMATION */}

            <div className="mt-9 flex items-start gap-3 rounded-xl border border-[#E1D4C7] bg-[#EFE4D8] p-5">
              <LockKeyhole
                size={22}
                className="shrink-0 text-[#B96B4B]"
              />

              <div>
                <p className="text-sm font-semibold">
                  {isAdminMode
                    ? "Main Administrator Access"
                    : "Restricted Staff Access"}
                </p>

                <p className="mt-2 text-xs leading-6 text-[#80756D]">
                  {isAdminMode
                    ? "Only the Main Administrator account can use this login mode."
                    : "Menu Editors and Waiters are granted only their assigned permissions. Staff accounts are managed by the Main Administrator."}
                </p>
              </div>
            </div>

            {/* CUSTOMER ACCESS */}

            <p className="mt-8 text-center text-xs text-[#80756D]">
              Dining with us?{" "}
              <Link
                href="/login"
                className="font-bold text-[#B96B4B] hover:underline"
              >
                Customer Sign In
              </Link>
            </p>

            <p className="mt-3 text-center text-xs text-[#80756D]">
              New customer?{" "}
              <Link
                href="/register"
                className="font-bold text-[#B96B4B] hover:underline"
              >
                Create Customer Account
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}