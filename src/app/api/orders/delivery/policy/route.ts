import { NextResponse } from "next/server";

import { getDeliveryPolicy } from "@/lib/delivery-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const policy = getDeliveryPolicy();

    if (!policy.enabled) {
      return NextResponse.json(
        {
          enabled: false,
          message:
            "Home delivery is currently unavailable.",
        },
        {
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    return NextResponse.json(
      {
        enabled: true,
        city: policy.city,
        areas: policy.areas,
        openingTime: policy.openingTime,
        closingTime: policy.closingTime,
        minimumAdvanceMinutes:
          policy.minimumAdvanceMinutes,
        maximumAdvanceDays:
          policy.maximumAdvanceDays,
        deliveryFee: policy.deliveryFee,
        currency: "PKR",
        timeZone: "Asia/Karachi",
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Savoria delivery policy configuration error:",
      error
    );

    return NextResponse.json(
      {
        enabled: false,
        error:
          "Delivery configuration is unavailable.",
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}