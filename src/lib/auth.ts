import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";

import { db } from "@/lib/db";
import * as schema from "@/db/auth-schema";

import { ac, roles } from "@/lib/permissions";

// =====================================================
// SAVORIA — BETTER AUTH CONFIGURATION
// =====================================================
//
// Supported account roles:
//
// admin       = Main Administrator
// menu_editor = Restricted Menu Editor
// waiter      = Restaurant Waiter
// user        = Customer
//
// All Better Auth role definitions are imported
// from src/lib/permissions.ts.
//
// Restaurant API routes must also enforce their
// own server-side authorization rules.
// =====================================================

export const auth = betterAuth({
  appName: "Savoria",

  // ---------------------------------------------------
  // DATABASE CONFIGURATION
  // ---------------------------------------------------

  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),

  // ---------------------------------------------------
  // EMAIL AND PASSWORD AUTHENTICATION
  // ---------------------------------------------------

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
  },

  // ---------------------------------------------------
  // ROLE-BASED ACCESS CONTROL
  // ---------------------------------------------------

  plugins: [
    admin({
      ac,
      roles,
      defaultRole: "user",
      adminRoles: ["admin"],
    }),
  ],
});