import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GOOGLE_ROUTES_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "Routes API key is not configured." },
        { status: 500 }
      );
    }

    const body = await request.json();

    const pickup =
      typeof body.pickup === "string" ? body.pickup.trim() : "";

    const dropoff =
      typeof body.dropoff === "string" ? body.dropoff.trim() : "";

    if (
      !pickup ||
      !dropoff ||
      pickup.length > 300 ||
      dropoff.length > 300
    ) {
      return NextResponse.json(
        { error: "Valid pickup and destination addresses are required." },
        { status: 400 }
      );
    }

    if (pickup.toLowerCase() === dropoff.toLowerCase()) {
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
      }
    );

    if (!googleResponse.ok) {
      const googleError = await googleResponse.text();

      console.error("Google Routes API error:", googleError);

      return NextResponse.json(
        { error: "Google could not calculate this route." },
        { status: 502 }
      );
    }

    const result = await googleResponse.json();
    const route = result.routes?.[0];

    if (!route?.distanceMeters || !route?.duration) {
      return NextResponse.json(
        { error: "No valid route was found." },
        { status: 404 }
      );
    }

    const durationSeconds = Number.parseFloat(
      route.duration.replace("s", "")
    );

    if (
      !Number.isFinite(durationSeconds) ||
      durationSeconds <= 0
    ) {
      return NextResponse.json(
        { error: "Invalid route duration returned by Google." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      distanceMeters: route.distanceMeters,
      distanceKm: Number(
        (route.distanceMeters / 1000).toFixed(2)
      ),
      durationSeconds,
      durationMinutes: Math.ceil(durationSeconds / 60),
    });
  } catch (error) {
    console.error("Route calculation failed:", error);

    return NextResponse.json(
      { error: "Route calculation failed." },
      { status: 500 }
    );
  }
}