-- =========================================================
-- SAVORIA — CUSTOMER DELIVERY ADDRESSES
-- STEP 50.20A
-- =========================================================
--
-- Each customer can save one default delivery address.
-- Existing customer accounts remain unchanged.
-- Existing reservations and orders remain unchanged.
--
-- Run this migration once in Neon SQL Editor.
-- =========================================================

BEGIN;

CREATE TABLE IF NOT EXISTS
  customer_delivery_addresses (

    id BIGSERIAL PRIMARY KEY,

    customer_id TEXT NOT NULL UNIQUE,

    recipient_name VARCHAR(150) NOT NULL,

    phone_number VARCHAR(25) NOT NULL,

    address_line_1 VARCHAR(250) NOT NULL,

    address_line_2 VARCHAR(250),

    area VARCHAR(150) NOT NULL,

    city VARCHAR(150) NOT NULL,

    postal_code VARCHAR(20),

    delivery_instructions VARCHAR(500),

    created_at TIMESTAMPTZ NOT NULL
      DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL
      DEFAULT NOW(),

    CONSTRAINT fk_delivery_address_customer
      FOREIGN KEY (customer_id)
      REFERENCES "user"(id)
      ON DELETE CASCADE,

    CONSTRAINT chk_recipient_name
      CHECK (
        LENGTH(TRIM(recipient_name)) >= 2
      ),

    CONSTRAINT chk_delivery_phone
      CHECK (
        LENGTH(TRIM(phone_number)) >= 7
      ),

    CONSTRAINT chk_address_line_1
      CHECK (
        LENGTH(TRIM(address_line_1)) >= 5
      ),

    CONSTRAINT chk_delivery_area
      CHECK (
        LENGTH(TRIM(area)) >= 2
      ),

    CONSTRAINT chk_delivery_city
      CHECK (
        LENGTH(TRIM(city)) >= 2
      )
  );

CREATE INDEX IF NOT EXISTS
  idx_customer_delivery_addresses_customer
ON customer_delivery_addresses (customer_id);

COMMIT;

-- =========================================================
-- VERIFICATION
-- =========================================================

SELECT
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_name = 'customer_delivery_addresses'
ORDER BY ordinal_position;