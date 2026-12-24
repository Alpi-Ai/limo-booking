import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type ExtraSelection = {
  id: string;
  quantity: number;
};

type QuoteRequestBody = {
  vehicleId?: unknown;
  pickup?: unknown;
  dropoff?: unknown;

  pickupPlaceId?: unknown;
  dropoffPlaceId?: unknown;

  pickupLat?: unknown;
  pickupLng?: unknown;
  dropoffLat?: unknown;
  dropoffLng?: unknown;

  extras?: unknown;
};

type Coordinates = {
  latitude: number;
  longitude: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidCoordinates(value: Coordinates): boolean {
  return (
    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&
    value.longitude >= -180 &&
    value.longitude <= 180
  );
}

function parseCoordinate(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    // 1. GOOGLE API KEY

    const googleApiKey = process.env.GOOGLE_ROUTES_API_KEY;

    if (!googleApiKey) {
      console.error("GOOGLE_ROUTES_API_KEY is missing.");

      return jsonError("Route service is not configured.", 500);
    }

    // 2. REQUEST BODY

    let body: QuoteRequestBody;

    try {
      const parsedBody: unknown = await request.json();

      if (!isRecord(parsedBody)) {
        return jsonError("Invalid request body.", 400);
      }

      body = parsedBody as QuoteRequestBody;
    } catch {
      return jsonError("Invalid request body.", 400);
    }

    const vehicleId =
      typeof body.vehicleId === "string" ? body.vehicleId.trim() : "";

    const pickup =
      typeof body.pickup === "string" ? body.pickup.trim() : "";

    const dropoff =
      typeof body.dropoff === "string" ? body.dropoff.trim() : "";

    const pickupPlaceId =
      typeof body.pickupPlaceId === "string"
        ? body.pickupPlaceId.trim()
        : "";

    const dropoffPlaceId =
      typeof body.dropoffPlaceId === "string"
        ? body.dropoffPlaceId.trim()
        : "";

    if (
      !vehicleId ||
      !pickup ||
      !dropoff ||
      pickup.length > 500 ||
      dropoff.length > 500 ||
      pickup.toLowerCase() === dropoff.toLowerCase()
    ) {
      return jsonError("Invalid booking information.", 400);
    }

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        vehicleId
      )
    ) {
      return jsonError("Invalid vehicle.", 400);
    }

    // 3. VALIDATE PLACE IDS AND COORDINATES

    if (
      (body.pickupPlaceId !== undefined &&
        typeof body.pickupPlaceId !== "string") ||
      (body.dropoffPlaceId !== undefined &&
        typeof body.dropoffPlaceId !== "string")
    ) {
      return jsonError("Invalid Google Places information.", 400);
    }

    if (
      pickupPlaceId.length > 300 ||
      dropoffPlaceId.length > 300
    ) {
      return jsonError("Invalid Google Places information.", 400);
    }

    const coordinateValues = [
      body.pickupLat,
      body.pickupLng,
      body.dropoffLat,
      body.dropoffLng,
    ];

    const hasAnyCoordinates = coordinateValues.some(
      (value) => value !== undefined && value !== null && value !== ""
    );

    let pickupCoordinates: Coordinates | null = null;
    let dropoffCoordinates: Coordinates | null = null;

    if (hasAnyCoordinates) {
      const pickupLatitude = parseCoordinate(body.pickupLat);
      const pickupLongitude = parseCoordinate(body.pickupLng);
      const dropoffLatitude = parseCoordinate(body.dropoffLat);
      const dropoffLongitude = parseCoordinate(body.dropoffLng);

      if (
        pickupLatitude === null ||
        pickupLongitude === null ||
        dropoffLatitude === null ||
        dropoffLongitude === null
      ) {
        return jsonError(
          "Complete pickup and destination coordinates are required.",
          400
        );
      }

      pickupCoordinates = {
        latitude: pickupLatitude,
        longitude: pickupLongitude,
      };

      dropoffCoordinates = {
        latitude: dropoffLatitude,
        longitude: dropoffLongitude,
      };

      if (
        !isValidCoordinates(pickupCoordinates) ||
        !isValidCoordinates(dropoffCoordinates)
      ) {
        return jsonError("Invalid journey coordinates.", 400);
      }

      const sameCoordinates =
        pickupCoordinates.latitude === dropoffCoordinates.latitude &&
        pickupCoordinates.longitude === dropoffCoordinates.longitude;

      if (sameCoordinates) {
        return jsonError(
          "Pickup and destination cannot be the same location.",
          400
        );
      }
    }

    // 4. VALIDATE EXTRAS

    const rawExtras = body.extras ?? [];

    if (
      !Array.isArray(rawExtras) ||
      rawExtras.length > 20 ||
      rawExtras.some(
        (item: unknown) =>
          !isRecord(item) ||
          typeof item.id !== "string" ||
          !item.id.trim() ||
          !Number.isInteger(item.quantity) ||
          (item.quantity as number) < 1 ||
          (item.quantity as number) > 100
      )
    ) {
      return jsonError("Invalid additional services.", 400);
    }

    const extras = rawExtras as ExtraSelection[];

    const uniqueIds = [...new Set(extras.map((item) => item.id))];

    if (uniqueIds.length !== extras.length) {
      return jsonError("Duplicate additional services.", 400);
    }

    // 5. LOAD VEHICLE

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
      return jsonError("Selected vehicle is unavailable.", 404);
    }

    // 6. FIND VEHICLE PRICE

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
      return jsonError(
        "No active price exists for this vehicle.",
        400
      );
    }

    if (
      !Number.isSafeInteger(pricingRule.amountCents) ||
      pricingRule.amountCents < 0
    ) {
      return jsonError(
        "Invalid vehicle pricing configuration.",
        500
      );
    }

    // 7. COMPANY SETTINGS

    const settings = await prisma.companySettings.findUnique({
      where: {
        singletonKey: "default",
      },
    });

    if (!settings) {
      return jsonError(
        "Company pricing settings are missing.",
        500
      );
    }

    if (pricingRule.currency !== settings.currency) {
      return jsonError(
        "Vehicle price currency does not match company currency.",
        500
      );
    }

    const longDistanceWarningKm =
      settings.longDistanceWarningKm.toNumber();

    if (
      !Number.isFinite(longDistanceWarningKm) ||
      longDistanceWarningKm <= 0
    ) {
      return jsonError(
        "Invalid long-distance pricing configuration.",
        500
      );
    }

    // 8. GOOGLE ROUTES API
    //
    // Selected Google Places coordinates are preferred.
    // Address-based routing remains available for older callers
    // that do not yet send coordinates.

    const origin = pickupCoordinates
      ? {
          location: {
            latLng: {
              latitude: pickupCoordinates.latitude,
              longitude: pickupCoordinates.longitude,
            },
          },
        }
      : {
          address: pickup,
        };

    const destination = dropoffCoordinates
      ? {
          location: {
            latLng: {
              latitude: dropoffCoordinates.latitude,
              longitude: dropoffCoordinates.longitude,
            },
          },
        }
      : {
          address: dropoff,
        };

    let googleResponse: Response;

    try {
      googleResponse = await fetch(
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
    } catch (error) {
      console.error("Google Routes API request failed:", error);

      return jsonError(
        "Route calculation is temporarily unavailable.",
        502
      );
    }

    if (!googleResponse.ok) {
      console.error(
        "Google Routes API error:",
        await googleResponse.text()
      );

      return jsonError(
        "Route calculation is temporarily unavailable.",
        502
      );
    }

    const googleData = await googleResponse.json();
    const route = googleData.routes?.[0];

    if (
      !route ||
      !Number.isFinite(route.distanceMeters) ||
      route.distanceMeters <= 0
    ) {
      return jsonError("No valid route was found.", 404);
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
      return jsonError("Invalid journey duration.", 502);
    }

    // 9. MINIMUM FARE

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
      !Number.isSafeInteger(minimumFareCents) ||
      minimumFareCents < 0
    ) {
      return jsonError(
        "Invalid minimum fare configuration.",
        500
      );
    }

    if (
      minimumFare &&
      minimumFare.currency !== settings.currency
    ) {
      return jsonError(
        "Minimum fare currency does not match company currency.",
        500
      );
    }

    // 10. DISTANCE FARE

    const distanceFareCents = Math.round(
      (distanceMeters * pricingRule.amountCents) / 1000
    );

    const journeyFareCents = Math.max(
      distanceFareCents,
      minimumFareCents
    );

    if (
      !Number.isSafeInteger(distanceFareCents) ||
      !Number.isSafeInteger(journeyFareCents)
    ) {
      return jsonError(
        "Calculated journey price is invalid.",
        500
      );
    }

    // 11. EXTRA SERVICES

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
        return jsonError(
          "An additional service is unavailable.",
          400
        );
      }

      for (const selection of extras) {
        const service = activeServices.find(
          (item) => item.id === selection.id
        );

        if (!service) {
          return jsonError(
            "An additional service was not found.",
            400
          );
        }

        if (service.currency !== settings.currency) {
          return jsonError(
            `${service.name} uses a different currency.`,
            500
          );
        }

        if (
          !Number.isSafeInteger(service.priceCents) ||
          service.priceCents < 0
        ) {
          return jsonError(
            `${service.name} has invalid pricing.`,
            500
          );
        }

        if (
          !Number.isInteger(service.maxQuantity) ||
          service.maxQuantity < 1 ||
          selection.quantity > service.maxQuantity
        ) {
          return jsonError(
            `${service.name}: quantity exceeds the limit.`,
            400
          );
        }

        const quantity =
          service.pricingType === "FIXED"
            ? 1
            : selection.quantity;

        const totalCents = service.priceCents * quantity;

        if (!Number.isSafeInteger(totalCents)) {
          return jsonError(
            "Additional service price is invalid.",
            500
          );
        }

        extrasTotalCents += totalCents;

        if (!Number.isSafeInteger(extrasTotalCents)) {
          return jsonError(
            "Additional services total is invalid.",
            500
          );
        }

        extraBreakdown.push({
          id: service.id,
          name: service.name,
          quantity,
          unitPriceCents: service.priceCents,
          totalCents,
        });
      }
    }

    // 12. SUBTOTAL AND TAX

    const subtotalCents =
      journeyFareCents + extrasTotalCents;

    if (!Number.isSafeInteger(subtotalCents)) {
      return jsonError("Booking subtotal is invalid.", 500);
    }

    const taxCents = Math.round(
      (subtotalCents * settings.taxRateBasisPoints) / 10000
    );

    const totalCents = subtotalCents + taxCents;

    if (
      !Number.isSafeInteger(taxCents) ||
      !Number.isSafeInteger(totalCents) ||
      totalCents <= 0
    ) {
      return jsonError("Booking total is invalid.", 500);
    }

    // 13. LONG DISTANCE WARNING
    //
    // The threshold itself is included.
    // Example: 250 km is long distance when threshold is 250 km.

    const isLongDistance =
      distanceKm >= longDistanceWarningKm;

    // 14. RESPONSE

    return NextResponse.json({
      currency: settings.currency,

      distanceMeters,
      distanceKm: Number(distanceKm.toFixed(2)),

      durationSeconds,
      durationMinutes: Math.ceil(durationSeconds / 60),

      isLongDistance,
      longDistanceWarningKm,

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