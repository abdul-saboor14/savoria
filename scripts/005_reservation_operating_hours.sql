-- ============================================================
-- SAVORIA RESTAURANT
-- STEP 49.3 - RESERVATION OPERATING HOURS
-- ============================================================
--
-- Restaurant timezone: Asia/Karachi
-- Reservation duration: 90 minutes
--
-- Weekday numbering:
-- 0 = Sunday
-- 1 = Monday
-- 2 = Tuesday
-- 3 = Wednesday
-- 4 = Thursday
-- 5 = Friday
-- 6 = Saturday
--
-- This migration:
-- 1. Creates configurable reservation windows.
-- 2. Supports multiple windows on the same day.
-- 3. Validates new reservation requests.
-- 4. Preserves existing reservations.
--
-- IMPORTANT:
-- Until the first reservation window is configured,
-- existing reservation-hour behaviour is preserved.
--
-- Once any window exists, only active configured
-- windows permit new reservations.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. CREATE RESERVATION OPERATING HOURS TABLE
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS restaurant_reservation_windows (

    id BIGSERIAL PRIMARY KEY,

    weekday INTEGER NOT NULL
        CHECK (weekday BETWEEN 0 AND 6),

    window_name VARCHAR(100) NOT NULL,

    opens_at TIME NOT NULL,

    closes_at TIME NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT savoria_valid_reservation_window
        CHECK (closes_at > opens_at),

    CONSTRAINT savoria_unique_reservation_window
        UNIQUE (weekday, opens_at, closes_at)
);


-- ------------------------------------------------------------
-- 2. INDEX FOR RESERVATION WINDOW LOOKUPS
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS
idx_savoria_reservation_windows_weekday

ON restaurant_reservation_windows (
    weekday,
    is_active,
    opens_at,
    closes_at
);


-- ------------------------------------------------------------
-- 3. CREATE RESERVATION HOURS VALIDATION FUNCTION
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION
savoria_validate_reservation_hours()

RETURNS TRIGGER

LANGUAGE plpgsql

AS $$

DECLARE

    booking_weekday INTEGER;

    booking_start TIMESTAMP;

    booking_end TIMESTAMP;

    schedule_configured BOOLEAN;

    matching_window BOOLEAN;

BEGIN

    -- --------------------------------------------------------
    -- Only validate active reservation requests.
    -- Cancelled and completed bookings remain historical.
    -- --------------------------------------------------------

    IF NEW.status NOT IN ('pending', 'confirmed') THEN

        RETURN NEW;

    END IF;


    -- --------------------------------------------------------
    -- Determine whether the restaurant has configured
    -- any reservation operating windows.
    --
    -- Until configuration, preserve previous behaviour.
    -- --------------------------------------------------------

    SELECT EXISTS (

        SELECT 1
        FROM restaurant_reservation_windows

    )

    INTO schedule_configured;


    IF NOT schedule_configured THEN

        RETURN NEW;

    END IF;


    -- --------------------------------------------------------
    -- Calculate booking day and seating period.
    -- --------------------------------------------------------

    booking_weekday :=
        EXTRACT(
            DOW FROM NEW.reservation_date
        )::INTEGER;

    booking_start :=
        NEW.reservation_date
        + NEW.reservation_time;

    booking_end :=
        booking_start
        + INTERVAL '90 minutes';


    -- --------------------------------------------------------
    -- Check whether the complete booking fits inside
    -- an active reservation window.
    --
    -- A window from 18:00 to 22:00 allows the last
    -- 90-minute reservation to begin at 20:30.
    -- --------------------------------------------------------

    SELECT EXISTS (

        SELECT 1

        FROM restaurant_reservation_windows w

        WHERE w.weekday = booking_weekday

          AND w.is_active = TRUE

          AND booking_start >= (
              NEW.reservation_date
              + w.opens_at
          )

          AND booking_end <= (
              NEW.reservation_date
              + w.closes_at
          )

    )

    INTO matching_window;


    IF NOT matching_window THEN

        RAISE EXCEPTION USING

            ERRCODE = 'P0001',

            MESSAGE =
                'The requested reservation is outside the configured restaurant booking hours. Please select another time.';

    END IF;


    RETURN NEW;

END;

$$;


-- ------------------------------------------------------------
-- 4. ATTACH TRIGGER TO RESERVATIONS
-- ------------------------------------------------------------
--
-- Validates new reservations and changes to existing
-- reservation date or time.
--
-- Does not revalidate an existing booking simply
-- because the Main Admin updates its status.
--
-- This preserves the ability to confirm existing
-- requests after a schedule change.
-- ------------------------------------------------------------

DROP TRIGGER IF EXISTS
savoria_reservation_hours_guard

ON restaurant_reservations;


CREATE TRIGGER
savoria_reservation_hours_guard

BEFORE INSERT OR UPDATE OF
    reservation_date,
    reservation_time

ON restaurant_reservations

FOR EACH ROW

EXECUTE FUNCTION
savoria_validate_reservation_hours();


COMMIT;


-- ============================================================
-- VERIFICATION
-- ============================================================

-- Verify the table was created.

SELECT
    column_name,
    data_type,
    is_nullable

FROM information_schema.columns

WHERE table_name =
    'restaurant_reservation_windows'

ORDER BY ordinal_position;


-- Verify the trigger is enabled.

SELECT
    tgname AS trigger_name,
    tgenabled AS enabled

FROM pg_trigger

WHERE tgrelid =
    'restaurant_reservations'::regclass

AND tgname =
    'savoria_reservation_hours_guard';


-- View current reservation windows.
-- Initially empty until configured.

SELECT
    id,
    weekday,
    window_name,
    opens_at,
    closes_at,
    is_active

FROM restaurant_reservation_windows

ORDER BY
    weekday,
    opens_at;