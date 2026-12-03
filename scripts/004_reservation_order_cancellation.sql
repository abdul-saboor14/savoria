-- ============================================================
-- SAVORIA RESTAURANT
-- STEP 48.4 - RESERVATION AND PREORDER CANCELLATION
-- ============================================================
--
-- Rules:
--
-- 1. Pending food orders are automatically cancelled
--    when their associated reservation is cancelled.
--
-- 2. Reservations with confirmed, preparing, or completed
--    food orders cannot be cancelled.
--
-- 3. Previously cancelled orders remain unchanged.
--
-- 4. Existing customer, reservation, and order records
--    are preserved.
--
-- 5. Cancellation changes are atomic.
--
-- This migration does not delete any customer data.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Create the cancellation protection function.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION
savoria_handle_reservation_cancellation()

RETURNS TRIGGER

LANGUAGE plpgsql

AS $$

DECLARE

    blocking_order_count INTEGER;

BEGIN

    -- Only process an actual transition to cancelled.

    IF NEW.status IS DISTINCT FROM 'cancelled'
       OR OLD.status IS NOT DISTINCT FROM 'cancelled' THEN

        RETURN NEW;

    END IF;

    -- --------------------------------------------------------
    -- 2. Check for orders that require manual resolution.
    -- --------------------------------------------------------
    --
    -- Confirmed orders may already be accepted by staff.
    -- Preparing orders may already be in the kitchen.
    -- Completed orders must remain historically consistent.
    --
    -- Such reservations cannot be cancelled automatically.
    -- --------------------------------------------------------

    SELECT COUNT(*)::integer

    INTO blocking_order_count

    FROM restaurant_orders

    WHERE reservation_id = OLD.id

      AND status IN (
          'confirmed',
          'preparing',
          'completed'
      );

    IF blocking_order_count > 0 THEN

        RAISE EXCEPTION USING

            ERRCODE = 'P0001',

            MESSAGE =
                'This reservation has confirmed, preparing, or completed food orders. Resolve the linked orders before cancelling the reservation.';

    END IF;

    -- --------------------------------------------------------
    -- 3. Cancel pending preorders.
    -- --------------------------------------------------------
    --
    -- Only pending orders are automatically cancelled.
    -- Their order items remain stored for order history.
    -- --------------------------------------------------------

    UPDATE restaurant_orders

    SET
        status = 'cancelled',
        updated_at = NOW()

    WHERE reservation_id = OLD.id

      AND status = 'pending';

    RETURN NEW;

END;

$$;


-- ------------------------------------------------------------
-- 4. Attach the trigger to reservation status changes.
-- ------------------------------------------------------------

DROP TRIGGER IF EXISTS
savoria_reservation_order_cancellation
ON restaurant_reservations;


CREATE TRIGGER
savoria_reservation_order_cancellation

BEFORE UPDATE OF status

ON restaurant_reservations

FOR EACH ROW

WHEN (
    OLD.status IS DISTINCT FROM NEW.status
    AND NEW.status = 'cancelled'
)

EXECUTE FUNCTION
savoria_handle_reservation_cancellation();


-- ------------------------------------------------------------
-- 5. Add an index for linked order lookups.
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS
idx_savoria_orders_reservation_status

ON restaurant_orders (
    reservation_id,
    status
);


COMMIT;


-- ============================================================
-- VERIFICATION
-- ============================================================

-- Confirm that the trigger exists and is enabled.

SELECT
    tgname AS trigger_name,
    tgenabled AS enabled

FROM pg_trigger

WHERE tgrelid =
    'restaurant_reservations'::regclass

AND tgname =
    'savoria_reservation_order_cancellation';


-- Confirm that reservation-linked orders can be identified.

SELECT
    column_name,
    data_type

FROM information_schema.columns

WHERE table_name = 'restaurant_orders'

AND column_name IN (
    'reservation_id',
    'status'
)

ORDER BY column_name;