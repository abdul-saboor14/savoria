"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  LockKeyhole,
  ArrowLeft,
  Loader2,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type StaffRole = "admin" | "menu_editor" | "waiter";

const STAFF_ROUTES: Record<StaffRole, string> = {
  admin: "/admin",
  menu_editor: "/editor",
  waiter: "/waiter",
};

function isStaffRole(role: unknown): role is StaffRole {
  return (
    role === "admin" ||
    role === "menu_editor" ||
    role === "waiter"
  );
}

export default function StaffLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      // Authenticate using Better Auth.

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

      // Verify the newly authenticated session.

      const sessionResult = await authClient.getSession();

      if (
        sessionResult.error ||
        !sessionResult.data
      ) {
        setError(
          "Could not verify your session. Please try again."
        );
        return;
      }

      const role = sessionResult.data.user.role;

      // Redirect staff to their authorised dashboard.

      if (isStaffRole(role)) {
        router.replace(STAFF_ROUTES[role]);
        router.refresh();
        return;
      }

      // Customer accounts cannot use this staff portal.
      // Sign out the session created by this attempt.

      const signOutResult = await authClient.signOut();

      if (signOutResult.error) {
        setError(
          "This account does not have staff access. Please sign out before using the customer portal."
        );
        return;
      }

      setError(
        "This account does not have staff access. Please use Customer Sign In."
      );
    } catch {
      setError(
        "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F4EDE3] text-[#211A17]">
      <div className="grid min-h-screen lg:grid-cols-2">

        {/* LEFT — RESTAURANT VISUAL */}

        <section
          className="relative hidden min-h-screen flex-col justify-between bg-[#211A17] p-12 text-white lg:flex xl:p-16"
          style={{
            backgroundImage:
              "linear-gradient(180deg,rgba(22,15,12,.55),rgba(22,15,12,.88)),url('https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1400&q=85')",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <Link
            href="/"
            className="font-serif text-4xl font-bold tracking-tight"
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
              Manage your restaurant with care, precision,
              and confidence.
            </p>
          </div>

          <div className="flex items-center gap-3 border-t border-white/20 pt-6 text-xs tracking-widest text-[#D5C5BA]">
            <ShieldCheck
              size={18}
              className="text-[#D99B74]"
            />
            SECURE STAFF ACCESS
          </div>
        </section>

        {/* RIGHT — STAFF LOGIN */}

        <section className="flex min-h-screen items-center justify-center px-6 py-16 sm:px-10">
          <div className="w-full max-w-[440px]">

            <Link
              href="/"
              className="mb-12 inline-flex items-center gap-2 text-sm text-[#80756D] transition hover:text-[#B96B4B]"
            >
              <ArrowLeft size={17} />
              Back to Savoria
            </Link>

            <div className="mb-8 flex h-14 w-14 items-center justify-center rounded-xl bg-[#E8D7C9] text-[#B96B4B]">
              <LockKeyhole size={27} />
            </div>

            <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.3em] text-[#B96B4B]">
              Authorised Personnel Only
            </p>

            <h2 className="font-serif text-5xl">
              Staff Sign In
            </h2>

            <p className="mb-10 mt-5 text-sm leading-7 text-[#80756D]">
              Enter your staff credentials to access
              the Savoria management system.
            </p>

            <form onSubmit={handleLogin}>

              {/* EMAIL */}

              <div className="mb-6">
                <label
                  htmlFor="staff-email"
                  className="mb-3 block text-sm font-semibold"
                >
                  Email Address
                </label>

                <input
                  id="staff-email"
                  type="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder="staff@example.com"
                  autoComplete="email"
                  maxLength={254}
                  required
                  disabled={loading}
                  className="w-full rounded-lg border border-[#D8CABC] bg-[#FFFCF7] px-4 py-4 text-sm text-[#211A17] outline-none transition focus:border-[#B96B4B] focus:ring-2 focus:ring-[#B96B4B]/20 disabled:opacity-60"
                />
              </div>

              {/* PASSWORD */}

              <div className="mb-7">
                <label
                  htmlFor="staff-password"
                  className="mb-3 block text-sm font-semibold"
                >
                  Password
                </label>

                <div className="relative">
                  <input
                    id="staff-password"
                    type={
                      showPassword ? "text" : "password"
                    }
                    value={password}
                    onChange={(event) =>
                      setPassword(event.target.value)
                    }
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    disabled={loading}
                    className="w-full rounded-lg border border-[#D8CABC] bg-[#FFFCF7] px-4 py-4 pr-14 text-sm text-[#211A17] outline-none transition focus:border-[#B96B4B] focus:ring-2 focus:ring-[#B96B4B]/20 disabled:opacity-60"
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

              {/* ERROR MESSAGE */}

              {error && (
                <div
                  role="alert"
                  className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-4 text-sm leading-6 text-red-700"
                >
                  {error}
                </div>
              )}

              {/* SUBMIT */}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:cursor-wait disabled:opacity-60"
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

            {/* SECURITY NOTICE */}

            <div className="mt-9 flex items-start gap-3 rounded-xl border border-[#E1D4C7] bg-[#EFE4D8] p-5">
              <ShieldCheck
                size={22}
                className="shrink-0 text-[#B96B4B]"
              />

              <div>
                <p className="text-sm font-semibold">
                  Protected Staff Portal
                </p>

                <p className="mt-2 text-xs leading-6 text-[#80756D]">
                  Staff access is restricted by account role.
                  Main Admin, Menu Editor, and Waiter accounts
                  are directed to their respective dashboards.
                </p>
              </div>
            </div>

            {/* CUSTOMER LOGIN LINK */}

            <p className="mt-8 text-center text-xs text-[#80756D]">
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