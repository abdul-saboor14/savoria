import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import {
  APIError,
  createAuthMiddleware,
} from "better-auth/api";
import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import * as schema from "@/db/auth-schema";
import { ac, roles } from "@/lib/permissions";

// =====================================================
// SAVORIA AUTHENTICATION & PASSWORD SECURITY
// =====================================================
//
// admin       Main Administrator
// menu_editor Menu Editor
// waiter      Waiter
// user        Customer
//
// Staff passwords are managed exclusively by
// the Main Administrator.
//
// Self-service password recovery is temporarily
// disabled until an audited recovery workflow
// is implemented.
// =====================================================

const DISABLED_RECOVERY_PATHS = new Set([
  "/request-password-reset",
  "/forget-password",
  "/reset-password",
  "/set-password",
]);

export const auth = betterAuth({
  appName: "Savoria",

  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
  },

  plugins: [
    admin({
      ac,
      roles,
      defaultRole: "user",
      adminRoles: ["admin"],
    }),
  ],

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const path = ctx.path.split("?")[0];

      // -----------------------------------------------
      // 1. BLOCK UNREVIEWED PASSWORD RECOVERY
      // -----------------------------------------------
      //
      // This prevents direct calls to password
      // recovery endpoints while email verification
      // and token handling are not configured.
      //
      // Admin password changes and authorised staff
      // resets use separate operations.
      // -----------------------------------------------

      if (
        DISABLED_RECOVERY_PATHS.has(path) ||
        path.startsWith("/reset-password/")
      ) {
        throw new APIError("FORBIDDEN", {
          message:
            "Self-service password recovery is currently unavailable.",
        });
      }

      // -----------------------------------------------
      // 2. CHECK STANDARD PASSWORD CHANGES
      // -----------------------------------------------

      if (path !== "/change-password") {
        return;
      }

      if (!ctx.headers) {
        throw new APIError("UNAUTHORIZED", {
          message: "Authentication is required.",
        });
      }

      const session = await auth.api.getSession({
        headers: ctx.headers,
      });

      if (!session) {
        throw new APIError("UNAUTHORIZED", {
          message: "Authentication is required.",
        });
      }

      // Read the current role directly from the
      // database rather than client-supplied data.

      const result = await db.execute(sql`
        SELECT role, banned
        FROM "user"
        WHERE id = ${session.user.id}
        LIMIT 1
      `);

      const account = result.rows[0];

      if (!account || account.banned === true) {
        throw new APIError("FORBIDDEN", {
          message: "Account access is restricted.",
        });
      }

      const role = String(account.role ?? "user");

      // Menu Editors and Waiters cannot change
      // their own passwords through Better Auth.

      if (
        role === "menu_editor" ||
        role === "waiter"
      ) {
        throw new APIError("FORBIDDEN", {
          message:
            "Staff passwords are managed by the Main Administrator.",
        });
      }

      // Only Main Admin and customers can use
      // the standard authenticated password
      // change endpoint.

      if (role !== "admin" && role !== "user") {
        throw new APIError("FORBIDDEN", {
          message:
            "This account cannot change its password.",
        });
      }

      // Better Auth continues with its normal
      // current-password verification and hashing.
    }),
  },
});