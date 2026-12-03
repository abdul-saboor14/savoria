"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";

type LogoutButtonProps = {
  redirectTo?: string;
};

export default function LogoutButton({
  redirectTo = "/login",
}: LogoutButtonProps) {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const { error: authError } =
        await authClient.signOut();

      if (authError) {
        setError(
          authError.message || "Unable to log out."
        );
        return;
      }

      router.replace(redirectTo);
      router.refresh();
    } catch {
      setError(
        "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleLogout}
        disabled={loading}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          background: "#B96B4B",
          color: "#FFFFFF",
          border: "none",
          borderRadius: 7,
          padding: "14px 23px",
          fontSize: 13,
          fontWeight: 700,
          cursor: loading ? "wait" : "pointer",
          opacity: loading ? 0.65 : 1,
        }}
      >
        <LogOut size={18} />

        {loading ? "Signing Out..." : "Logout"}
      </button>

      {error && (
        <p
          role="alert"
          style={{
            marginTop: 12,
            color: "#A23C35",
            fontSize: 13,
          }}
        >
          {error}
        </p>
      )}
    </div>
  );
}