-- ============================================================
-- SAVORIA — DELIVERY AND DINE-IN ORDER SUPPORT
-- STEP 50.20E
-- ============================================================
--
-- Existing orders remain intact.
-- Existing reservation links are preserved.
-- Existing orders default to dine_in.
--
-- Delivery orders do not require table reservations.
--
-- IMPORTANT:
-- This migration only prepares the database.
-- The checkout API must be updated before delivery
-- orders can be accepted.
-- ============================================================

BEGIN;

-- 1. Add fulfillment type.

ALTER TABLE restaurant_orders
ADD COLUMN IF NOT EXISTS fulfillment_type
VARCHAR(20) NOT NULL DEFAULT 'dine_in';

-- 2. Add scheduled delivery information.

ALTER TABLE restaurant_orders
ADD COLUMN IF NOT EXISTS delivery_date DATE;

ALTER TABLE restaurant_orders
ADD COLUMN IF NOT EXISTS delivery_time TIME;

-- 3. Store the delivery address as an order snapshot.
--
-- This ensures that changing a customer's saved
-- address does not modify historical delivery orders.

ALTER TABLE restaurant_orders
ADD COLUMN IF NOT EXISTS delivery_address_snapshot JSONB;

-- 4. Permit delivery orders without a reservation.
--
-- Existing reservation foreign keys remain in place
-- and continue protecting non-null reservation IDs.

ALTER TABLE restaurant_orders
ALTER COLUMN reservation_id DROP NOT NULL;

-- 5. Restrict fulfillment types.

ALTER TABLE restaurant_orders
ADD CONSTRAINT savoria_order_fulfillment_type_check
CHECK (
  fulfillment_type IN ('dine_in', 'delivery')
);

-- 6. Protect delivery-order information.
--
-- A delivery must:
-- - Have no reservation
-- - Include a delivery date
-- - Include a delivery time
-- - Include a saved address snapshot
--
-- Dine-in orders are not modified.
-- Legacy dine-in orders without reservation IDs
-- remain supported.

ALTER TABLE restaurant_orders
ADD CONSTRAINT savoria_delivery_order_requirements_check
CHECK (
  fulfillment_type <> 'delivery'
  OR (
    reservation_id IS NULL
    AND delivery_date IS NOT NULL
    AND delivery_time IS NOT NULL
    AND delivery_address_snapshot IS NOT NULL
    AND jsonb_typeof(delivery_address_snapshot) = 'object'
    AND delivery_address_snapshot ? 'recipient_name'
    AND delivery_address_snapshot ? 'phone_number'
    AND delivery_address_snapshot ? 'address_line_1'
    AND delivery_address_snapshot ? 'area'
    AND delivery_address_snapshot ? 'city'
  )
);

-- 7. Prevent dine-in orders from accidentally
-- containing delivery scheduling details.

ALTER TABLE restaurant_orders
ADD CONSTRAINT savoria_dine_in_order_requirements_check
CHECK (
  fulfillment_type <> 'dine_in'
  OR (
    delivery_date IS NULL
    AND delivery_time IS NULL
    AND delivery_address_snapshot IS NULL
  )
);

-- 8. Improve delivery-order lookup performance.

CREATE INDEX IF NOT EXISTS
idx_savoria_orders_fulfillment_schedule
ON restaurant_orders (
  fulfillment_type,
  delivery_date,
  delivery_time
);

COMMIT;

-- ============================================================
-- VERIFICATION
-- ============================================================

SELECT
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'restaurant_orders'
  AND column_name IN (
    'fulfillment_type',
    'reservation_id',
    'delivery_date',
    'delivery_time',
    'delivery_address_snapshot'
  )
ORDER BY ordinal_position;

-- Verify that historical orders remain intact.

SELECT
  fulfillment_type,
  status,
  COUNT(*) AS total_orders
FROM restaurant_orders
GROUP BY fulfillment_type, status
ORDER BY fulfillment_type, status;