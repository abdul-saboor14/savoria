"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  ArrowRight,
  LockKeyhole,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type AccountRole =
  | "admin"
  | "menu_editor"
  | "waiter"
  | "user";

const ROLE_DESTINATIONS: Record<AccountRole, string> = {
  admin: "/admin",
  menu_editor: "/editor",
  waiter: "/waiter",
  user: "/account/dashboard",
};

function isAccountRole(
  role: unknown
): role is AccountRole {
  return (
    role === "admin" ||
    role === "menu_editor" ||
    role === "waiter" ||
    role === "user"
  );
}

export default function LoginPage() {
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

    setError("");
    setLoading(true);

    try {
      // Authenticate using Better Auth.

      const { error: authError } =
        await authClient.signIn.email({
          email: email.trim().toLowerCase(),
          password,
        });

      if (authError) {
        setError(
          authError.message ||
            "Invalid email or password."
        );
        return;
      }

      // Verify the newly authenticated session.
      // The destination must be based on the
      // authenticated role, not user input.

      const sessionResult =
        await authClient.getSession();

      if (
        sessionResult.error ||
        !sessionResult.data
      ) {
        setError(
          "Unable to verify your session. Please try again."
        );
        return;
      }

      const role = sessionResult.data.user.role;

      // Redirect customers and restaurant staff
      // to their designated dashboards.

      if (isAccountRole(role)) {
        router.replace(
          ROLE_DESTINATIONS[role]
        );

        router.refresh();
        return;
      }

      // Never guess permissions for unknown roles.
      // End the newly created session instead.

      const signOutResult =
        await authClient.signOut();

      if (signOutResult.error) {
        setError(
          "This account has an unrecognised role. Please sign out and contact the restaurant administrator."
        );
        return;
      }

      setError(
        "This account does not have a recognised access role. Please contact the restaurant administrator."
      );
    } catch {
      setError(
        "Unable to sign in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        gridTemplateColumns:
          "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
        background: "#F4EDE3",
        color: "#211A17",
        fontFamily: "Arial, sans-serif",
      }}
    >
      {/* LEFT SIDE - RESTAURANT IMAGE */}

      <section
        className="login-visual"
        style={{
          position: "relative",
          minHeight: 450,
          backgroundImage:
            "linear-gradient(rgba(18,12,9,0.38),rgba(18,12,9,0.75)),url('https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=85')",
          backgroundSize: "cover",
          backgroundPosition: "center",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "45px clamp(25px,5vw,75px)",
          color: "#FFFFFF",
        }}
      >
        <Link
          href="/"
          style={{
            color: "#FFFFFF",
            fontFamily: "Georgia, serif",
            fontSize: 38,
            fontWeight: 700,
            textDecoration: "none",
          }}
        >
          Savoria
          <span style={{ color: "#D99B74" }}>
            .
          </span>
        </Link>

        <div style={{ maxWidth: 550 }}>
          <p
            style={{
              fontSize: 12,
              letterSpacing: 3,
              color: "#EBC0A6",
              marginBottom: 24,
            }}
          >
            THE ART OF DINING WELL
          </p>

          <h1
            style={{
              fontFamily: "Georgia, serif",
              fontSize: "clamp(42px, 5vw, 68px)",
              lineHeight: 1.15,
              fontWeight: 400,
              marginBottom: 25,
            }}
          >
            Welcome back
            <br />
            to something
            <br />
            <em style={{ color: "#D99B74" }}>
              extraordinary.
            </em>
          </h1>

          <p
            style={{
              maxWidth: 430,
              lineHeight: 1.9,
              color: "#E3D8D0",
              fontSize: 15,
            }}
          >
            Great food, beautiful moments, and your next
            unforgettable dining experience await.
          </p>
        </div>

        <p
          style={{
            fontSize: 12,
            letterSpacing: 1,
            color: "#CBBAB0",
          }}
        >
          SAVORIA — A MOMENT WORTH SAVOURING
        </p>
      </section>

      {/* RIGHT SIDE - LOGIN FORM */}

      <section
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "70px 25px",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 445,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              display: "grid",
              placeItems: "center",
              background: "#E9DACE",
              color: "#B96B4B",
              borderRadius: 13,
              marginBottom: 30,
            }}
          >
            <LockKeyhole size={27} />
          </div>

          <p
            style={{
              color: "#B96B4B",
              letterSpacing: 3,
              fontSize: 11,
              fontWeight: 700,
              marginBottom: 15,
            }}
          >
            SAVORIA CUSTOMER PORTAL
          </p>

          <h2
            style={{
              fontFamily: "Georgia, serif",
              fontSize: "clamp(38px, 5vw, 53px)",
              fontWeight: 400,
              marginBottom: 15,
            }}
          >
            Sign In
          </h2>

          <p
            style={{
              color: "#80756D",
              lineHeight: 1.8,
              marginBottom: 35,
            }}
          >
            Enter your credentials to access your
            Savoria account.
          </p>

          <form onSubmit={handleSubmit}>
            {/* EMAIL */}

            <label
              htmlFor="email"
              style={labelStyle}
            >
              Email Address
            </label>

            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
              autoComplete="email"
              maxLength={254}
              required
              disabled={loading}
              style={inputStyle}
            />

            {/* PASSWORD */}

            <label
              htmlFor="password"
              style={labelStyle}
            >
              Password
            </label>

            <div
              style={{
                position: "relative",
                marginBottom: 25,
              }}
            >
              <input
                id="password"
                type={
                  showPassword
                    ? "text"
                    : "password"
                }
                placeholder="Enter your password"
                value={password}
                onChange={(event) =>
                  setPassword(
                    event.target.value
                  )
                }
                autoComplete="current-password"
                required
                disabled={loading}
                style={{
                  ...inputStyle,
                  marginBottom: 0,
                  paddingRight: 55,
                }}
              />

              <button
                type="button"
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
                aria-pressed={showPassword}
                disabled={loading}
                onClick={() =>
                  setShowPassword(
                    (current) => !current
                  )
                }
                style={{
                  position: "absolute",
                  right: 15,
                  top: "50%",
                  transform: "translateY(-50%)",
                  border: "none",
                  background: "transparent",
                  color: "#B96B4B",
                  cursor: "pointer",
                  padding: 5,
                  opacity: loading ? 0.5 : 1,
                }}
              >
                {showPassword ? (
                  <EyeOff size={20} />
                ) : (
                  <Eye size={20} />
                )}
              </button>
            </div>

            {/* ERROR MESSAGE */}

            {error && (
              <p
                role="alert"
                style={{
                  color: "#A23C35",
                  background: "#F8E3E1",
                  padding: 14,
                  borderRadius: 7,
                  fontSize: 13,
                  lineHeight: 1.6,
                  marginBottom: 20,
                }}
              >
                {error}
              </p>
            )}

            {/* SUBMIT */}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 12,
                padding: 17,
                border: "none",
                borderRadius: 7,
                background: "#B96B4B",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 14,
                cursor: loading
                  ? "wait"
                  : "pointer",
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading
                ? "Signing In..."
                : "Sign In"}

              {!loading && (
                <ArrowRight size={18} />
              )}
            </button>
          </form>

          {/* REGISTRATION LINK */}

          <p
            style={{
              textAlign: "center",
              marginTop: 30,
              color: "#80756D",
              fontSize: 14,
            }}
          >
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              style={{
                color: "#B96B4B",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Create Account
            </Link>
          </p>

          {/* STAFF PORTAL LINK */}

          <p
            style={{
              textAlign: "center",
              marginTop: 18,
              color: "#80756D",
              fontSize: 13,
            }}
          >
            Restaurant staff?{" "}
            <Link
              href="/admin/login"
              style={{
                color: "#B96B4B",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Staff Sign In
            </Link>
          </p>

          {/* HOMEPAGE LINK */}

          <Link
            href="/"
            style={{
              display: "block",
              textAlign: "center",
              marginTop: 25,
              color: "#80756D",
              fontSize: 13,
            }}
          >
            ← Back to Savoria Homepage
          </Link>
        </div>
      </section>

      <style>{`
        @media (max-width: 680px) {
          .login-visual {
            min-height: 300px !important;
          }
        }
      `}</style>
    </main>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 700,
  marginBottom: 10,
  color: "#332820",
};

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  padding: "15px 16px",
  background: "#FFFCF7",
  border: "1px solid #D8CABC",
  borderRadius: 7,
  marginBottom: 23,
  color: "#211A17",
  fontSize: 14,
  outlineColor: "#B96B4B",
};