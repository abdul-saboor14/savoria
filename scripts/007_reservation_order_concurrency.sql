-- ============================================================
-- SAVORIA RESTAURANT
-- STEP 50.4 - RESERVATION AND ORDER CONCURRENCY
-- ============================================================
--
-- PURPOSE:
--
-- Strengthen consistency between:
--
-- 1. Customer reservation cancellations
-- 2. Admin reservation cancellations
-- 3. Staff food-order status updates
-- 4. Linked pending preorders
--
-- Existing records are preserved.
-- No tables or columns are deleted.
--
-- This migration replaces the cancellation function
-- created during Step 48.4.
--
-- ============================================================

BEGIN;

-- ============================================================
-- 1. STRENGTHEN RESERVATION CANCELLATION
-- ============================================================

CREATE OR REPLACE FUNCTION
savoria_handle_reservation_cancellation()

RETURNS TRIGGER

LANGUAGE plpgsql

AS $$

BEGIN

    -- Only handle transitions to cancelled.

    IF NEW.status IS DISTINCT FROM 'cancelled'
       OR OLD.status IS NOT DISTINCT FROM 'cancelled'
    THEN

        RETURN NEW;

    END IF;


    -- --------------------------------------------------------
    -- Lock linked orders before evaluating their status.
    --
    -- This makes concurrent order-status updates wait
    -- while cancellation processes those orders.
    --
    -- A staff update that already holds an order lock
    -- must complete before this transaction can lock
    -- and evaluate that same order.
    -- --------------------------------------------------------

    PERFORM o.id

    FROM restaurant_orders o

    WHERE o.reservation_id = OLD.id

    ORDER BY o.id

    FOR UPDATE;


    -- --------------------------------------------------------
    -- Block cancellation when an order has advanced
    -- beyond the pending stage.
    --
    -- Completed orders are retained as historical records.
    -- --------------------------------------------------------

    IF EXISTS (

        SELECT 1

        FROM restaurant_orders o

        WHERE o.reservation_id = OLD.id

          AND o.status IN (
              'confirmed',
              'preparing',
              'completed'
          )

    ) THEN

        RAISE EXCEPTION USING

            ERRCODE = 'P0001',

            MESSAGE =
                'Reservation cancellation blocked: a linked food order is confirmed, preparing, or completed. Resolve the order first.';

    END IF;


    -- --------------------------------------------------------
    -- Automatically cancel pending preorders.
    --
    -- Order items and historical records remain intact.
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


-- ============================================================
-- 2. PROTECT FOOD-ORDER STATUS TRANSITIONS
-- ============================================================

CREATE OR REPLACE FUNCTION
savoria_guard_order_status_changes()

RETURNS TRIGGER

LANGUAGE plpgsql

AS $$

DECLARE

    linked_reservation_status TEXT;

BEGIN

    -- --------------------------------------------------------
    -- A cancelled order cannot be reactivated.
    -- --------------------------------------------------------

    IF OLD.status = 'cancelled'
       AND NEW.status <> 'cancelled'
    THEN

        RAISE EXCEPTION USING

            ERRCODE = 'P0001',

            MESSAGE =
                'Cancelled food orders cannot be reactivated.';

    END IF;


    -- --------------------------------------------------------
    -- Preserve legacy orders without a reservation.
    --
    -- These records existed before reservation-linked
    -- preordering was introduced.
    -- --------------------------------------------------------

    IF NEW.reservation_id IS NULL THEN

        RETURN NEW;

    END IF;


    -- --------------------------------------------------------
    -- Allow cancellation of an order regardless of
    -- reservation status.
    --
    -- This is needed when the reservation cancellation
    -- trigger automatically cancels pending orders.
    -- --------------------------------------------------------

    IF NEW.status = 'cancelled' THEN

        RETURN NEW;

    END IF;


    -- --------------------------------------------------------
    -- Validate the associated reservation.
    --
    -- No new lock is taken on the reservation here.
    -- Lock ordering is controlled by the cancellation
    -- trigger, which locks linked order rows.
    -- --------------------------------------------------------

    SELECT r.status::TEXT

    INTO linked_reservation_status

    FROM restaurant_reservations r

    WHERE r.id = NEW.reservation_id;


    IF linked_reservation_status IS NULL THEN

        RAISE EXCEPTION USING

            ERRCODE = 'P0001',

            MESSAGE =
                'The linked reservation no longer exists.';

    END IF;


    IF linked_reservation_status = 'cancelled' THEN

        RAISE EXCEPTION USING

            ERRCODE = 'P0001',

            MESSAGE =
                'Cannot activate or update an active food order for a cancelled reservation.';

    END IF;


    RETURN NEW;

END;

$$;


-- ============================================================
-- 3. ATTACH ORDER STATUS PROTECTION
-- ============================================================

DROP TRIGGER IF EXISTS
savoria_order_status_guard

ON restaurant_orders;


CREATE TRIGGER
savoria_order_status_guard

BEFORE UPDATE OF status

ON restaurant_orders

FOR EACH ROW

WHEN (
    OLD.status IS DISTINCT FROM NEW.status
)

EXECUTE FUNCTION
savoria_guard_order_status_changes();


-- ============================================================
-- 4. VERIFY RESERVATION CANCELLATION TRIGGER
-- ============================================================
--
-- The earlier Step 48.4 trigger is reused.
-- We recreate it to ensure that it points to the
-- latest cancellation function.
-- ============================================================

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


COMMIT;


-- ============================================================
-- VERIFICATION
-- ============================================================

-- Verify both triggers exist and are enabled.

SELECT
    tgname AS trigger_name,
    tgenabled AS enabled

FROM pg_trigger

WHERE (
    tgrelid = 'restaurant_orders'::regclass

    OR tgrelid =
       'restaurant_reservations'::regclass
)

AND tgname IN (
    'savoria_order_status_guard',
    'savoria_reservation_order_cancellation'
)

ORDER BY tgname;


-- Check existing order status distribution.

SELECT
    status,
    COUNT(*) AS total_orders

FROM restaurant_orders

GROUP BY status

ORDER BY status;


-- Check existing reservations.

SELECT
    status,
    COUNT(*) AS total_reservations

FROM restaurant_reservations

GROUP BY status

ORDER BY status;