// =====================================================
// SAVORIA RESTAURANT
// CENTRALIZED ROLE PERMISSION POLICY
// =====================================================
//
// Roles:
// admin       = Main Administrator
// menu_editor = Restricted Menu Editor
// waiter      = Restaurant Waiter
// user        = Customer
//
// IMPORTANT:
// This file defines the intended permission policy.
// Protected API routes must use these checks.
// Client-side checks alone are not sufficient.
// =====================================================

export const RESTAURANT_ROLES = [
  "admin",
  "menu_editor",
  "waiter",
  "user",
] as const;

export type RestaurantRole =
  (typeof RESTAURANT_ROLES)[number];

export const RESTAURANT_PERMISSIONS = [
  "staff:view",
  "staff:manage",

  "settings:view",
  "settings:manage",

  "menu:view",
  "menu:create",
  "menu:edit",
  "menu:delete",
  "menu:change_price",
  "menu:publish",

  "tables:view",
  "tables:manage",

  "reservations:view_all",
  "reservations:manage",
  "reservations:view_own",
  "reservations:create_own",
  "reservations:cancel_own",

  "orders:view_all",
  "orders:manage",
  "orders:mark_completed",
  "orders:view_own",
  "orders:create_own",
] as const;

export type RestaurantPermission =
  (typeof RESTAURANT_PERMISSIONS)[number];

// =====================================================
// ROLE PERMISSION DEFINITIONS
// =====================================================

const ADMIN_PERMISSIONS: readonly RestaurantPermission[] =
  RESTAURANT_PERMISSIONS.filter(
    (permission) =>
      !permission.endsWith("_own")
  );

const EDITOR_PERMISSIONS: readonly RestaurantPermission[] = [
  "menu:view",
  "menu:create",
  "menu:edit",
  "menu:delete",
];

const WAITER_PERMISSIONS: readonly RestaurantPermission[] = [
  "orders:view_all",
  "orders:mark_completed",
];

const CUSTOMER_PERMISSIONS: readonly RestaurantPermission[] = [
  "menu:view",

  "reservations:view_own",
  "reservations:create_own",
  "reservations:cancel_own",

  "orders:view_own",
  "orders:create_own",
];

export const ROLE_PERMISSIONS: Record<
  RestaurantRole,
  readonly RestaurantPermission[]
> = {
  admin: ADMIN_PERMISSIONS,
  menu_editor: EDITOR_PERMISSIONS,
  waiter: WAITER_PERMISSIONS,
  user: CUSTOMER_PERMISSIONS,
};

// =====================================================
// VALIDATE A ROLE
// =====================================================

export function isRestaurantRole(
  value: unknown
): value is RestaurantRole {
  return (
    typeof value === "string" &&
    RESTAURANT_ROLES.some(
      (role) => role === value
    )
  );
}

// =====================================================
// NORMALIZE ROLE INPUT
// =====================================================
//
// Unknown roles are not granted permissions.
//
// The function returns null rather than assuming
// the account is a customer or administrator.
// =====================================================

export function normalizeRestaurantRole(
  value: unknown
): RestaurantRole | null {
  if (!isRestaurantRole(value)) {
    return null;
  }

  return value;
}

// =====================================================
// CHECK ONE PERMISSION
// =====================================================

export function hasRestaurantPermission(
  role: unknown,
  permission: RestaurantPermission
): boolean {
  const normalizedRole =
    normalizeRestaurantRole(role);

  if (!normalizedRole) {
    return false;
  }

  return ROLE_PERMISSIONS[normalizedRole].includes(
    permission
  );
}

// =====================================================
// CHECK MULTIPLE PERMISSIONS
// =====================================================
//
// Requires every listed permission.
// =====================================================

export function hasAllRestaurantPermissions(
  role: unknown,
  permissions: readonly RestaurantPermission[]
): boolean {
  return permissions.every((permission) =>
    hasRestaurantPermission(role, permission)
  );
}

// =====================================================
// CHECK ANY PERMISSION
// =====================================================
//
// Requires at least one listed permission.
// =====================================================

export function hasAnyRestaurantPermission(
  role: unknown,
  permissions: readonly RestaurantPermission[]
): boolean {
  return permissions.some((permission) =>
    hasRestaurantPermission(role, permission)
  );
}

// =====================================================
// STAFF ROLE HELPERS
// =====================================================

export function isRestaurantStaff(
  role: unknown
): boolean {
  return (
    role === "admin" ||
    role === "menu_editor" ||
    role === "waiter"
  );
}

export function isMainAdmin(
  role: unknown
): boolean {
  return role === "admin";
}

export function isMenuEditor(
  role: unknown
): boolean {
  return role === "menu_editor";
}

export function isWaiter(
  role: unknown
): boolean {
  return role === "waiter";
}

export function isCustomer(
  role: unknown
): boolean {
  return role === "user";
}

// =====================================================
// ORDER STATUS PERMISSIONS
// =====================================================
//
// Main Admin:
// Can manage order statuses.
//
// Waiter:
// Can only transition eligible orders to completed.
//
// Menu Editor and Customer:
// Cannot modify restaurant order statuses.
// =====================================================

export function canChangeOrderStatus(
  role: unknown,
  currentStatus: string,
  nextStatus: string
): boolean {
  if (
    currentStatus === "cancelled" &&
    nextStatus !== "cancelled"
  ) {
    return false;
  }

  if (role === "admin") {
    return hasRestaurantPermission(
      role,
      "orders:manage"
    );
  }

  if (role === "waiter") {
    return (
      hasRestaurantPermission(
        role,
        "orders:mark_completed"
      ) &&
      currentStatus === "preparing" &&
      nextStatus === "completed"
    );
  }

  return false;
}

// =====================================================
// CUSTOMER OWNERSHIP HELPER
// =====================================================
//
// Customer ownership must always be checked using
// the authenticated session user ID.
//
// Never trust a user ID supplied by the browser.
// =====================================================

export function isOwnedByCustomer(
  authenticatedUserId: unknown,
  recordCustomerId: unknown
): boolean {
  return (
    typeof authenticatedUserId === "string" &&
    authenticatedUserId.length > 0 &&
    typeof recordCustomerId === "string" &&
    authenticatedUserId === recordCustomerId
  );
}

// =====================================================
// SECURE DEFAULT
// =====================================================
//
// Unknown roles and missing permissions are denied.
// =====================================================