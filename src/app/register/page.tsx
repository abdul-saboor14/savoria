"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 12) {
      setError("Password must contain at least 12 characters.");
      return;
    }

    setLoading(true);

    try {
      const { error: authError } = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      if (authError) {
        setError(authError.message || "Registration failed.");
        return;
      }

      router.push("/account");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        background: "#F6F0E8",
        color: "#291E18",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 470,
          background: "#FFFCF7",
          padding: "40px 32px",
          borderRadius: 16,
          border: "1px solid #E5DACE",
          boxShadow: "0 12px 40px rgba(41,30,24,0.08)",
        }}
      >
        <Link
          href="/"
          style={{
            fontFamily: "Georgia, serif",
            fontSize: 32,
            fontWeight: 700,
            textDecoration: "none",
            color: "#291E18",
          }}
        >
          Savoria<span style={{ color: "#B96547" }}>.</span>
        </Link>

        <h1
          style={{
            fontFamily: "Georgia, serif",
            fontSize: 36,
            marginTop: 30,
            marginBottom: 10,
          }}
        >
          Create Account
        </h1>

        <p
          style={{
            color: "#81776E",
            marginBottom: 30,
            lineHeight: 1.7,
          }}
        >
          Join Savoria to reserve tables and order your favourite dishes.
        </p>

        <form onSubmit={handleSubmit}>
          <label style={labelStyle} htmlFor="name">
            Full Name
          </label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your full name"
            autoComplete="name"
            maxLength={150}
            required
            style={inputStyle}
          />

          <label style={labelStyle} htmlFor="email">
            Email Address
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email"
            autoComplete="email"
            required
            style={inputStyle}
          />

          <label style={labelStyle} htmlFor="password">
            Password
          </label>
          <div style={{ position: "relative" }}>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              autoComplete="new-password"
              minLength={12}
              required
              style={{
                ...inputStyle,
                paddingRight: 75,
              }}
            />

            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              style={{
                position: "absolute",
                right: 12,
                top: 14,
                background: "none",
                border: "none",
                color: "#B96547",
                cursor: "pointer",
                fontWeight: 700,
              }}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          <label style={labelStyle} htmlFor="confirmPassword">
            Confirm Password
          </label>
          <input
            id="confirmPassword"
            type={showPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm your password"
            autoComplete="new-password"
            minLength={12}
            required
            style={inputStyle}
          />

          {error && (
            <p
              role="alert"
              style={{
                color: "#B52821",
                fontSize: 13,
                marginBottom: 18,
                lineHeight: 1.7,
              }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              background: "#B96547",
              color: "white",
              border: "none",
              padding: 16,
              borderRadius: 7,
              fontWeight: 700,
              cursor: loading ? "wait" : "pointer",
              opacity: loading ? 0.7 : 1,
              marginTop: 10,
            }}
          >
            {loading ? "Creating Account..." : "Create Account"}
          </button>
        </form>

        <p
          style={{
            textAlign: "center",
            marginTop: 25,
            fontSize: 14,
          }}
        >
          Already have an account?{" "}
          <Link
            href="/login"
            style={{ color: "#B96547", fontWeight: 700 }}
          >
            Sign In
          </Link>
        </p>
      </div>
    </main>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontWeight: 700,
  fontSize: 13,
  marginBottom: 9,
};

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  padding: 14,
  border: "1px solid #D8CABC",
  borderRadius: 7,
  marginBottom: 20,
  background: "#FFFFFF",
  color: "#291E18",
  fontSize: 14,
};