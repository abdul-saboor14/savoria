-- ============================================================
-- SAVORIA RESTAURANT
-- STEP 50.1 - CHECKOUT IDEMPOTENCY PROTECTION
-- ============================================================
--
-- PURPOSE:
--
-- Prevent duplicate restaurant orders caused by:
--
-- - Double-clicking checkout
-- - Network retries
-- - Repeated API requests
-- - Browser resubmissions
--
-- Existing orders are preserved.
--
-- IMPORTANT:
-- This migration adds database protection.
-- The Orders API and checkout frontend will be
-- updated in the following steps.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. ADD A CHECKOUT IDENTIFIER TO RESTAURANT ORDERS
-- ------------------------------------------------------------
--
-- UUID is used for unique checkout attempts.
--
-- Existing orders receive NULL.
-- This preserves historical order records.
-- ------------------------------------------------------------

ALTER TABLE restaurant_orders

ADD COLUMN IF NOT EXISTS
checkout_key UUID;


-- ------------------------------------------------------------
-- 2. PREVENT DUPLICATE CHECKOUT IDENTIFIERS
-- ------------------------------------------------------------
--
-- Each customer can use a checkout key only once.
--
-- PostgreSQL enforces this even if two requests
-- arrive simultaneously.
--
-- Legacy orders with NULL checkout_key are allowed.
-- ------------------------------------------------------------

CREATE UNIQUE INDEX IF NOT EXISTS
idx_savoria_unique_customer_checkout

ON restaurant_orders (
    customer_id,
    checkout_key
)

WHERE checkout_key IS NOT NULL;


-- ------------------------------------------------------------
-- 3. ADD A LOOKUP INDEX FOR CHECKOUT REQUESTS
-- ------------------------------------------------------------
--
-- The unique index above also supports lookups
-- using customer_id and checkout_key.
--
-- No additional index is needed.
-- ------------------------------------------------------------


-- ------------------------------------------------------------
-- 4. DOCUMENT THE COLUMN
-- ------------------------------------------------------------

COMMENT ON COLUMN restaurant_orders.checkout_key
IS
'Unique checkout attempt identifier. Used to prevent duplicate customer orders. NULL is permitted for legacy orders.';


-- ------------------------------------------------------------
-- 5. DOCUMENT THE UNIQUE INDEX
-- ------------------------------------------------------------

COMMENT ON INDEX idx_savoria_unique_customer_checkout
IS
'Prevents multiple restaurant orders from sharing the same customer and checkout key.';


COMMIT;


-- ============================================================
-- VERIFICATION
-- ============================================================

-- Confirm that the checkout_key column exists.

SELECT
    column_name,
    data_type,
    is_nullable

FROM information_schema.columns

WHERE table_name = 'restaurant_orders'

AND column_name = 'checkout_key';


-- Confirm that the unique index exists.

SELECT
    indexname,
    indexdef

FROM pg_indexes

WHERE tablename = 'restaurant_orders'

AND indexname =
    'idx_savoria_unique_customer_checkout';


-- Check existing orders.
-- They should remain unchanged.

SELECT
    COUNT(*) AS total_orders,

    COUNT(checkout_key) AS orders_with_checkout_keys,

    COUNT(*) FILTER (
        WHERE checkout_key IS NULL
    ) AS legacy_orders

FROM restaurant_orders;