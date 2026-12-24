import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

type Coordinates = {
  latitude: number;
  longitude: number;
};

type RouteDistanceRequest = {
  origin: Coordinates;
  destination: Coordinates;
};

function isValidCoordinates(value: unknown): value is Coordinates {
  if (!value || typeof value !== "object") {
    return false;
  }

  const coordinates = value as Record<string, unknown>;

  return (
    typeof coordinates.latitude === "number" &&
    typeof coordinates.longitude === "number" &&
    Number.isFinite(coordinates.latitude) &&
    Number.isFinite(coordinates.longitude) &&
    coordinates.latitude >= -90 &&
    coordinates.latitude <= 90 &&
    coordinates.longitude >= -180 &&
    coordinates.longitude <= 180
  );
}

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;

    if (!apiKey) {
      console.error("GOOGLE_MAPS_API_KEY is missing.");

      return NextResponse.json(
        { error: "Route calculation is not configured." },
        { status: 500 }
      );
    }

    let body: RouteDistanceRequest;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (
      !isValidCoordinates(body?.origin) ||
      !isValidCoordinates(body?.destination)
    ) {
      return NextResponse.json(
        { error: "Valid pickup and destination coordinates are required." },
        { status: 400 }
      );
    }

    const { origin, destination } = body;

    if (
      origin.latitude === destination.latitude &&
      origin.longitude === destination.longitude
    ) {
      return NextResponse.json(
        { error: "Pickup and destination cannot be the same." },
        { status: 400 }
      );
    }

    const googleResponse = await fetch(
      "https://routes.googleapis.com/directions/v2:computeRoutes",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "routes.distanceMeters",
        },
        body: JSON.stringify({
          origin: {
            location: {
              latLng: {
                latitude: origin.latitude,
                longitude: origin.longitude,
              },
            },
          },
          destination: {
            location: {
              latLng: {
                latitude: destination.latitude,
                longitude: destination.longitude,
              },
            },
          },
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_UNAWARE",
          units: "METRIC",
        }),
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      }
    );

    const googleData = await googleResponse.json();

    if (!googleResponse.ok) {
      console.error("Google Routes API error:", googleData);

      return NextResponse.json(
        { error: "Google Maps could not calculate this driving route." },
        { status: 502 }
      );
    }

    const distanceMeters = googleData?.routes?.[0]?.distanceMeters;

    if (
      typeof distanceMeters !== "number" ||
      !Number.isFinite(distanceMeters) ||
      distanceMeters <= 0
    ) {
      return NextResponse.json(
        { error: "No driving route was found for the selected addresses." },
        { status: 422 }
      );
    }

    const distanceKm = Math.round((distanceMeters / 1000) * 100) / 100;

    return NextResponse.json(
      { distanceKm },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Route distance calculation failed:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred while calculating the route." },
      { status: 500 }
    );
  }
}