"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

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

const inputClass =
  "w-full rounded-xl border border-[#D8CABC] " +
  "bg-[#FFFCF7] px-4 py-4 text-sm text-[#211A17] " +
  "outline-none transition focus:border-[#B96B4B] " +
  "focus:ring-2 focus:ring-[#B96B4B]/20 " +
  "disabled:opacity-60";

export default function ManagementLoginPage() {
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

  const isAdminMode = mode === "admin";

  function switchMode(nextMode: LoginMode) {
    if (loading) return;

    setMode(nextMode);
    setPassword("");
    setError("");
    setShowPassword(false);

    // Update the URL without another Next.js
    // client-side navigation.
    const url =
      nextMode === "staff"
        ? "/admin/login?tab=staff"
        : "/admin/login";

    window.history.replaceState(null, "", url);
  }

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      // Authenticate with Better Auth.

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

      // Verify the authenticated session.
      // Do not trust a role supplied by the form.

      const sessionResult =
        await authClient.getSession({
          query: {
            disableCookieCache: true,
          },
        });

      if (
        sessionResult.error ||
        !sessionResult.data
      ) {
        setError(
          "Login succeeded, but your session could not be verified. Please try again."
        );
        return;
      }

      const role = sessionResult.data.user.role;

      let destination: string | null = null;

      // Main Admin mode accepts only administrators.

      if (mode === "admin" && role === "admin") {
        destination = "/admin";
      }

      // Staff mode accepts only Menu Editors and Waiters.

      if (mode === "staff" && isStaffRole(role)) {
        destination =
          role === "menu_editor"
            ? "/editor"
            : "/waiter";
      }

      if (destination) {
        // IMPORTANT:
        // Use a full browser navigation after login.
        //
        // This avoids racing a client-side route
        // transition against session-cookie updates
        // and cached React Server Component payloads.
        //
        // The destination page independently checks
        // the authenticated role.

        window.location.replace(destination);
        return;
      }

      // The account belongs to another portal.
      // End the session created by this login attempt.

      const signOutResult = await authClient.signOut();

      if (signOutResult.error) {
        setError(
          "This account belongs to another portal. Please sign out before trying again."
        );
        return;
      }

      setPassword("");

      if (role === "user" || role == null) {
        setError(
          "Customer accounts cannot use the management portal. Please use Customer Sign In."
        );
      } else if (mode === "admin") {
        setError(
          "This account is not a Main Administrator. Select the Staff tab instead."
        );
      } else {
        setError(
          "This account is not a Menu Editor or Waiter. Use the Main Admin tab."
        );
      }
    } catch {
      setError(
        "Unable to complete sign in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F4EDE3] text-[#211A17]">
      <div className="grid min-h-screen lg:grid-cols-2">
        {/* LEFT BRAND PANEL */}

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
              Welcome to the Savoria management
              suite. Every memorable dining
              experience starts with a dedicated team.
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

        {/* RIGHT LOGIN PANEL */}

        <section className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-10">
          <div className="w-full max-w-[440px]">
            <Link
              href="/"
              className="mb-9 inline-flex items-center gap-2 text-sm text-[#80756D] hover:text-[#B96B4B]"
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

            <p className="mb-3 text-xs font-bold uppercase tracking-[0.3em] text-[#B96B4B]">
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
                : "Sign in using your administrator-provided staff credentials."}
            </p>

            {/* LOGIN TYPE TABS */}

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
                    ? "bg-[#211A17] text-white"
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
                    ? "bg-[#211A17] text-white"
                    : "text-[#80756D] hover:bg-white/60"
                }`}
              >
                <Users size={18} />
                Staff
              </button>
            </div>

            {/* LOGIN FORM */}

            <form onSubmit={handleLogin} className="mt-8">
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
                  autoComplete="email"
                  required
                  maxLength={254}
                  disabled={loading}
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder={
                    isAdminMode
                      ? "Administrator email"
                      : "Staff email"
                  }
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
                    autoComplete="current-password"
                    required
                    disabled={loading}
                    value={password}
                    onChange={(event) =>
                      setPassword(event.target.value)
                    }
                    placeholder="Enter your password"
                    className={`${inputClass} pr-14`}
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((current) => !current)
                    }
                    disabled={loading}
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#B96B4B]"
                  >
                    {showPassword ? (
                      <EyeOff size={20} />
                    ) : (
                      <Eye size={20} />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-7 text-red-700"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-60"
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
                    Access Management Portal
                    <ArrowRight size={19} />
                  </>
                )}
              </button>
            </form>

            <div className="mt-9 flex items-start gap-3 rounded-xl border border-[#E1D4C7] bg-[#EFE4D8] p-5">
              <LockKeyhole
                size={22}
                className="shrink-0 text-[#B96B4B]"
              />

              <div>
                <p className="text-sm font-semibold">
                  Protected Management Access
                </p>

                <p className="mt-2 text-xs leading-6 text-[#80756D]">
                  Main Admin, Menu Editor, and Waiter
                  accounts are directed to their
                  authorised dashboards.
                </p>
              </div>
            </div>

            <p className="mt-8 text-center text-sm text-[#80756D]">
              Dining with us?{" "}
              <Link
                href="/login"
                className="font-bold text-[#B96B4B] hover:underline"
              >
                Customer Sign In
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}