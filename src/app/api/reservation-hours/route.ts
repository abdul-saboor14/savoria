import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";

import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESERVATION_DURATION_MINUTES = 90;
const SLOT_INTERVAL_MINUTES = 30;

type ReservationWindow = {
  id: string;
  weekday: number;
  window_name: string;
  opens_at: string;
  closes_at: string;
};

type ScheduleDay = {
  weekday: number;
  day_name: string;
  windows: ReservationWindow[];
};

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export async function GET() {
  try {
    // The public endpoint returns only active windows.
    // We also check whether any configuration exists,
    // including inactive windows, to distinguish an
    // unconfigured schedule from a fully closed schedule.

    const result = await db.execute(sql`
      SELECT
        id,
        weekday,
        window_name,

        TO_CHAR(
          opens_at,
          'HH24:MI'
        ) AS opens_at,

        TO_CHAR(
          closes_at,
          'HH24:MI'
        ) AS closes_at,

        is_active

      FROM restaurant_reservation_windows

      ORDER BY
        weekday ASC,
        opens_at ASC,
        id ASC
    `);

    const configured = result.rows.length > 0;

    const activeWindows: ReservationWindow[] =
      result.rows
        .filter((row) => row.is_active === true)
        .map((row) => ({
          id: String(row.id),
          weekday: Number(row.weekday),
          window_name: String(row.window_name),
          opens_at: String(row.opens_at),
          closes_at: String(row.closes_at),
        }));

    const schedule: ScheduleDay[] = DAYS.map(
      (dayName, weekday) => ({
        weekday,
        day_name: dayName,

        windows: activeWindows.filter(
          (window) =>
            window.weekday === weekday
        ),
      })
    );

    const configuredDays = schedule.filter(
      (day) => day.windows.length > 0
    ).length;

    return NextResponse.json(
      {
        configured,

        timezone: "Asia/Karachi",

        reservation_duration_minutes:
          RESERVATION_DURATION_MINUTES,

        slot_interval_minutes:
          SLOT_INTERVAL_MINUTES,

        windows: activeWindows,

        schedule,

        statistics: {
          active_windows: activeWindows.length,
          configured_days: configuredDays,
          closed_days: configured
            ? 7 - configuredDays
            : null,
        },

        message: !configured
          ? "The restaurant reservation schedule has not been configured yet."
          : activeWindows.length === 0
          ? "Online reservations are currently unavailable."
          : "Restaurant reservation hours loaded successfully.",
      },
      {
        status: 200,

        headers: {
          "Cache-Control":
            "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error(
      "Public reservation hours retrieval failed:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Unable to retrieve restaurant reservation hours.",
      },
      {
        status: 500,

        headers: {
          "Cache-Control":
            "no-store, max-age=0",
        },
      }
    );
  }
}