-- =====================================================
-- SAVORIA RESTAURANT
-- STEP 48.1 — RESERVATION-LINKED ORDERS
-- =====================================================
--
-- Adds reservation references to restaurant orders.
--
-- Existing orders are preserved.
-- Existing orders may retain NULL reservation_id.
--
-- New reservation-linked orders must belong to
-- the same customer as the selected reservation.
--
-- The API will enforce mandatory reservation selection
-- for new checkout requests in the next step.
-- =====================================================

BEGIN;

-- 1. Add the reservation reference to orders.

ALTER TABLE restaurant_orders
ADD COLUMN IF NOT EXISTS reservation_id BIGINT;


-- 2. Create the foreign key.

DO $$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'savoria_order_reservation_fk'
          AND conrelid = 'restaurant_orders'::regclass
    ) THEN

        ALTER TABLE restaurant_orders
        ADD CONSTRAINT savoria_order_reservation_fk

        FOREIGN KEY (reservation_id)
        REFERENCES restaurant_reservations(id)
        ON DELETE RESTRICT;

    END IF;

END;
$$;


-- 3. Create an index for fast reservation lookups.

CREATE INDEX IF NOT EXISTS
idx_savoria_orders_reservation_id
ON restaurant_orders (reservation_id);


-- 4. Create an index for customer reservation lookups.

CREATE INDEX IF NOT EXISTS
idx_savoria_reservations_customer_status_date
ON restaurant_reservations (
    customer_id,
    status,
    reservation_date,
    reservation_time
);


-- 5. Validate reservation ownership and status.
--
-- This trigger checks reservation-linked orders.
-- A reservation must:
--
-- - Exist in the database.
-- - Belong to the ordering customer.
-- - Have confirmed status.
-- - Have a future booking date and time.
--
-- Legacy orders without reservation_id are preserved.

CREATE OR REPLACE FUNCTION
savoria_validate_order_reservation()

RETURNS TRIGGER

LANGUAGE plpgsql

AS $$

DECLARE

    selected_reservation RECORD;

BEGIN

    -- Preserve compatibility with existing orders.
    -- The checkout API will require reservation_id
    -- for newly placed orders.

    IF NEW.reservation_id IS NULL THEN

        RETURN NEW;

    END IF;


    -- Lock the selected reservation against concurrent
    -- status changes while the order is being created.

    SELECT
        id,
        customer_id,
        status,
        reservation_date,
        reservation_time

    INTO selected_reservation

    FROM restaurant_reservations

    WHERE id = NEW.reservation_id

    FOR SHARE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
        'The selected reservation does not exist.';

    END IF;


    -- Prevent linking to another customer's booking.

    IF selected_reservation.customer_id
       IS DISTINCT FROM NEW.customer_id THEN

        RAISE EXCEPTION
        'This reservation does not belong to the ordering customer.';

    END IF;


    -- Only confirmed reservations support preorders.

    IF selected_reservation.status <> 'confirmed' THEN

        RAISE EXCEPTION
        'Only confirmed reservations can be used for preorders.';

    END IF;


    -- Prevent ordering against an expired reservation.
    -- Restaurant local timezone: Pakistan.

    IF (
        selected_reservation.reservation_date
        +
        selected_reservation.reservation_time
    ) <= (
        NOW() AT TIME ZONE 'Asia/Karachi'
    ) THEN

        RAISE EXCEPTION
        'The selected reservation time has already passed.';

    END IF;


    RETURN NEW;

END;

$$;


-- 6. Attach the trigger to the orders table.
--
-- The trigger runs when a new order is inserted,
-- or its reservation/customer association changes.
--
-- It does not block ordinary order-status updates
-- after the reservation has started.

DROP TRIGGER IF EXISTS
savoria_order_reservation_guard
ON restaurant_orders;


CREATE TRIGGER
savoria_order_reservation_guard

BEFORE INSERT OR UPDATE OF
    reservation_id,
    customer_id

ON restaurant_orders

FOR EACH ROW

EXECUTE FUNCTION
savoria_validate_order_reservation();


COMMIT;


-- =====================================================
-- VERIFICATION
-- =====================================================

-- Check the newly added order column.

SELECT
    column_name,
    data_type,
    is_nullable

FROM information_schema.columns

WHERE table_name = 'restaurant_orders'
  AND column_name = 'reservation_id';


-- Check the foreign key.

SELECT
    conname,
    contype

FROM pg_constraint

WHERE conrelid = 'restaurant_orders'::regclass
  AND conname = 'savoria_order_reservation_fk';


-- Check the trigger.

SELECT
    tgname,
    tgenabled

FROM pg_trigger

WHERE tgrelid = 'restaurant_orders'::regclass
  AND tgname = 'savoria_order_reservation_guard';