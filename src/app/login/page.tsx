"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

export default function CustomerLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(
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

      // Check the authenticated account role.

      const sessionResult =
        await authClient.getSession();

      if (
        sessionResult.error ||
        !sessionResult.data
      ) {
        await authClient.signOut();

        setError(
          "Unable to verify your account. Please try again."
        );
        return;
      }

      const role = sessionResult.data.user.role;

      // ---------------------------------------------
      // CUSTOMERS ONLY
      // ---------------------------------------------

      if (role === "user" || role == null) {
        router.replace("/account/dashboard");
        router.refresh();
        return;
      }

      // ---------------------------------------------
      // REJECT ADMIN AND STAFF ACCOUNTS
      // ---------------------------------------------
      //
      // A successful credential check may create
      // a session. We must terminate that session
      // when the account is not a customer.
      // ---------------------------------------------

      const signOutResult =
        await authClient.signOut();

      if (signOutResult.error) {
        setError(
          "This is not a customer account. Please sign out before using the management portal."
        );
        return;
      }

      setPassword("");

      setError(
        "This account cannot sign in through the Customer Portal. Please use the Staff or Administrator login page."
      );

      router.refresh();
    } catch {
      setError(
        "Unable to sign in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F4EDE3] text-[#211A17]">
      <div className="grid min-h-screen lg:grid-cols-2">

        {/* LEFT SIDE */}

        <section
          className="relative hidden min-h-screen flex-col justify-between p-12 text-white lg:flex xl:p-16"
          style={{
            backgroundImage:
              "linear-gradient(180deg,rgba(18,12,9,.45),rgba(18,12,9,.85)),url('https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=85')",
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
              The Art of Dining Well
            </p>

            <h1 className="font-serif text-5xl leading-tight xl:text-7xl">
              Welcome back
              <br />
              to something
              <br />
              <em className="text-[#D99B74]">
                extraordinary.
              </em>
            </h1>

            <p className="mt-8 max-w-md text-sm leading-8 text-[#E3D8D0]">
              Great food, beautiful moments, and your
              next unforgettable dining experience
              await.
            </p>
          </div>

          <p className="text-xs tracking-widest text-[#CBBAB0]">
            SAVORIA — A MOMENT WORTH SAVOURING
          </p>
        </section>

        {/* RIGHT SIDE */}

        <section className="flex min-h-screen items-center justify-center px-6 py-16 sm:px-10">
          <div className="w-full max-w-[445px]">

            <Link
              href="/"
              className="mb-10 inline-block font-serif text-3xl font-bold lg:hidden"
            >
              Savoria
              <span className="text-[#B96B4B]">.</span>
            </Link>

            <div className="mb-8 flex h-14 w-14 items-center justify-center rounded-xl bg-[#E9DACE] text-[#B96B4B]">
              <LockKeyhole size={27} />
            </div>

            <p className="mb-4 text-xs font-bold uppercase tracking-[0.3em] text-[#B96B4B]">
              Savoria Customer Portal
            </p>

            <h2 className="font-serif text-5xl">
              Sign In
            </h2>

            <p className="mb-9 mt-5 text-sm leading-7 text-[#80756D]">
              Welcome back to Savoria. Sign in to
              manage your dining reservations and
              restaurant orders.
            </p>

            {/* ERROR */}

            {error && (
              <div
                role="alert"
                className="mb-7 rounded-xl border border-red-200 bg-red-50 p-5 text-sm leading-7 text-red-700"
              >
                {error}
              </div>
            )}

            {/* LOGIN FORM */}

            <form
              onSubmit={handleSubmit}
              className="space-y-6"
            >
              <div>
                <label
                  htmlFor="customer-email"
                  className="mb-3 block text-sm font-semibold"
                >
                  Email Address
                </label>

                <input
                  id="customer-email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  disabled={loading}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#D8CABC] bg-[#FFFCF7] px-4 py-4 text-sm outline-none transition focus:border-[#B96B4B] focus:ring-2 focus:ring-[#B96B4B]/20 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="customer-password"
                  className="mb-3 block text-sm font-semibold"
                >
                  Password
                </label>

                <div className="relative">
                  <input
                    id="customer-password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) =>
                      setPassword(event.target.value)
                    }
                    disabled={loading}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-[#D8CABC] bg-[#FFFCF7] px-4 py-4 pr-14 text-sm outline-none transition focus:border-[#B96B4B] focus:ring-2 focus:ring-[#B96B4B]/20 disabled:opacity-60"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(
                        (previous) => !previous
                      )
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

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-60"
              >
                {loading
                  ? "Signing In..."
                  : "Sign In as Customer"}

                {!loading && (
                  <ArrowRight size={19} />
                )}
              </button>
            </form>

            {/* REGISTRATION */}

            <p className="mt-9 text-center text-sm text-[#80756D]">
              Don&apos;t have an account?{" "}
              <Link
                href="/register"
                className="font-bold text-[#B96B4B] hover:underline"
              >
                Create Account
              </Link>
            </p>

            {/* STAFF LOGIN */}

            <div className="mt-9 rounded-xl border border-[#E1D4C7] bg-[#EFE4D8] p-5">
              <div className="flex items-start gap-3">
                <ShieldCheck
                  size={22}
                  className="shrink-0 text-[#B96B4B]"
                />

                <div>
                  <p className="text-sm font-semibold">
                    Restaurant Management
                  </p>

                  <p className="mt-2 text-xs leading-6 text-[#80756D]">
                    Main Administrators, Menu Editors
                    and Waiters must sign in through
                    the management portal.
                  </p>

                  <Link
                    href="/admin/login"
                    className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#B96B4B] hover:underline"
                  >
                    Staff & Admin Login
                    <ArrowRight size={17} />
                  </Link>
                </div>
              </div>
            </div>

            {/* HOMEPAGE */}

            <Link
              href="/"
              className="mt-8 block text-center text-sm text-[#80756D] hover:text-[#B96B4B]"
            >
              Back to Savoria Homepage
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}