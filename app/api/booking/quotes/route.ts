import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  try {
    const apiKey =
      process.env.GOOGLE_ROUTES_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "Route service is not configured." },
        { status: 500 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const data = body as {
      pickup?: unknown;
      dropoff?: unknown;
      pickupLat?: unknown;
      pickupLng?: unknown;
      dropoffLat?: unknown;
      dropoffLng?: unknown;
      vehicleIds?: unknown;
    };

    const pickup =
      typeof data.pickup === "string"
        ? data.pickup.trim()
        : "";

    const dropoff =
      typeof data.dropoff === "string"
        ? data.dropoff.trim()
        : "";

    const ids = data.vehicleIds;

    const coordinateValues = [
      data.pickupLat,
      data.pickupLng,
      data.dropoffLat,
      data.dropoffLng,
    ];

    const hasAnyCoordinates = coordinateValues.some(
      (value) => value !== undefined && value !== null
    );

    const hasAllCoordinates = coordinateValues.every(
      (value) =>
        value !== undefined &&
        value !== null &&
        value !== ""
    );

    if (hasAnyCoordinates && !hasAllCoordinates) {
      return NextResponse.json(
        { error: "All route coordinates must be provided." },
        { status: 400 }
      );
    }

    let coordinates:
      | {
          pickupLat: number;
          pickupLng: number;
          dropoffLat: number;
          dropoffLng: number;
        }
      | null = null;

    if (hasAllCoordinates) {
      const [pickupLat, pickupLng, dropoffLat, dropoffLng] =
        coordinateValues.map(Number);

      if (
        !Number.isFinite(pickupLat) ||
        !Number.isFinite(pickupLng) ||
        !Number.isFinite(dropoffLat) ||
        !Number.isFinite(dropoffLng) ||
        pickupLat < -90 ||
        pickupLat > 90 ||
        dropoffLat < -90 ||
        dropoffLat > 90 ||
        pickupLng < -180 ||
        pickupLng > 180 ||
        dropoffLng < -180 ||
        dropoffLng > 180
      ) {
        return NextResponse.json(
          { error: "Invalid route coordinates." },
          { status: 400 }
        );
      }

      if (
        pickupLat === dropoffLat &&
        pickupLng === dropoffLng
      ) {
        return NextResponse.json(
          { error: "Pickup and dropoff locations must be different." },
          { status: 400 }
        );
      }

      coordinates = {
        pickupLat,
        pickupLng,
        dropoffLat,
        dropoffLng,
      };
    }

    if (
      !pickup ||
      !dropoff ||
      pickup.length > 300 ||
      dropoff.length > 300 ||
      pickup.toLowerCase() === dropoff.toLowerCase() ||
      !Array.isArray(ids) ||
      ids.length < 1 ||
      ids.length > 20 ||
      ids.some(
        (id) =>
          typeof id !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            id
          )
      ) ||
      new Set(ids).size !== ids.length
    ) {
      return NextResponse.json(
        { error: "Invalid route or vehicle selection." },
        { status: 400 }
      );
    }

    const vehicleIds = ids as string[];

    const [
      settings,
      minimumFare,
      vehicles,
      rules,
    ] = await Promise.all([
      prisma.companySettings.findUnique({
        where: { singletonKey: "default" },
      }),

      prisma.pricingRule.findFirst({
        where: {
          name: "General Minimum Fare",
          type: "MINIMUM_FARE",
          vehicleId: null,
          vehicleCategoryId: null,
          isActive: true,
        },
      }),

      prisma.vehicle.findMany({
        where: {
          id: { in: vehicleIds },
          status: "ACTIVE",
        },
        include: {
          category: true,
        },
      }),

      prisma.pricingRule.findMany({
        where: {
          type: "PER_KILOMETER",
          isActive: true,
          OR: [
            { vehicleId: { in: vehicleIds } },
            { vehicleId: null },
          ],
        },
      }),
    ]);

    if (!settings) {
      return NextResponse.json(
        { error: "Company pricing settings are missing." },
        { status: 500 }
      );
    }

    if (vehicles.length !== vehicleIds.length) {
      return NextResponse.json(
        { error: "One or more vehicles are unavailable." },
        { status: 404 }
      );
    }

    if (
      minimumFare &&
      minimumFare.currency !== settings.currency
    ) {
      return NextResponse.json(
        { error: "Minimum fare currency mismatch." },
        { status: 500 }
      );
    }

    // Calculate the driving route once for all requested vehicles.
    // Coordinates are preferred to preserve the exact selected places.
    const origin = coordinates
      ? {
          location: {
            latLng: {
              latitude: coordinates.pickupLat,
              longitude: coordinates.pickupLng,
            },
          },
        }
      : { address: pickup };

    const destination = coordinates
      ? {
          location: {
            latLng: {
              latitude: coordinates.dropoffLat,
              longitude: coordinates.dropoffLng,
            },
          },
        }
      : { address: dropoff };

    const routeResponse = await fetch(
      "https://routes.googleapis.com/directions/v2:computeRoutes",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "routes.distanceMeters,routes.duration",
        },
        body: JSON.stringify({
          origin,
          destination,
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_UNAWARE",
          computeAlternativeRoutes: false,
          languageCode: "en-CA",
          regionCode: "CA",
          units: "METRIC",
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!routeResponse.ok) {
      console.error(
        "Google Routes API error:",
        await routeResponse.text()
      );

      return NextResponse.json(
        { error: "Route calculation is temporarily unavailable." },
        { status: 502 }
      );
    }

    const routeData = await routeResponse.json();
    const route = routeData.routes?.[0];

    const distanceMeters = Number(route?.distanceMeters);

    const durationSeconds = Number.parseFloat(
      String(route?.duration ?? "").replace("s", "")
    );

    if (
      !Number.isFinite(distanceMeters) ||
      distanceMeters <= 0 ||
      !Number.isFinite(durationSeconds) ||
      durationSeconds <= 0
    ) {
      return NextResponse.json(
        { error: "No valid driving route was found." },
        { status: 404 }
      );
    }

    const distanceKm = distanceMeters / 1000;

    const warningKm =
      settings.longDistanceWarningKm.toNumber();

    const quotes = vehicles.map((vehicle) => {
      const rule =
        rules.find((r) => r.vehicleId === vehicle.id) ??
        rules.find(
          (r) =>
            r.vehicleId === null &&
            r.vehicleCategoryId === vehicle.categoryId
        );

      if (!rule) {
        return {
          vehicleId: vehicle.id,
          error: "No active price exists for this vehicle.",
        };
      }

      if (rule.currency !== settings.currency) {
        return {
          vehicleId: vehicle.id,
          error: "Vehicle price currency mismatch.",
        };
      }

      const distanceFareCents = Math.round(
        (distanceMeters * rule.amountCents) / 1000
      );

      const minimumFareCents =
        minimumFare?.amountCents ?? 0;

      const journeyFareCents = Math.max(
        distanceFareCents,
        minimumFareCents
      );

      const taxCents = Math.round(
        (journeyFareCents * settings.taxRateBasisPoints) /
          10000
      );

      const totalCents =
        journeyFareCents + taxCents;

      return {
        vehicleId: vehicle.id,
        vehicleName: `${vehicle.brand} ${vehicle.model}`,
        currency: settings.currency,

        distanceMeters,
        distanceKm: Number(distanceKm.toFixed(2)),

        durationSeconds,
        durationMinutes: Math.ceil(durationSeconds / 60),

        isLongDistance: distanceKm >= warningKm,
        longDistanceWarningKm: warningKm,

        distanceFareCents,
        minimumFareCents,
        journeyFareCents,

        extrasTotalCents: 0,
        subtotalCents: journeyFareCents,

        taxRateBasisPoints:
          settings.taxRateBasisPoints,

        taxCents,
        totalCents,
      };
    });

    return NextResponse.json({
      currency: settings.currency,
      distanceKm: Number(distanceKm.toFixed(2)),
      durationMinutes: Math.ceil(durationSeconds / 60),
      quotes,
    });
  } catch (error) {
    console.error("Batch booking quote error:", error);

    return NextResponse.json(
      { error: "Could not calculate vehicle prices." },
      { status: 500 }
    );
  }
}