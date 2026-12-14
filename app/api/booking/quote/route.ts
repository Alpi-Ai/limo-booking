
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type ExtraSelection = {
  id: string;
  quantity: number;
};

export async function POST(request: NextRequest) {
  try {
    // 1. GOOGLE API KEY

    const googleApiKey = process.env.GOOGLE_ROUTES_API_KEY;

    if (!googleApiKey) {
      console.error("GOOGLE_ROUTES_API_KEY is missing.");

      return NextResponse.json(
        { error: "Route service is not configured." },
        { status: 500 }
      );
    }

    // 2. REQUEST BODY

    let body: any;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const vehicleId =
      typeof body.vehicleId === "string"
        ? body.vehicleId.trim()
        : "";

    const pickup =
      typeof body.pickup === "string"
        ? body.pickup.trim()
        : "";

    const dropoff =
      typeof body.dropoff === "string"
        ? body.dropoff.trim()
        : "";

    const rawExtras = body.extras ?? [];

    if (
      !vehicleId ||
      !pickup ||
      !dropoff ||
      pickup.length > 300 ||
      dropoff.length > 300 ||
      pickup.toLowerCase() === dropoff.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "Invalid booking information." },
        { status: 400 }
      );
    }

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        vehicleId
      )
    ) {
      return NextResponse.json(
        { error: "Invalid vehicle." },
        { status: 400 }
      );
    }

    // 3. VALIDATE EXTRAS

    if (
      !Array.isArray(rawExtras) ||
      rawExtras.length > 20 ||
      rawExtras.some(
        (item: any) =>
          !item ||
          typeof item.id !== "string" ||
          !item.id.trim() ||
          !Number.isInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > 100
      )
    ) {
      return NextResponse.json(
        { error: "Invalid additional services." },
        { status: 400 }
      );
    }

    const extras = rawExtras as ExtraSelection[];

    const uniqueIds = [...new Set(extras.map((item) => item.id))];

    if (uniqueIds.length !== extras.length) {
      return NextResponse.json(
        { error: "Duplicate additional services." },
        { status: 400 }
      );
    }

    // 4. LOAD VEHICLE

    const vehicle = await prisma.vehicle.findFirst({
      where: {
        id: vehicleId,
        status: "ACTIVE",
      },
      include: {
        category: true,
      },
    });

    if (!vehicle) {
      return NextResponse.json(
        { error: "Selected vehicle is unavailable." },
        { status: 404 }
      );
    }

    // 5. FIND VEHICLE PRICE

    let pricingRule = await prisma.pricingRule.findFirst({
      where: {
        vehicleId,
        type: "PER_KILOMETER",
        isActive: true,
      },
    });

    if (!pricingRule) {
      pricingRule = await prisma.pricingRule.findFirst({
        where: {
          vehicleCategoryId: vehicle.categoryId,
          vehicleId: null,
          type: "PER_KILOMETER",
          isActive: true,
        },
      });
    }

    if (!pricingRule) {
      return NextResponse.json(
        { error: "No active price exists for this vehicle." },
        { status: 400 }
      );
    }

    // 6. COMPANY SETTINGS

    const settings = await prisma.companySettings.findUnique({
      where: {
        singletonKey: "default",
      },
    });

    if (!settings) {
      return NextResponse.json(
        { error: "Company pricing settings are missing." },
        { status: 500 }
      );
    }

    if (pricingRule.currency !== settings.currency) {
      return NextResponse.json(
        { error: "Vehicle price currency does not match company currency." },
        { status: 500 }
      );
    }

    // 7. GOOGLE ROUTES API

    const googleResponse = await fetch(
      "https://routes.googleapis.com/directions/v2:computeRoutes",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": googleApiKey,
          "X-Goog-FieldMask":
            "routes.distanceMeters,routes.duration",
        },
        body: JSON.stringify({
          origin: {
            address: pickup,
          },
          destination: {
            address: dropoff,
          },
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_AWARE",
          computeAlternativeRoutes: false,
          languageCode: "en-CA",
          regionCode: "CA",
          units: "METRIC",
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!googleResponse.ok) {
      console.error(
        "Google Routes API error:",
        await googleResponse.text()
      );

      return NextResponse.json(
        { error: "Route calculation is temporarily unavailable." },
        { status: 502 }
      );
    }

    const googleData = await googleResponse.json();
    const route = googleData.routes?.[0];

    if (
      !route ||
      !Number.isFinite(route.distanceMeters) ||
      route.distanceMeters <= 0
    ) {
      return NextResponse.json(
        { error: "No valid route was found." },
        { status: 404 }
      );
    }

    const distanceMeters = route.distanceMeters;
    const distanceKm = distanceMeters / 1000;

    const durationSeconds = Number.parseFloat(
      String(route.duration).replace("s", "")
    );

    if (
      !Number.isFinite(durationSeconds) ||
      durationSeconds <= 0
    ) {
      return NextResponse.json(
        { error: "Invalid journey duration." },
        { status: 502 }
      );
    }

    // 8. MINIMUM FARE

    const minimumFare = await prisma.pricingRule.findFirst({
      where: {
        name: "General Minimum Fare",
        type: "MINIMUM_FARE",
        vehicleId: null,
        vehicleCategoryId: null,
        isActive: true,
      },
    });

    const minimumFareCents = minimumFare?.amountCents ?? 0;

    if (
      minimumFare &&
      minimumFare.currency !== settings.currency
    ) {
      return NextResponse.json(
        { error: "Minimum fare currency does not match company currency." },
        { status: 500 }
      );
    }

    // 9. DISTANCE FARE

    const distanceFareCents = Math.round(
      (distanceMeters * pricingRule.amountCents) / 1000
    );

    const journeyFareCents = Math.max(
      distanceFareCents,
      minimumFareCents
    );

    // 10. EXTRA SERVICES

    let extrasTotalCents = 0;

    const extraBreakdown: {
      id: string;
      name: string;
      quantity: number;
      unitPriceCents: number;
      totalCents: number;
    }[] = [];

    if (extras.length > 0) {
      const activeServices = await prisma.extraService.findMany({
        where: {
          id: {
            in: uniqueIds,
          },
          isActive: true,
        },
      });

      if (activeServices.length !== uniqueIds.length) {
        return NextResponse.json(
          { error: "An additional service is unavailable." },
          { status: 400 }
        );
      }

      for (const selection of extras) {
        const service = activeServices.find(
          (item) => item.id === selection.id
        );

        if (!service) {
          return NextResponse.json(
            { error: "An additional service was not found." },
            { status: 400 }
          );
        }

        if (service.currency !== settings.currency) {
          return NextResponse.json(
            {
              error: `${service.name} uses a different currency.`,
            },
            { status: 500 }
          );
        }

        if (selection.quantity > service.maxQuantity) {
          return NextResponse.json(
            {
              error: `${service.name}: quantity exceeds the limit.`,
            },
            { status: 400 }
          );
        }

        const quantity =
          service.pricingType === "FIXED"
            ? 1
            : selection.quantity;

        const totalCents =
          service.priceCents * quantity;

        extrasTotalCents += totalCents;

        extraBreakdown.push({
          id: service.id,
          name: service.name,
          quantity,
          unitPriceCents: service.priceCents,
          totalCents,
        });
      }
    }

    // 11. SUBTOTAL AND TAX

    const subtotalCents =
      journeyFareCents + extrasTotalCents;

    const taxCents = Math.round(
      (subtotalCents * settings.taxRateBasisPoints) / 10000
    );

    const totalCents = subtotalCents + taxCents;

    // 12. LONG DISTANCE WARNING

    const isLongDistance =
    distanceKm > settings.longDistanceWarningKm.toNumber();

    // 13. RESPONSE

    return NextResponse.json({
      currency: settings.currency,

      distanceMeters,
      distanceKm: Number(distanceKm.toFixed(2)),

      durationSeconds,
      durationMinutes: Math.ceil(durationSeconds / 60),

      isLongDistance,
      longDistanceWarningKm: settings.longDistanceWarningKm,

      breakdown: {
        vehicleName: `${vehicle.brand} ${vehicle.model}`,

        ratePerKmCents: pricingRule.amountCents,

        distanceFareCents,
        minimumFareCents,
        journeyFareCents,

        extrasTotalCents,
        subtotalCents,

        taxRateBasisPoints: settings.taxRateBasisPoints,
        taxCents,

        totalCents,
      },

      extras: extraBreakdown,
    });
  } catch (error) {
    console.error("Booking quote error:", error);

    return NextResponse.json(
      { error: "Could not calculate booking price." },
      { status: 500 }
    );
  }
}
