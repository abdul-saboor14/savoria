-- =====================================================
-- SAVORIA — DELIVERY FEE SUPPORT
-- Migration 010
-- =====================================================
--
-- Adds a separately stored delivery fee to orders.
--
-- Existing orders retain a zero delivery fee.
-- Dine-in orders cannot have a delivery fee.
--
-- This migration does not change existing order totals.
-- =====================================================

BEGIN;

ALTER TABLE restaurant_orders
ADD COLUMN IF NOT EXISTS delivery_fee
NUMERIC(12, 2) NOT NULL DEFAULT 0;

ALTER TABLE restaurant_orders
DROP CONSTRAINT IF EXISTS
savoria_order_delivery_fee_check;

ALTER TABLE restaurant_orders
ADD CONSTRAINT savoria_order_delivery_fee_check
CHECK (
  delivery_fee >= 0
  AND (
    fulfillment_type = 'delivery'
    OR delivery_fee = 0
  )
);

COMMENT ON COLUMN restaurant_orders.delivery_fee
IS 'Delivery charge in PKR, included in the order total for newly created orders that charge a delivery fee.';

COMMIT;

-- =====================================================
-- VERIFICATION
-- =====================================================

SELECT
  column_name,
  data_type,
  numeric_precision,
  numeric_scale,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'restaurant_orders'
  AND column_name = 'delivery_fee';

SELECT
  fulfillment_type,
  COUNT(*) AS orders_count,
  COALESCE(SUM(delivery_fee), 0) AS delivery_fees
FROM restaurant_orders
GROUP BY fulfillment_type;