import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

type SecurityLayoutProps = {
  children: ReactNode;
};

export default async function SecurityLayout({
  children,
}: SecurityLayoutProps) {
  // Check the authenticated session on the server.

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/admin/login");
  }

  // Read the current database role and account status.

  const result = await db.execute(sql`
    SELECT role, banned
    FROM "user"
    WHERE id = ${session.user.id}
    LIMIT 1
  `);

  const account = result.rows[0];

  // Suspended or missing accounts cannot access security.

  if (!account || account.banned === true) {
    redirect("/admin/login");
  }

  const role = String(account.role ?? "user");

  // Send staff members to their respective dashboards.

  if (role === "menu_editor") {
    redirect("/editor");
  }

  if (role === "waiter") {
    redirect("/waiter");
  }

  // Customers cannot access administrator security.

  if (role !== "admin") {
    redirect("/account/dashboard");
  }

  // Only the Main Administrator reaches this point.

  return <>{children}</>;
}