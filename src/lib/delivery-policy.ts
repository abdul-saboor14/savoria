import "server-only";

export type DeliveryAddressInput = {
  area: string;
  city: string;
};

export type DeliveryScheduleInput = {
  delivery_date: string;
  delivery_time: string;
};

export type DeliveryPolicy = {
  enabled: boolean;
  city: string;
  areas: string[];
  openingTime: string;
  closingTime: string;
  minimumAdvanceMinutes: number;
  maximumAdvanceDays: number;
  deliveryFee: number;
};

type ValidationResult =
  | {
      ok: true;
      deliveryFee: number;
    }
  | {
      ok: false;
      error: string;
    };

const DEFAULT_ADVANCE_MINUTES = 90;
const DEFAULT_ADVANCE_DAYS = 30;

// Pakistan Standard Time is UTC+05:00.
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;

function normalize(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("en")
    .replace(/\s+/g, " ");
}

function validTime(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) {
    return false;
  }

  const [hours, minutes] = value
    .split(":")
    .map(Number);

  return (
    hours >= 0 &&
    hours <= 23 &&
    minutes >= 0 &&
    minutes <= 59
  );
}

function timeToMinutes(value: string): number {
  const [hours, minutes] = value
    .split(":")
    .map(Number);

  return hours * 60 + minutes;
}

function parsePositiveInteger(
  value: string | undefined,
  fallback: number
): number {
  if (!value) return fallback;

  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number <= 0
  ) {
    throw new Error(
      "Invalid delivery policy integer configuration."
    );
  }

  return number;
}

function parseDeliveryFee(
  value: string | undefined
): number {
  if (value === undefined || value.trim() === "") {
    throw new Error(
      "SAVORIA_DELIVERY_FEE_PKR must be configured."
    );
  }

  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isSafeInteger(amount)
  ) {
    throw new Error(
      "Delivery fee must be a non-negative integer in PKR."
    );
  }

  return amount;
}

function parseDeliveryDateTime(
  date: string,
  time: string
): number | null {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !validTime(time)
  ) {
    return null;
  }

  const [year, month, day] = date
    .split("-")
    .map(Number);

  const [hour, minute] = time
    .split(":")
    .map(Number);

  const utcTimestamp =
    Date.UTC(
      year,
      month - 1,
      day,
      hour,
      minute
    ) - PAKISTAN_OFFSET_MS;

  const check = new Date(
    utcTimestamp + PAKISTAN_OFFSET_MS
  );

  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute
  ) {
    return null;
  }

  return utcTimestamp;
}

// ======================================================
// DELIVERY CONFIGURATION
// ======================================================
//
// Required environment variables:
//
// SAVORIA_DELIVERY_ENABLED=true
// SAVORIA_DELIVERY_CITY=your-city
// SAVORIA_DELIVERY_AREAS=area-one,area-two
// SAVORIA_DELIVERY_OPEN_TIME=12:00
// SAVORIA_DELIVERY_CLOSE_TIME=22:00
// SAVORIA_DELIVERY_FEE_PKR=200
//
// These are example values only.
//
// Do not enable delivery until the actual service
// locations, hours, and fee are confirmed.
//
// The system fails closed if configuration is missing.
// ======================================================

export function getDeliveryPolicy(): DeliveryPolicy {
  const enabled =
    process.env.SAVORIA_DELIVERY_ENABLED === "true";

  const city = (
    process.env.SAVORIA_DELIVERY_CITY ?? ""
  ).trim();

  const areas = (
    process.env.SAVORIA_DELIVERY_AREAS ?? ""
  )
    .split(",")
    .map((area) => area.trim())
    .filter(Boolean);

  const openingTime =
    process.env.SAVORIA_DELIVERY_OPEN_TIME ?? "";

  const closingTime =
    process.env.SAVORIA_DELIVERY_CLOSE_TIME ?? "";

  if (!enabled) {
    return {
      enabled: false,
      city,
      areas,
      openingTime,
      closingTime,
      minimumAdvanceMinutes:
        DEFAULT_ADVANCE_MINUTES,
      maximumAdvanceDays:
        DEFAULT_ADVANCE_DAYS,
      deliveryFee: 0,
    };
  }

  if (!city || areas.length === 0) {
    throw new Error(
      "Delivery city and service areas must be configured."
    );
  }

  if (
    !validTime(openingTime) ||
    !validTime(closingTime)
  ) {
    throw new Error(
      "Delivery opening and closing times must use HH:mm format."
    );
  }

  if (
    timeToMinutes(closingTime) <=
    timeToMinutes(openingTime)
  ) {
    throw new Error(
      "Delivery closing time must be later than opening time."
    );
  }

  return {
    enabled,
    city,
    areas,
    openingTime,
    closingTime,
    minimumAdvanceMinutes:
      parsePositiveInteger(
        process.env.SAVORIA_DELIVERY_MIN_ADVANCE_MINUTES,
        DEFAULT_ADVANCE_MINUTES
      ),
    maximumAdvanceDays:
      parsePositiveInteger(
        process.env.SAVORIA_DELIVERY_MAX_ADVANCE_DAYS,
        DEFAULT_ADVANCE_DAYS
      ),
    deliveryFee: parseDeliveryFee(
      process.env.SAVORIA_DELIVERY_FEE_PKR
    ),
  };
}

// ======================================================
// VALIDATE DELIVERY ADDRESS
// ======================================================

export function validateDeliveryAddress(
  address: DeliveryAddressInput,
  policy: DeliveryPolicy
): ValidationResult {
  if (!policy.enabled) {
    return {
      ok: false,
      error:
        "Home delivery is currently unavailable.",
    };
  }

  if (
    normalize(address.city) !==
    normalize(policy.city)
  ) {
    return {
      ok: false,
      error:
        "Home delivery is not available in your city.",
    };
  }

  const areaAllowed = policy.areas.some(
    (area) =>
      normalize(area) === normalize(address.area)
  );

  if (!areaAllowed) {
    return {
      ok: false,
      error:
        "Home delivery is not available in your selected area.",
    };
  }

  return {
    ok: true,
    deliveryFee: policy.deliveryFee,
  };
}

// ======================================================
// VALIDATE DELIVERY DATE AND TIME
// ======================================================

export function validateDeliverySchedule(
  input: DeliveryScheduleInput,
  policy: DeliveryPolicy,
  now: Date = new Date()
): ValidationResult {
  if (!policy.enabled) {
    return {
      ok: false,
      error:
        "Home delivery is currently unavailable.",
    };
  }

  const deliveryTimestamp = parseDeliveryDateTime(
    input.delivery_date,
    input.delivery_time
  );

  if (deliveryTimestamp === null) {
    return {
      ok: false,
      error:
        "Please choose a valid delivery date and time.",
    };
  }

  const requestedMinutes = timeToMinutes(
    input.delivery_time
  );

  const openingMinutes = timeToMinutes(
    policy.openingTime
  );

  const closingMinutes = timeToMinutes(
    policy.closingTime
  );

  if (
    requestedMinutes < openingMinutes ||
    requestedMinutes > closingMinutes
  ) {
    return {
      ok: false,
      error:
        `Delivery is available between ` +
        `${policy.openingTime} and ` +
        `${policy.closingTime} Pakistan time.`,
    };
  }

  const earliestTime =
    now.getTime() +
    policy.minimumAdvanceMinutes * 60_000;

  if (deliveryTimestamp < earliestTime) {
    return {
      ok: false,
      error:
        `Please schedule delivery at least ` +
        `${policy.minimumAdvanceMinutes} minutes ahead.`,
    };
  }

  const latestTime =
    now.getTime() +
    policy.maximumAdvanceDays *
      24 *
      60 *
      60_000;

  if (deliveryTimestamp > latestTime) {
    return {
      ok: false,
      error:
        `Delivery can be scheduled up to ` +
        `${policy.maximumAdvanceDays} days ahead.`,
    };
  }

  return {
    ok: true,
    deliveryFee: policy.deliveryFee,
  };
}

// ======================================================
// VALIDATE COMPLETE DELIVERY REQUEST
// ======================================================

export function validateDeliveryRequest(
  address: DeliveryAddressInput,
  schedule: DeliveryScheduleInput,
  policy: DeliveryPolicy,
  now: Date = new Date()
): ValidationResult {
  const addressCheck = validateDeliveryAddress(
    address,
    policy
  );

  if (!addressCheck.ok) {
    return addressCheck;
  }

  return validateDeliverySchedule(
    schedule,
    policy,
    now
  );
}