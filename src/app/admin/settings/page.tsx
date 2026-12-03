"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  FileText,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Store,
  UtensilsCrossed,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type RestaurantSettings = {
  restaurant_name: string;
  tagline: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  opening_hours: string;
};

const DEFAULT_SETTINGS: RestaurantSettings = {
  restaurant_name: "Savoria",
  tagline: "Beautiful food. Wonderful moments.",
  contact_email: "",
  contact_phone: "",
  address: "",
  opening_hours: "",
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

async function parseResponse(response: Response) {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.error ||
        `Request failed (${response.status}).`
    );
  }

  return data;
}

function formatUpdatedAt(value: string | null) {
  if (!value) {
    return "Not saved yet";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unavailable";
  }

  return date.toLocaleString("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function AdminSettingsPage() {
  const router = useRouter();

  const {
    data: session,
    isPending: sessionLoading,
  } = authClient.useSession();

  const role = session?.user.role ?? "user";

  const isAdmin =
    Boolean(session) && role === "admin";

  const [settings, setSettings] =
    useState<RestaurantSettings>({
      ...DEFAULT_SETTINGS,
    });

  const [savedSettings, setSavedSettings] =
    useState<RestaurantSettings>({
      ...DEFAULT_SETTINGS,
    });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [configured, setConfigured] = useState(false);
  const [updatedAt, setUpdatedAt] =
    useState<string | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const hasChanges =
    JSON.stringify(settings) !==
    JSON.stringify(savedSettings);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/admin/settings",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const data = await parseResponse(response);

      if (!data.settings) {
        throw new Error(
          "Restaurant settings could not be loaded."
        );
      }

      const loaded: RestaurantSettings = {
        restaurant_name:
          data.settings.restaurant_name ?? "Savoria",

        tagline:
          data.settings.tagline ?? "",

        contact_email:
          data.settings.contact_email ?? "",

        contact_phone:
          data.settings.contact_phone ?? "",

        address:
          data.settings.address ?? "",

        opening_hours:
          data.settings.opening_hours ?? "",
      };

      setSettings(loaded);
      setSavedSettings(loaded);

      setConfigured(data.configured === true);
      setUpdatedAt(data.settings.updated_at ?? null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionLoading) return;

    if (!session) {
      router.replace("/admin/login");
      return;
    }

    if (!isAdmin) {
      router.replace(
        role === "menu_editor"
          ? "/editor"
          : "/account/dashboard"
      );
      return;
    }

    void loadSettings();
  }, [
    sessionLoading,
    session,
    isAdmin,
    role,
    router,
    loadSettings,
  ]);

  function updateField(
    field: keyof RestaurantSettings,
    value: string
  ) {
    setSettings((current) => ({
      ...current,
      [field]: value,
    }));

    setNotice("");
  }

  async function handleSave(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving || loading) return;

    setError("");
    setNotice("");

    const payload: RestaurantSettings = {
      restaurant_name:
        settings.restaurant_name.trim(),

      tagline:
        settings.tagline.trim(),

      contact_email:
        settings.contact_email.trim(),

      contact_phone:
        settings.contact_phone.trim(),

      address:
        settings.address.trim(),

      opening_hours:
        settings.opening_hours.trim(),
    };

    if (
      payload.restaurant_name.length < 2 ||
      payload.restaurant_name.length > 150
    ) {
      setError(
        "Restaurant name must contain 2–150 characters."
      );
      return;
    }

    if (payload.tagline.length > 250) {
      setError(
        "Tagline cannot exceed 250 characters."
      );
      return;
    }

    if (payload.address.length > 500) {
      setError(
        "Address cannot exceed 500 characters."
      );
      return;
    }

    if (payload.opening_hours.length > 1000) {
      setError(
        "Opening hours cannot exceed 1000 characters."
      );
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        "/api/admin/settings",
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await parseResponse(response);

      const saved = data.settings;

      if (!saved) {
        throw new Error(
          "The server did not return saved settings."
        );
      }

      const newSettings: RestaurantSettings = {
        restaurant_name:
          saved.restaurant_name ?? "",

        tagline:
          saved.tagline ?? "",

        contact_email:
          saved.contact_email ?? "",

        contact_phone:
          saved.contact_phone ?? "",

        address:
          saved.address ?? "",

        opening_hours:
          saved.opening_hours ?? "",
      };

      setSettings(newSettings);
      setSavedSettings(newSettings);
      setConfigured(true);

      setUpdatedAt(saved.updated_at ?? null);

      setNotice(
        data.message ||
          "Restaurant settings saved successfully."
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function resetChanges() {
    if (saving) return;

    setSettings({ ...savedSettings });
    setError("");
    setNotice("Unsaved changes discarded.");
  }

  async function refreshSettings() {
    if (saving) return;

    if (
      hasChanges &&
      !window.confirm(
        "Discard unsaved changes and reload settings?"
      )
    ) {
      return;
    }

    setNotice("");
    await loadSettings();
  }

  useEffect(() => {
    if (!hasChanges) return;

    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };

    window.addEventListener(
      "beforeunload",
      warnBeforeLeaving
    );

    return () => {
      window.removeEventListener(
        "beforeunload",
        warnBeforeLeaving
      );
    };
  }, [hasChanges]);

  if (sessionLoading || !session || !isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F4ED] text-[#211A17]">
        <Loader2
          size={26}
          className="mr-3 animate-spin text-[#B96B4B]"
        />

        Verifying administrator access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F4ED] text-[#211A17]">
      {/* HEADER */}

      <header className="bg-[#211A17] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link
            href="/"
            className="font-serif text-4xl font-semibold"
          >
            Savoria
            <span className="text-[#D99B74]">.</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-5 text-sm">
            <Link
              href="/admin"
              className="flex items-center gap-2 text-[#E6D5C9] hover:text-white"
            >
              <ArrowLeft size={17} />
              Dashboard
            </Link>

            <Link
              href="/admin/menu"
              className="text-[#E6D5C9] hover:text-white"
            >
              Menu
            </Link>

            <Link
              href="/admin/reservations"
              className="text-[#E6D5C9] hover:text-white"
            >
              Reservations
            </Link>

            <span className="rounded-lg border border-[#B96B4B] px-4 py-2 text-xs font-bold text-[#E8B092]">
              Main Admin
            </span>
          </nav>
        </div>
      </header>

      {/* HERO */}

      <section className="relative overflow-hidden bg-[#30231E] px-6 py-16 text-white">
        <div className="pointer-events-none absolute -right-20 -top-36 h-96 w-96 rounded-full border border-[#B96B4B]/20" />

        <div className="relative mx-auto max-w-7xl">
          <p className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.25em] text-[#D99B74]">
            <Settings size={19} />
            Savoria Administration
          </p>

          <h1 className="font-serif text-5xl md:text-7xl">
            Restaurant{" "}
            <em className="text-[#D99B74]">
              Settings.
            </em>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-8 text-[#E8DCD3]">
            Manage your restaurant identity, contact
            information, and operating hours from one
            central administration workspace.
          </p>

          <div className="mt-8 flex items-center gap-3 text-xs text-[#D8BAA5]">
            <ShieldCheck size={19} />
            Main Administrator Access Only
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#B96B4B]">
              Restaurant Configuration
            </p>

            <h2 className="font-serif text-4xl">
              General Settings
            </h2>

            <p className="mt-4 text-sm text-[#80756D]">
              Last saved: {formatUpdatedAt(updatedAt)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void refreshSettings()}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D8C9BA] bg-white px-5 py-3.5 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? "animate-spin" : ""}
            />

            Refresh Settings
          </button>
        </div>

        {/* FEEDBACK */}

        {error && (
          <div
            role="alert"
            className="mb-8 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
          >
            <AlertCircle
              size={21}
              className="shrink-0"
            />

            <span className="flex-1">
              {error}
            </span>

            <button
              type="button"
              onClick={() => setError("")}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-8 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-5 text-sm text-green-800"
          >
            <CheckCircle2
              size={21}
              className="shrink-0"
            />

            <span className="flex-1">
              {notice}
            </span>

            <button
              type="button"
              onClick={() => setNotice("")}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {!configured && !loading && (
          <div className="mb-8 rounded-xl border border-amber-200 bg-amber-50 p-6">
            <div className="flex items-start gap-3">
              <AlertCircle
                size={21}
                className="shrink-0 text-amber-800"
              />

              <div>
                <p className="text-sm font-bold text-amber-900">
                  Initial Configuration
                </p>

                <p className="mt-2 text-sm leading-7 text-amber-800">
                  Restaurant settings have not been saved
                  yet. Complete the fields below and
                  save your configuration.
                </p>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex min-h-80 items-center justify-center gap-3">
            <Loader2
              size={27}
              className="animate-spin text-[#B96B4B]"
            />

            Loading restaurant settings...
          </div>
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* SETTINGS FORM */}

            <form
              onSubmit={(event) => void handleSave(event)}
              className="space-y-8"
            >
              {/* RESTAURANT IDENTITY */}

              <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
                <SectionHeading
                  icon={<Store size={24} />}
                  title="Restaurant Identity"
                  description="Manage the name and message associated with your restaurant."
                />

                <div className="space-y-6 p-7 md:p-8">
                  <TextField
                    id="restaurant-name"
                    label="Restaurant Name"
                    value={settings.restaurant_name}
                    onChange={(value) =>
                      updateField(
                        "restaurant_name",
                        value
                      )
                    }
                    placeholder="Savoria"
                    maxLength={150}
                    required
                    disabled={saving}
                  />

                  <TextField
                    id="restaurant-tagline"
                    label="Restaurant Tagline"
                    value={settings.tagline}
                    onChange={(value) =>
                      updateField("tagline", value)
                    }
                    placeholder="Beautiful food. Wonderful moments."
                    maxLength={250}
                    disabled={saving}
                  />
                </div>
              </section>

              {/* CONTACT INFORMATION */}

              <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
                <SectionHeading
                  icon={<Phone size={24} />}
                  title="Contact Information"
                  description="Keep the restaurant's public contact details organised."
                />

                <div className="space-y-6 p-7 md:p-8">
                  <TextField
                    id="restaurant-email"
                    label="Contact Email"
                    type="email"
                    value={settings.contact_email}
                    onChange={(value) =>
                      updateField(
                        "contact_email",
                        value
                      )
                    }
                    placeholder="contact@example.com"
                    maxLength={254}
                    disabled={saving}
                  />

                  <TextField
                    id="restaurant-phone"
                    label="Contact Phone"
                    type="tel"
                    value={settings.contact_phone}
                    onChange={(value) =>
                      updateField(
                        "contact_phone",
                        value
                      )
                    }
                    placeholder="+92 300 1234567"
                    maxLength={30}
                    disabled={saving}
                  />
                </div>
              </section>

              {/* LOCATION */}

              <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
                <SectionHeading
                  icon={<MapPin size={24} />}
                  title="Restaurant Location"
                  description="Enter the restaurant's physical address."
                />

                <div className="p-7 md:p-8">
                  <label
                    htmlFor="restaurant-address"
                    className="mb-3 block text-sm font-bold"
                  >
                    Restaurant Address
                  </label>

                  <textarea
                    id="restaurant-address"
                    rows={4}
                    maxLength={500}
                    value={settings.address}
                    onChange={(event) =>
                      updateField(
                        "address",
                        event.target.value
                      )
                    }
                    disabled={saving}
                    placeholder="Enter your complete restaurant address..."
                    className="w-full resize-y rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B] disabled:opacity-60"
                  />

                  <p className="mt-3 text-right text-xs text-[#80756D]">
                    {settings.address.length}/500 characters
                  </p>
                </div>
              </section>

              {/* OPENING HOURS */}

              <section className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
                <SectionHeading
                  icon={<Clock3 size={24} />}
                  title="Opening Hours"
                  description="Record the restaurant's regular operating schedule."
                />

                <div className="p-7 md:p-8">
                  <label
                    htmlFor="restaurant-hours"
                    className="mb-3 block text-sm font-bold"
                  >
                    Restaurant Operating Hours
                  </label>

                  <textarea
                    id="restaurant-hours"
                    rows={7}
                    maxLength={1000}
                    value={settings.opening_hours}
                    onChange={(event) =>
                      updateField(
                        "opening_hours",
                        event.target.value
                      )
                    }
                    disabled={saving}
                    placeholder={
                      "Monday - Thursday: 12:00 PM - 10:00 PM\nFriday: 2:00 PM - 11:00 PM\nSaturday - Sunday: 12:00 PM - 11:00 PM"
                    }
                    className="w-full resize-y rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm leading-7 outline-none focus:border-[#B96B4B] disabled:opacity-60"
                  />

                  <p className="mt-3 text-right text-xs text-[#80756D]">
                    {settings.opening_hours.length}/1000 characters
                  </p>

                  <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-5">
                    <AlertCircle
                      size={19}
                      className="mt-0.5 shrink-0 text-amber-800"
                    />

                    <p className="text-xs leading-7 text-amber-900">
                      These hours are currently descriptive
                      information. They do not automatically
                      restrict customer reservation times.
                      We'll connect operating hours to booking
                      validation in a separate step.
                    </p>
                  </div>
                </div>
              </section>

              {/* SAVE ACTIONS */}

              <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-6">
                <div>
                  <p className="text-sm font-bold">
                    {hasChanges
                      ? "You have unsaved changes."
                      : "All changes are saved."}
                  </p>

                  <p className="mt-2 text-xs text-[#80756D]">
                    Settings are stored in Neon PostgreSQL.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={resetChanges}
                    disabled={!hasChanges || saving}
                    className="rounded-lg border border-[#D8C9BA] px-5 py-3.5 text-sm font-semibold disabled:opacity-40"
                  >
                    Discard Changes
                  </button>

                  <button
                    type="submit"
                    disabled={saving || (!hasChanges && configured)}
                    className="inline-flex items-center justify-center gap-3 rounded-lg bg-[#B96B4B] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#A65B3C] disabled:opacity-50"
                  >
                    {saving ? (
                      <>
                        <Loader2
                          size={18}
                          className="animate-spin"
                        />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save size={18} />
                        Save Settings
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>

            {/* SIDEBAR */}

            <aside className="space-y-6 lg:sticky lg:top-6">
              {/* LIVE PREVIEW */}

              <div className="overflow-hidden rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8]">
                <div className="bg-[#211A17] p-7 text-white">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D99B74]">
                    Configuration Preview
                  </p>

                  <h3 className="mt-4 font-serif text-3xl">
                    Your Restaurant
                  </h3>
                </div>

                <div className="space-y-6 p-7">
                  <div>
                    <p className="text-xs text-[#80756D]">
                      Restaurant Name
                    </p>

                    <h4 className="mt-3 break-words font-serif text-3xl">
                      {settings.restaurant_name || "Savoria"}
                    </h4>

                    <p className="mt-2 text-sm italic text-[#B96B4B]">
                      {settings.tagline || "No tagline configured"}
                    </p>
                  </div>

                  <PreviewRow
                    icon={<Mail size={17} />}
                    label="Email"
                    value={
                      settings.contact_email ||
                      "Not configured"
                    }
                  />

                  <PreviewRow
                    icon={<Phone size={17} />}
                    label="Phone"
                    value={
                      settings.contact_phone ||
                      "Not configured"
                    }
                  />

                  <PreviewRow
                    icon={<MapPin size={17} />}
                    label="Address"
                    value={
                      settings.address ||
                      "Not configured"
                    }
                  />

                  <PreviewRow
                    icon={<Clock3 size={17} />}
                    label="Opening Hours"
                    value={
                      settings.opening_hours ||
                      "Not configured"
                    }
                  />

                  <p className="border-t border-[#E9DED3] pt-5 text-xs leading-6 text-[#80756D]">
                    This is a preview of the settings form,
                    not a live preview of the public website.
                  </p>
                </div>
              </div>

              {/* SECURITY */}

              <div className="rounded-2xl bg-[#211A17] p-7 text-white">
                <ShieldCheck
                  size={29}
                  className="text-[#D99B74]"
                />

                <h3 className="mt-5 font-serif text-2xl">
                  Administrator Protected
                </h3>

                <p className="mt-4 text-xs leading-7 text-[#C6B5A9]">
                  Only the Main Admin can modify restaurant
                  settings. Changes are validated by the
                  server before being saved.
                </p>
              </div>

              {/* SHORTCUTS */}

              <div className="rounded-2xl border border-[#E7D9CA] bg-[#FFFCF8] p-7">
                <h3 className="font-serif text-2xl">
                  Quick Navigation
                </h3>

                <div className="mt-6 space-y-3">
                  <SidebarLink
                    href="/admin"
                    icon={<Settings size={18} />}
                    label="Admin Dashboard"
                  />

                  <SidebarLink
                    href="/admin/menu"
                    icon={<UtensilsCrossed size={18} />}
                    label="Menu Management"
                  />

                  <SidebarLink
                    href="/admin/reservations"
                    icon={<FileText size={18} />}
                    label="Reservations"
                  />

                  <SidebarLink
                    href="/"
                    icon={<Globe size={18} />}
                    label="Public Website"
                  />
                </div>
              </div>
            </aside>
          </div>
        )}

        <div className="mt-12 border-t border-[#E7D9CA] pt-8">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#B96B4B]"
          >
            <ArrowLeft size={18} />
            Back to Admin Dashboard
          </Link>
        </div>
      </div>

      {/* FOOTER */}

      <footer className="bg-[#211A17] px-6 py-10 text-center text-[#E9DED2]">
        <Link
          href="/"
          className="font-serif text-4xl"
        >
          Savoria
          <span className="text-[#D99B74]">.</span>
        </Link>

        <p className="mt-5 text-xs text-[#BCAA9F]">
          Beautiful food. Wonderful moments.
        </p>

        <p className="mt-7 text-xs text-[#9D9088]">
          © {new Date().getFullYear()} Savoria.
          All rights reserved.
        </p>
      </footer>
    </main>
  );
}

function SectionHeading({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-4 border-b border-[#E9DED3] p-7 md:p-8">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F2E3D7] text-[#B96B4B]">
        {icon}
      </div>

      <div>
        <h3 className="font-serif text-2xl">
          {title}
        </h3>

        <p className="mt-3 text-sm leading-7 text-[#80756D]">
          {description}
        </p>
      </div>
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  maxLength,
  required = false,
  disabled = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  type?: string;
  maxLength: number;
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-3 block text-sm font-bold"
      >
        {label}
      </label>

      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) =>
          onChange(event.target.value)
        }
        placeholder={placeholder}
        maxLength={maxLength}
        required={required}
        disabled={disabled}
        className="w-full rounded-xl border border-[#D8C9BA] bg-white px-5 py-4 text-sm outline-none focus:border-[#B96B4B] disabled:opacity-60"
      />
    </div>
  );
}

function PreviewRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-1 shrink-0 text-[#B96B4B]">
        {icon}
      </div>

      <div className="min-w-0">
        <p className="text-xs text-[#80756D]">
          {label}
        </p>

        <p className="mt-2 whitespace-pre-line break-words text-sm font-semibold leading-7">
          {value}
        </p>
      </div>
    </div>
  );
}

function SidebarLink({
  href,
  icon,
  label,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-lg border border-[#E7D9CA] p-4 text-sm font-semibold transition hover:border-[#B96B4B] hover:bg-[#F4EDE3]"
    >
      <span className="text-[#B96B4B]">
        {icon}
      </span>

      {label}
    </Link>
  );
}