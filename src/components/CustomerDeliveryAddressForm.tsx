"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  Save,
  Truck,
} from "lucide-react";

type DeliveryAddress = {
  recipient_name: string;
  phone_number: string;
  address_line_1: string;
  address_line_2: string;
  area: string;
  city: string;
  postal_code: string;
  delivery_instructions: string;
};

const emptyAddress: DeliveryAddress = {
  recipient_name: "",
  phone_number: "",
  address_line_1: "",
  address_line_2: "",
  area: "",
  city: "",
  postal_code: "",
  delivery_instructions: "",
};

const inputClass =
  "w-full rounded-xl border border-[#D8CABC] " +
  "bg-white px-4 py-3.5 text-sm text-[#211A17] " +
  "outline-none transition focus:border-[#B96B4B] " +
  "focus:ring-2 focus:ring-[#B96B4B]/20 " +
  "disabled:cursor-not-allowed disabled:opacity-60";

const labelClass =
  "mb-2 block text-sm font-semibold text-[#332820]";

function normalizeAddress(
  value: Record<string, unknown>
): DeliveryAddress {
  const getString = (key: keyof DeliveryAddress) => {
    const field = value[key];

    return typeof field === "string" ? field : "";
  };

  return {
    recipient_name: getString("recipient_name"),
    phone_number: getString("phone_number"),
    address_line_1: getString("address_line_1"),
    address_line_2: getString("address_line_2"),
    area: getString("area"),
    city: getString("city"),
    postal_code: getString("postal_code"),
    delivery_instructions: getString(
      "delivery_instructions"
    ),
  };
}

export default function CustomerDeliveryAddressForm() {
  const [address, setAddress] =
    useState<DeliveryAddress>(emptyAddress);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAddress = useCallback(async () => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        "/api/account/delivery-address",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            "Unable to load your delivery address."
        );
      }

      if (
        data.address &&
        typeof data.address === "object" &&
        !Array.isArray(data.address)
      ) {
        setAddress(
          normalizeAddress(data.address)
        );
        setSaved(true);
      } else {
        setAddress(emptyAddress);
        setSaved(false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your address."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAddress();
  }, [loadAddress]);

  function updateField(
    field: keyof DeliveryAddress,
    value: string
  ) {
    setAddress((current) => ({
      ...current,
      [field]: value,
    }));

    setError("");
    setSuccess("");
  }

  async function saveAddress(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving || loading) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        "/api/account/delivery-address",
        {
          method: "PUT",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(address),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            "Unable to save your delivery address."
        );
      }

      if (data.address) {
        setAddress(
          normalizeAddress(data.address)
        );
      }

      setSaved(true);
      setSuccess(
        "Your delivery address has been saved successfully."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save your address."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] text-[#211A17]">
      {/* HEADER */}

      <div className="border-b border-[#E7D9CA] bg-[#F4EDE3] p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E8D7C9] text-[#B96B4B]">
              <MapPin size={24} />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#B96B4B]">
                Customer Account Settings
              </p>

              <h2 className="mt-2 font-serif text-3xl">
                Delivery Address
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadAddress()}
            disabled={saving || loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D8CABC] px-4 py-2.5 text-xs font-semibold transition hover:bg-white disabled:opacity-50"
          >
            <RefreshCw size={15} />
            Reload
          </button>
        </div>

        <p className="mt-5 max-w-2xl text-sm leading-7 text-[#80756D]">
          Save your home delivery details once.
          Your saved address can be reused for
          future food deliveries.
        </p>

        <div className="mt-5 flex items-center gap-2 text-sm">
          {loading ? (
            <>
              <Loader2
                size={17}
                className="animate-spin text-[#B96B4B]"
              />
              Loading saved address...
            </>
          ) : saved ? (
            <>
              <CheckCircle2
                size={18}
                className="text-green-700"
              />
              <span className="font-semibold text-green-800">
                Address saved
              </span>
            </>
          ) : (
            <>
              <Truck
                size={18}
                className="text-[#B96B4B]"
              />
              <span className="text-[#80756D]">
                No delivery address saved yet
              </span>
            </>
          )}
        </div>
      </div>

      {/* FORM */}

      <div className="p-6 md:p-8">
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-6 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
          >
            <CheckCircle2
              size={20}
              className="shrink-0"
            />
            {success}
          </div>
        )}

        <form
          onSubmit={saveAddress}
          className="space-y-6"
        >
          <fieldset
            disabled={loading || saving}
            className="space-y-6 disabled:opacity-70"
          >
            <div className="grid gap-5 md:grid-cols-2">
              {/* RECIPIENT */}

              <div>
                <label
                  htmlFor="delivery-recipient"
                  className={labelClass}
                >
                  Recipient Name *
                </label>

                <input
                  id="delivery-recipient"
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  autoComplete="name"
                  value={address.recipient_name}
                  onChange={(event) =>
                    updateField(
                      "recipient_name",
                      event.target.value
                    )
                  }
                  placeholder="Full name"
                  className={inputClass}
                />
              </div>

              {/* PHONE */}

              <div>
                <label
                  htmlFor="delivery-phone"
                  className={labelClass}
                >
                  Contact Number *
                </label>

                <input
                  id="delivery-phone"
                  type="tel"
                  required
                  maxLength={25}
                  autoComplete="tel"
                  value={address.phone_number}
                  onChange={(event) =>
                    updateField(
                      "phone_number",
                      event.target.value
                    )
                  }
                  placeholder="03XX XXXXXXX"
                  className={inputClass}
                />
              </div>
            </div>

            {/* PRIMARY ADDRESS */}

            <div>
              <label
                htmlFor="delivery-address-one"
                className={labelClass}
              >
                House Number and Street Address *
              </label>

              <input
                id="delivery-address-one"
                type="text"
                required
                minLength={5}
                maxLength={250}
                autoComplete="address-line1"
                value={address.address_line_1}
                onChange={(event) =>
                  updateField(
                    "address_line_1",
                    event.target.value
                  )
                }
                placeholder="House 25, Street 10"
                className={inputClass}
              />
            </div>

            {/* SECONDARY ADDRESS */}

            <div>
              <label
                htmlFor="delivery-address-two"
                className={labelClass}
              >
                Apartment, Floor or Landmark
                <span className="ml-2 font-normal text-[#80756D]">
                  (Optional)
                </span>
              </label>

              <input
                id="delivery-address-two"
                type="text"
                maxLength={250}
                autoComplete="address-line2"
                value={address.address_line_2}
                onChange={(event) =>
                  updateField(
                    "address_line_2",
                    event.target.value
                  )
                }
                placeholder="Near park, apartment 2"
                className={inputClass}
              />
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {/* AREA */}

              <div>
                <label
                  htmlFor="delivery-area"
                  className={labelClass}
                >
                  Area / Neighbourhood *
                </label>

                <input
                  id="delivery-area"
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  value={address.area}
                  onChange={(event) =>
                    updateField(
                      "area",
                      event.target.value
                    )
                  }
                  placeholder="Your area"
                  className={inputClass}
                />
              </div>

              {/* CITY */}

              <div>
                <label
                  htmlFor="delivery-city"
                  className={labelClass}
                >
                  City *
                </label>

                <input
                  id="delivery-city"
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  autoComplete="address-level2"
                  value={address.city}
                  onChange={(event) =>
                    updateField(
                      "city",
                      event.target.value
                    )
                  }
                  placeholder="Sargodha"
                  className={inputClass}
                />
              </div>

              {/* POSTAL CODE */}

              <div>
                <label
                  htmlFor="delivery-postal"
                  className={labelClass}
                >
                  Postal Code
                </label>

                <input
                  id="delivery-postal"
                  type="text"
                  maxLength={20}
                  autoComplete="postal-code"
                  value={address.postal_code}
                  onChange={(event) =>
                    updateField(
                      "postal_code",
                      event.target.value
                    )
                  }
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>
            </div>

            {/* INSTRUCTIONS */}

            <div>
              <label
                htmlFor="delivery-instructions"
                className={labelClass}
              >
                Delivery Instructions
                <span className="ml-2 font-normal text-[#80756D]">
                  (Optional)
                </span>
              </label>

              <textarea
                id="delivery-instructions"
                rows={4}
                maxLength={500}
                value={address.delivery_instructions}
                onChange={(event) =>
                  updateField(
                    "delivery_instructions",
                    event.target.value
                  )
                }
                placeholder="Gate number, directions or other information for the rider..."
                className={inputClass}
              />
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E7D9CA] pt-6">
            <p className="max-w-md text-xs leading-6 text-[#80756D]">
              Your address is stored securely with
              your customer account. You can update
              it whenever your delivery location changes.
            </p>

            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex items-center justify-center gap-3 rounded-xl bg-[#B96B4B] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:cursor-wait disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                  Saving Address...
                </>
              ) : (
                <>
                  <Save size={18} />
                  {saved
                    ? "Update Address"
                    : "Save Delivery Address"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}