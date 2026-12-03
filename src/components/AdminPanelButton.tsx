"use client";

import Link from "next/link";
import { LayoutDashboard, ArrowUpRight } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export default function AdminPanelButton() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending || !session) {
    return null;
  }

  const role = session.user.role;

  if (role !== "admin" && role !== "menu_editor") {
    return null;
  }

  const destination = role === "admin" ? "/admin" : "/editor";

  return (
    <Link
      href={destination}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        padding: "12px 18px",
        background: "#B96B4B",
        border: "1px solid #D99B74",
        borderRadius: 5,
        color: "#FFFFFF",
        fontSize: 12,
        fontWeight: 700,
        textDecoration: "none",
        whiteSpace: "nowrap",
      }}
    >
      <LayoutDashboard size={17} />

      {role === "admin" ? "Admin Panel" : "Editor Panel"}

      <ArrowUpRight size={15} />
    </Link>
  );
}