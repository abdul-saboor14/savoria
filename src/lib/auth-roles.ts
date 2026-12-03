import { createAccessControl } from "better-auth/plugins/access";

import {
  adminAc,
  defaultStatements,
} from "better-auth/plugins/admin/access";

// =====================================================
// SAVORIA — BETTER AUTH ROLE CONFIGURATION
// =====================================================
//
// admin       = Main Administrator
// menu_editor = Restricted Menu Editor
// waiter      = Restaurant Waiter
// user        = Customer
//
// These permissions control Better Auth's built-in
// administrative operations.
//
// Restaurant-specific permissions are separately
// enforced through src/lib/staff-permissions.ts
// and the protected API routes.
// =====================================================

// Retain Better Auth's built-in permission definitions.

export const savoriaAccessControl =
  createAccessControl(defaultStatements);

// Main Admin retains Better Auth administrator rights.

export const mainAdminRole =
  savoriaAccessControl.newRole({
    ...adminAc.statements,
  });

// Customers have no Better Auth admin permissions.

export const customerRole =
  savoriaAccessControl.newRole({});

// Menu Editors cannot manage accounts, sessions,
// passwords, or user roles through Better Auth.

export const menuEditorRole =
  savoriaAccessControl.newRole({});

// Waiters cannot manage accounts, sessions,
// passwords, or user roles through Better Auth.
//
// Their ability to view restaurant orders and
// mark preparing orders completed is handled
// by our restaurant API permissions.

export const waiterRole =
  savoriaAccessControl.newRole({});

// Export the roles using the exact strings stored
// in the Better Auth user.role field.

export const savoriaAuthRoles = {
  admin: mainAdminRole,
  menu_editor: menuEditorRole,
  waiter: waiterRole,
  user: customerRole,
};

// Used when configuring the Better Auth admin plugin.

export const savoriaAdminPluginOptions = {
  ac: savoriaAccessControl,
  roles: savoriaAuthRoles,
  defaultRole: "user",
  adminRoles: ["admin"],
};

// Explicit role names for the staff management UI.

export const savoriaRoleNames = {
  admin: "Main Administrator",
  menu_editor: "Menu Editor",
  waiter: "Waiter",
  user: "Customer",
} as const;