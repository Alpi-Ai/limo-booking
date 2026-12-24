"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

type FleetVehicle = {
  id: string;
  name: string;
  category: string;
  passengers: number;
  luggage: number;
  priceCents: number | null;
  image: string;
};

type Props = {
  vehicles: FleetVehicle[];
  tripData: Record<string, string>;
};

type VehicleQuote = {
  vehicleId: string;
  vehicleName?: string;
  currency?: string;
  distanceKm?: number;
  durationMinutes?: number;
  isLongDistance?: boolean;
  totalCents?: number;
  error?: string;
};

function getTripValue(
  data: Record<string, string>,
  keys: string[],
  fallback = ""
) {
  for (const key of keys) {
    const value = data[key]?.trim();

    if (value) {
      return value;
    }
  }

  return fallback;
}

function getPositiveNumber(value: string, fallback: number) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.max(0, Math.floor(parsed));
}

function isValidCoordinate(value: string, min: number, max: number) {
  if (!value.trim()) return false;

  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed >= min && parsed <= max;
}

function formatMoney(amountCents: number, currency = "CAD") {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
  }).format(amountCents / 100);
}

export default function FleetClient({ vehicles, tripData }: Props) {
  const router = useRouter();

  const [selectingVehicle, setSelectingVehicle] = useState<string | null>(
    null
  );

  const [quotes, setQuotes] = useState<Record<string, VehicleQuote>>({});
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  // RESERVATION DATA

  const passengers = Math.max(
    1,
    getPositiveNumber(
      getTripValue(tripData, [
        "passengers",
        "passenger",
        "passengerCount",
        "numberOfPassengers",
      ]),
      1
    )
  );

  const luggage = getPositiveNumber(
    getTripValue(tripData, [
      "luggage",
      "bags",
      "luggageCount",
      "numberOfBags",
    ]),
    0
  );

  const pickup = getTripValue(tripData, [
    "pickup",
    "pickupLocation",
    "origin",
  ]);

  const dropoff = getTripValue(tripData, [
    "dropoff",
    "dropoffLocation",
    "destination",
  ]);

  const date = getTripValue(tripData, ["date", "pickupDate"]);

  const time = getTripValue(tripData, [
    "time",
    "pickupTime",
    "departureTime",
  ]);

  const pickupLat = getTripValue(tripData, ["pickupLat"]);
  const pickupLng = getTripValue(tripData, ["pickupLng"]);
  const dropoffLat = getTripValue(tripData, ["dropoffLat"]);
  const dropoffLng = getTripValue(tripData, ["dropoffLng"]);

  const pickupPlaceId = getTripValue(tripData, ["pickupPlaceId"]);
  const dropoffPlaceId = getTripValue(tripData, ["dropoffPlaceId"]);

  const hasValidCoordinates =
    isValidCoordinate(pickupLat, -90, 90) &&
    isValidCoordinate(pickupLng, -180, 180) &&
    isValidCoordinate(dropoffLat, -90, 90) &&
    isValidCoordinate(dropoffLng, -180, 180);

  // VEHICLE FILTERING

  const availableVehicles = useMemo(
    () =>
      vehicles.filter(
        (vehicle) =>
          vehicle.passengers >= passengers &&
          vehicle.luggage >= luggage
      ),
    [vehicles, passengers, luggage]
  );

  // LOAD SERVER-CALCULATED VEHICLE QUOTES

  useEffect(() => {
    if (availableVehicles.length === 0) {
      setQuotes({});
      return;
    }

    if (
      !pickup ||
      !dropoff ||
      !pickupPlaceId ||
      !dropoffPlaceId ||
      !hasValidCoordinates
    ) {
      setQuoteError(
        "Your selected locations could not be verified. Please return to the booking form and select both addresses again."
      );
      setQuotes({});
      return;
    }

    const controller = new AbortController();

    async function loadQuotes() {
      setLoadingQuotes(true);
      setQuoteError("");
      setQuotes({});

      try {
        const response = await fetch("/api/booking/quotes", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          cache: "no-store",
          signal: controller.signal,
          body: JSON.stringify({
            pickup,
            dropoff,
            pickupLat: Number(pickupLat),
            pickupLng: Number(pickupLng),
            dropoffLat: Number(dropoffLat),
            dropoffLng: Number(dropoffLng),
            vehicleIds: availableVehicles.map((vehicle) => vehicle.id),
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to calculate vehicle prices."
          );
        }

        if (
          !Array.isArray(result.quotes) ||
          typeof result.distanceKm !== "number"
        ) {
          throw new Error("The server returned invalid vehicle quotes.");
        }

        const nextQuotes: Record<string, VehicleQuote> = {};

        for (const quote of result.quotes as VehicleQuote[]) {
          if (
            typeof quote.vehicleId !== "string" ||
            (!quote.error &&
              (!Number.isSafeInteger(quote.totalCents) ||
                (quote.totalCents ?? 0) <= 0))
          ) {
            continue;
          }

          nextQuotes[quote.vehicleId] = {
            ...quote,
            currency: result.currency || "CAD",
            distanceKm: result.distanceKm,
            durationMinutes: result.durationMinutes,
          };
        }

        setQuotes(nextQuotes);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setQuoteError(
          error instanceof Error
            ? error.message
            : "Unable to calculate vehicle prices."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingQuotes(false);
        }
      }
    }

    loadQuotes();

    return () => controller.abort();
  }, [
    availableVehicles,
    pickup,
    dropoff,
    pickupLat,
    pickupLng,
    dropoffLat,
    dropoffLng,
    pickupPlaceId,
    dropoffPlaceId,
    hasValidCoordinates,
  ]);

  // VEHICLE SELECTION

  function selectVehicle(vehicle: FleetVehicle) {
    try {
      if (selectingVehicle !== null) return;

      if (!pickup || !dropoff || !date || !time) {
        alert(
          "Your trip information is incomplete. Please return to the booking form and check your journey details."
        );
        return;
      }

      if (
        !pickupPlaceId ||
        !dropoffPlaceId ||
        !hasValidCoordinates
      ) {
        alert(
          "We could not verify your selected pickup and destination locations. Please select both addresses again using Google Places."
        );
        return;
      }

      const quote = quotes[vehicle.id];

      if (loadingQuotes) {
        alert("Please wait while we calculate your vehicle prices.");
        return;
      }

      if (!quote || quote.error || !Number.isSafeInteger(quote.totalCents)) {
        alert(
          quote?.error ||
            quoteError ||
            "A valid price is not available for this vehicle. Please try again."
        );
        return;
      }

      const distanceKm = getTripValue(tripData, ["distanceKm"]);

      if (
        !distanceKm ||
        !Number.isFinite(Number(distanceKm)) ||
        Number(distanceKm) <= 0
      ) {
        alert(
          "Your route distance could not be verified. Please return to the booking form and try again."
        );
        return;
      }

      const longDistanceConfirmed = getTripValue(tripData, [
        "longDistanceConfirmed",
      ]);

      if (
        (quote.isLongDistance || Number(distanceKm) >= 250) &&
        longDistanceConfirmed !== "true"
      ) {
        alert(
          "Please confirm your long-distance journey before selecting a vehicle."
        );
        return;
      }

      setSelectingVehicle(vehicle.id);

      const params = new URLSearchParams();

      // Preserve original reservation information.
      Object.entries(tripData).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          params.set(key, value);
        }
      });

      // Preserve the exact selected address text.
      params.set("pickup", pickup);
      params.set("dropoff", dropoff);

      // Preserve Google Places identifiers and coordinates.
      params.set("pickupPlaceId", pickupPlaceId);
      params.set("dropoffPlaceId", dropoffPlaceId);
      params.set("pickupLat", pickupLat);
      params.set("pickupLng", pickupLng);
      params.set("dropoffLat", dropoffLat);
      params.set("dropoffLng", dropoffLng);

      // Normalize reservation fields.
      params.set("date", date);
      params.set("time", time);
      params.set("passengers", String(passengers));
      params.set("luggage", String(luggage));
      params.set("distanceKm", distanceKm);
      params.set("longDistanceConfirmed", longDistanceConfirmed);

      // Selected vehicle.
      params.set("vehicle", vehicle.id);

      // Save selected vehicle and server quote.
      sessionStorage.setItem(
        "torontoRioSelectedVehicle",
        JSON.stringify({
          vehicleId: vehicle.id,
          vehicleName: vehicle.name,
          priceCents: quote.totalCents,
          currency: quote.currency || "CAD",
          distanceKm: quote.distanceKm,
          durationMinutes: quote.durationMinutes,
          savedAt: new Date().toISOString(),
        })
      );

      router.push(`/booking/details?${params.toString()}`);
    } catch (error) {
      console.error("Vehicle selection error:", error);

      setSelectingVehicle(null);

      alert(
        "Your vehicle selection could not be saved. Please try again."
      );
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f2ed] text-[#171717]">
      {/* HEADER */}

      <header className="border-b border-white/10 bg-[#111111] px-5 py-5 text-white sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link
            href="/"
            className="text-lg font-bold tracking-[0.18em] text-[#e3ae70]"
          >
            TORONTO RIO
          </Link>

          <span className="text-xs font-medium tracking-widest text-white/60">
            SECURE BOOKING
          </span>
        </div>
      </header>

      <section className="px-5 pb-20 pt-12 sm:px-8 md:pt-16">
        <div className="mx-auto max-w-6xl">
          {/* PAGE TITLE */}

          <div className="mb-9">
            <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#c59655]">
              Step 02 · Vehicle Selection
            </p>

            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Choose Your Vehicle
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#77716b]">
              Select the perfect vehicle for your journey. Travel in comfort,
              style and luxury with Toronto Rio.
            </p>
          </div>

          {/* TRIP SUMMARY */}

          <div className="mb-10 rounded-[24px] bg-[#111111] p-6 shadow-[0_12px_30px_rgba(0,0,0,0.12)] sm:p-8">
            <p className="mb-6 text-[11px] font-bold uppercase tracking-[0.22em] text-[#e3ae70]">
              Trip Summary
            </p>

            <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ["Pickup", pickup || "Not selected"],
                ["Destination", dropoff || "Not selected"],
                ["Date", date || "Not selected"],
                ["Time", time || "Not selected"],
                ["Passengers", String(passengers)],
                ["Luggage", String(luggage)],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-[#e3ae70]">{label}</p>

                  <p className="mt-2 break-words text-sm font-semibold text-white">
                    {value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* VEHICLES */}

          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-semibold">Available Vehicles</h2>

            <span className="text-xs text-[#77716b]">
              {availableVehicles.length} Vehicles
            </span>
          </div>

          {loadingQuotes && (
            <div className="mb-6 rounded-2xl border border-[#e8dfd5] bg-white p-5 text-sm text-[#77716b]">
              Calculating driving distance and vehicle prices...
            </div>
          )}

          {quoteError && (
            <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
              {quoteError}
            </div>
          )}

          {availableVehicles.length === 0 ? (
            <div className="rounded-2xl border border-[#e8dfd5] bg-white p-10 text-center">
              <h3 className="text-xl font-semibold">
                No Suitable Vehicles Found
              </h3>

              <p className="mt-3 text-sm text-[#77716b]">
                Please change your passenger or luggage selection.
              </p>

              <Link
                href="/#booking"
                className="mt-6 inline-flex rounded-full bg-[#111111] px-7 py-3 text-sm font-semibold text-white transition hover:bg-[#c59655]"
              >
                Edit Journey
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {availableVehicles.map((vehicle) => {
                const quote = quotes[vehicle.id];
                const hasQuote =
                  !!quote &&
                  !quote.error &&
                  Number.isSafeInteger(quote.totalCents) &&
                  (quote.totalCents ?? 0) > 0;

                return (
                  <article
                    key={vehicle.id}
                    className="group flex h-full flex-col overflow-hidden rounded-[14px] border border-white/[0.06] bg-[#111111] shadow-[0_8px_25px_rgba(0,0,0,0.10)] transition-all duration-300 hover:-translate-y-1 hover:border-[#e3ae70]/40 hover:shadow-[0_15px_35px_rgba(0,0,0,0.18)]"
                  >
                    <div className="relative h-[190px] w-full shrink-0 overflow-hidden border-b border-white/[0.06] bg-[#191919]">
                      <Image
                        src={vehicle.image}
                        alt={vehicle.name}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover object-center transition-transform duration-700 group-hover:scale-[1.04]"
                      />
                    </div>

                    <div className="flex flex-1 flex-col p-5 sm:p-6">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#e3ae70]">
                        {vehicle.category}
                      </p>

                      <h3 className="mt-2 min-h-[26px] text-[19px] font-semibold tracking-tight text-white">
                        {vehicle.name}
                      </h3>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-white/[0.09] bg-[#202020] px-3 py-1.5 text-[10px] font-medium text-white/75">
                          ♙ {vehicle.passengers} Passengers
                        </span>

                        <span className="rounded-full border border-white/[0.09] bg-[#202020] px-3 py-1.5 text-[10px] font-medium text-white/75">
                          ▣ {vehicle.luggage} Bags
                        </span>
                      </div>

                      <div className="my-5 h-px bg-white/[0.09]" />

                      <div className="mb-5">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-white/45">
                          Estimated journey total
                        </p>

                        <p className="mt-1 text-2xl font-bold tracking-tight text-[#e3ae70]">
                          {loadingQuotes
                            ? "Calculating..."
                            : hasQuote
                              ? formatMoney(
                                  quote.totalCents!,
                                  quote.currency || "CAD"
                                )
                              : "Price unavailable"}
                        </p>

                        {hasQuote && (
                          <p className="mt-1 text-xs text-white/50">
                            {quote.distanceKm?.toFixed(2)} km ·{" "}
                            {quote.durationMinutes} min · Taxes included
                          </p>
                        )}

                        {!loadingQuotes && quote?.error && (
                          <p className="mt-2 text-xs text-red-300">
                            {quote.error}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={
                          selectingVehicle !== null ||
                          loadingQuotes ||
                          !hasQuote
                        }
                        onClick={() => selectVehicle(vehicle)}
                        className="mt-auto flex h-11 w-full items-center justify-center rounded-full bg-[#e3ae70] px-5 text-xs font-semibold text-[#171717] transition-all duration-300 hover:bg-[#c58b48] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {selectingVehicle === vehicle.id
                          ? "Continuing..."
                          : loadingQuotes
                            ? "Calculating Price..."
                            : "Select Vehicle →"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* BACK BUTTON */}

          <div className="mt-10">
            <Link
              href="/#booking"
              className="text-sm font-semibold text-[#77716b] transition hover:text-[#b78343]"
            >
              ← Back to booking
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}