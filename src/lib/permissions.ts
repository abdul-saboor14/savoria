import { createAccessControl } from "better-auth/plugins/access";

import {
  defaultStatements,
  adminAc,
} from "better-auth/plugins/admin/access";

// =====================================================
// SAVORIA — AUTHORIZATION PERMISSIONS
// =====================================================
//
// Supported roles:
//
// admin       = Main Administrator
// menu_editor = Restricted Menu Editor
// waiter      = Restaurant Waiter
// user        = Customer
//
// These definitions are used by Better Auth.
//
// IMPORTANT:
// Restaurant API routes must independently validate
// authenticated roles and record ownership.
// =====================================================

// -----------------------------------------------------
// 1. DEFINE AVAILABLE PERMISSIONS
// -----------------------------------------------------

export const statement = {
  ...defaultStatements,

  menu: [
    "create",
    "read",
    "update",
    "delete",
  ],

  menuPrice: [
    "update",
  ],

  order: [
    "read",
    "update",
    "cancel",
    "complete",
  ],

  reservation: [
    "read",
    "update",
    "cancel",
  ],

  staff: [
    "create",
    "read",
    "update",
    "delete",
  ],

  restaurantSettings: [
    "read",
    "update",
  ],

  restaurantTables: [
    "read",
    "create",
    "update",
    "delete",
  ],

  reservationHours: [
    "read",
    "create",
    "update",
    "delete",
  ],
} as const;

// -----------------------------------------------------
// 2. CREATE ACCESS CONTROL
// -----------------------------------------------------

export const ac = createAccessControl(statement);

// -----------------------------------------------------
// 3. MAIN ADMINISTRATOR
// -----------------------------------------------------
//
// Full restaurant management and Better Auth
// administrator privileges.
// -----------------------------------------------------

export const adminRole = ac.newRole({
  ...adminAc.statements,

  menu: [
    "create",
    "read",
    "update",
    "delete",
  ],

  menuPrice: [
    "update",
  ],

  order: [
    "read",
    "update",
    "cancel",
    "complete",
  ],

  reservation: [
    "read",
    "update",
    "cancel",
  ],

  staff: [
    "create",
    "read",
    "update",
    "delete",
  ],

  restaurantSettings: [
    "read",
    "update",
  ],

  restaurantTables: [
    "read",
    "create",
    "update",
    "delete",
  ],

  reservationHours: [
    "read",
    "create",
    "update",
    "delete",
  ],
});

// -----------------------------------------------------
// 4. MENU EDITOR
// -----------------------------------------------------
//
// Can add, edit and delete dishes.
//
// Cannot:
// - Change prices
// - Publish/unpublish dishes
// - Manage orders
// - Manage reservations
// - Manage staff
// - Modify restaurant settings
//
// Publishing restrictions must also be enforced
// separately in the menu API.
// -----------------------------------------------------

export const menuEditorRole = ac.newRole({
  menu: [
    "create",
    "read",
    "update",
    "delete",
  ],
});

// -----------------------------------------------------
// 5. WAITER
// -----------------------------------------------------
//
// Can read restaurant orders and mark eligible
// preparing orders as completed.
//
// This role does NOT receive "order:update"
// because that permission is reserved for the
// Main Administrator.
//
// The API must additionally enforce:
// preparing -> completed only.
// -----------------------------------------------------

export const waiterRole = ac.newRole({
  order: [
    "read",
    "complete",
  ],
});

// -----------------------------------------------------
// 6. CUSTOMER
// -----------------------------------------------------
//
// Customers receive no administrative permissions.
//
// Customer-specific functionality is handled
// by authenticated APIs checking ownership.
//
// Examples:
// - Their own reservations
// - Their own orders
// - Customer preorders
// -----------------------------------------------------

export const customerRole = ac.newRole({});

// -----------------------------------------------------
// 7. EXPORT ALL ROLES
// -----------------------------------------------------

export const roles = {
  admin: adminRole,

  menu_editor: menuEditorRole,

  waiter: waiterRole,

  user: customerRole,
};

// -----------------------------------------------------
// 8. ROLE IDENTIFIERS
// -----------------------------------------------------

export const ROLE_NAMES = {
  admin: "Main Administrator",

  menu_editor: "Menu Editor",

  waiter: "Waiter",

  user: "Customer",
} as const;

export type RestaurantRole = keyof typeof roles;

// -----------------------------------------------------
// 9. ROLE VALIDATION
// -----------------------------------------------------

export function isValidRestaurantRole(
  value: unknown
): value is RestaurantRole {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(
      roles,
      value
    )
  );
}

// -----------------------------------------------------
// 10. STAFF ROLE VALIDATION
// -----------------------------------------------------

export function isAssignableStaffRole(
  value: unknown
): value is "user" | "menu_editor" | "waiter" {
  return (
    value === "user" ||
    value === "menu_editor" ||
    value === "waiter"
  );
}

// -----------------------------------------------------
// 11. ADMINISTRATOR PROTECTION
// -----------------------------------------------------

export function isProtectedAdminRole(
  role: unknown
): boolean {
  return role === "admin";
}