"use client";

import { useEffect, useRef, useState } from "react";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

type SelectedPlace = {
  address: string;
  latitude: number;
  longitude: number;
};

type PlaceSuggestion = {
  placePrediction: any;
};

export default function BookingForm() {
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTime, setPickupTime] = useState("");

  const [pickupText, setPickupText] = useState("");
  const [dropoffText, setDropoffText] = useState("");

  const [pickup, setPickup] = useState<SelectedPlace | null>(null);
  const [dropoff, setDropoff] = useState<SelectedPlace | null>(null);

  const [pickupSuggestions, setPickupSuggestions] = useState<PlaceSuggestion[]>([]);
  const [dropoffSuggestions, setDropoffSuggestions] = useState<PlaceSuggestion[]>([]);

  const [mapsReady, setMapsReady] = useState(false);
  const [mapsError, setMapsError] = useState("");

  const [activeField, setActiveField] = useState<"pickup" | "dropoff" | null>(null);

  const placesLibrary = useRef<any>(null);
  const pickupToken = useRef<any>(null);
  const dropoffToken = useRef<any>(null);

  const pickupRequestId = useRef(0);
  const dropoffRequestId = useRef(0);

  const today = new Date().toISOString().split("T")[0];

  // GOOGLE PLACES INITIALIZATION

  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

    if (!apiKey) {
      setMapsError("Google Maps API key is missing.");
      return;
    }

    let cancelled = false;

    async function initializePlaces() {
      try {
        setOptions({
          key: apiKey!,
          v: "weekly",
        });

        const places = await importLibrary("places") as any;

        if (cancelled) return;

        placesLibrary.current = places;

        pickupToken.current = new places.AutocompleteSessionToken();
        dropoffToken.current = new places.AutocompleteSessionToken();

        setMapsReady(true);
      } catch (error) {
        console.error("Google Places initialization error:", error);
        setMapsError("Google address suggestions could not be loaded.");
      }
    }

    initializePlaces();

    return () => {
      cancelled = true;
    };
  }, []);

  // PICKUP SUGGESTIONS

  useEffect(() => {
    if (!mapsReady || !placesLibrary.current || pickupText.trim().length < 3) {
      setPickupSuggestions([]);
      return;
    }

    const requestId = ++pickupRequestId.current;

    const timer = setTimeout(async () => {
      try {
        const { suggestions } =
          await placesLibrary.current.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: pickupText,
            sessionToken: pickupToken.current,
            region: "ca",
            language: "en",
          });

        if (requestId !== pickupRequestId.current) return;

        setPickupSuggestions(
          suggestions.filter((item: any) => item.placePrediction)
        );
      } catch (error) {
        console.error("Pickup suggestions error:", error);
        setPickupSuggestions([]);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [pickupText, mapsReady]);

  // DROPOFF SUGGESTIONS

  useEffect(() => {
    if (!mapsReady || !placesLibrary.current || dropoffText.trim().length < 3) {
      setDropoffSuggestions([]);
      return;
    }

    const requestId = ++dropoffRequestId.current;

    const timer = setTimeout(async () => {
      try {
        const { suggestions } =
          await placesLibrary.current.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: dropoffText,
            sessionToken: dropoffToken.current,
            region: "ca",
            language: "en",
          });

        if (requestId !== dropoffRequestId.current) return;

        setDropoffSuggestions(
          suggestions.filter((item: any) => item.placePrediction)
        );
      } catch (error) {
        console.error("Dropoff suggestions error:", error);
        setDropoffSuggestions([]);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [dropoffText, mapsReady]);

  // SELECT PLACE

  async function selectPlace(
    prediction: any,
    field: "pickup" | "dropoff"
  ) {
    try {
      const place = prediction.toPlace();

      await place.fetchFields({
        fields: ["formattedAddress", "location"],
      });

      if (!place.formattedAddress || !place.location) {
        throw new Error("Place details are missing.");
      }

      const selected: SelectedPlace = {
        address: place.formattedAddress,
        latitude: place.location.lat(),
        longitude: place.location.lng(),
      };

      if (field === "pickup") {
        setPickup(selected);
        setPickupText(selected.address);
        setPickupSuggestions([]);

        pickupToken.current =
          new placesLibrary.current.AutocompleteSessionToken();
      } else {
        setDropoff(selected);
        setDropoffText(selected.address);
        setDropoffSuggestions([]);

        dropoffToken.current =
          new placesLibrary.current.AutocompleteSessionToken();
      }

      setActiveField(null);
      setMapsError("");
    } catch (error) {
      console.error("Place selection error:", error);
      setMapsError("The selected address could not be loaded.");
    }
  }

  // FORM SUBMISSION

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const form = e.currentTarget;

    if (!form.reportValidity()) return;

    if (!pickup || !dropoff) {
      setMapsError("Please select both addresses from Google's suggestions.");
      return;
    }

    if (
      pickup.latitude === dropoff.latitude &&
      pickup.longitude === dropoff.longitude
    ) {
      setMapsError("Pickup and destination cannot be the same.");
      return;
    }

    const data = new FormData(form);
    const params = new URLSearchParams();

    data.forEach((value, key) => {
      params.set(key, value.toString());
    });

    params.set("pickup", pickup.address);
    params.set("dropoff", dropoff.address);

    params.set("pickupLat", pickup.latitude.toString());
    params.set("pickupLng", pickup.longitude.toString());

    params.set("dropoffLat", dropoff.latitude.toString());
    params.set("dropoffLng", dropoff.longitude.toString());

    window.location.href = `/fleet?${params.toString()}`;
  }

  return (
    <section
      id="booking"
      className="scroll-mt-24 bg-[#f7f2ed] px-5 pt-12 pb-16 sm:px-8 md:pt-14 md:pb-20"
    >
      <div className="mx-auto max-w-6xl">

        <div className="mb-8">

          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#c59655]">
            Quick Booking
          </p>

          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#171717] sm:text-3xl">
            Plan Your Journey
          </h2>

          <p className="mt-2 text-sm text-[#77716b]">
            Enter your trip details and we will show you the vehicles that fit
            your journey.
          </p>

        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[20px] border border-white/5 bg-[#111111] p-5 shadow-[0_15px_35px_rgba(0,0,0,0.12)] sm:p-7"
        >

          {/* LOCATIONS */}

          <div className="mb-5 grid gap-4 md:grid-cols-2">

            {/* PICKUP */}

            <div className="relative">

              <label
                htmlFor="pickup"
                className="mb-2 block text-[11px] font-semibold text-white"
              >
                Pickup Location
              </label>

              <input
                id="pickup"
                name="pickup"
                type="text"
                required
                autoComplete="off"
                value={pickupText}
                placeholder="Enter pickup location"
                onFocus={() => setActiveField("pickup")}
                onChange={(e) => {
                  setPickupText(e.target.value);
                  setPickup(null);
                }}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#202020] px-3 text-xs text-white outline-none transition placeholder:text-[#999] focus:border-[#d9a45f]"
              />

              {activeField === "pickup" && pickupSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-white/10 bg-white shadow-xl">

                  {pickupSuggestions.map((item, index) => {
                    const prediction = item.placePrediction;

                    return (
                      <button
                        key={index}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => selectPlace(prediction, "pickup")}
                        className="block w-full border-b border-gray-200 px-4 py-3 text-left text-xs text-gray-800 transition hover:bg-gray-100"
                      >
                        {prediction.text.toString()}
                      </button>
                    );
                  })}

                  <div className="px-3 py-2 text-right text-[10px] text-gray-500">
                    Google Maps
                  </div>
                </div>
              )}

            </div>

            {/* DROPOFF */}

            <div className="relative">

              <label
                htmlFor="dropoff"
                className="mb-2 block text-[11px] font-semibold text-white"
              >
                Dropoff Location
              </label>

              <input
                id="dropoff"
                name="dropoff"
                type="text"
                required
                autoComplete="off"
                value={dropoffText}
                placeholder="Enter destination"
                onFocus={() => setActiveField("dropoff")}
                onChange={(e) => {
                  setDropoffText(e.target.value);
                  setDropoff(null);
                }}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#202020] px-3 text-xs text-white outline-none transition placeholder:text-[#999] focus:border-[#d9a45f]"
              />

              {activeField === "dropoff" && dropoffSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-white/10 bg-white shadow-xl">

                  {dropoffSuggestions.map((item, index) => {
                    const prediction = item.placePrediction;

                    return (
                      <button
                        key={index}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => selectPlace(prediction, "dropoff")}
                        className="block w-full border-b border-gray-200 px-4 py-3 text-left text-xs text-gray-800 transition hover:bg-gray-100"
                      >
                        {prediction.text.toString()}
                      </button>
                    );
                  })}

                  <div className="px-3 py-2 text-right text-[10px] text-gray-500">
                    Google Maps
                  </div>
                </div>
              )}

            </div>

          </div>

          {/* DATE AND PASSENGERS */}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

            <div>

              <label
                htmlFor="date"
                className="mb-2 block text-[11px] font-semibold text-white"
              >
                Pickup Date
              </label>

              <input
                id="date"
                name="date"
                type="date"
                required
                min={today}
                value={pickupDate}
                onChange={(e) => {
                  setPickupDate(e.target.value);
                  setPickupTime("");
                }}
                className="h-10 w-full rounded-lg border border-white/10 bg-white px-3 text-xs text-black outline-none focus:border-[#d9a45f]"
              />

              <p className="mt-1 text-[9px] text-white/40">
                Book up to 90 days in advance.
              </p>

            </div>

            <div>

              <label
                htmlFor="time"
                className="mb-2 block text-[11px] font-semibold text-white"
              >
                Pickup Time
              </label>

              <input
                id="time"
                name="time"
                type="time"
                required
                disabled={!pickupDate}
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                className="h-10 w-full rounded-lg border border-white/10 bg-white px-3 text-xs text-black outline-none disabled:cursor-not-allowed disabled:bg-[#d8d8d8] focus:border-[#d9a45f]"
              />

              <p className="mt-1 text-[9px] text-white/40">
                Minimum 2 hours advance notice.
              </p>

            </div>

            <div>

              <label
                htmlFor="passengers"
                className="mb-2 block text-[11px] font-semibold text-white"
              >
                Passengers
              </label>

              <select
                id="passengers"
                name="passengers"
                required
                defaultValue=""
                className="h-10 w-full rounded-lg border border-white/10 bg-white px-3 text-xs text-black outline-none focus:border-[#d9a45f]"
              >
                <option value="" disabled>
                  Select passengers
                </option>

                {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "Passenger" : "Passengers"}
                  </option>
                ))}

              </select>

            </div>

            <div>

              <label
                htmlFor="luggage"
                className="mb-2 block text-[11px] font-semibold text-white"
              >
                Luggage
              </label>

              <select
                id="luggage"
                name="luggage"
                required
                defaultValue=""
                className="h-10 w-full rounded-lg border border-white/10 bg-white px-3 text-xs text-black outline-none focus:border-[#d9a45f]"
              >
                <option value="" disabled>
                  Select luggage
                </option>

                {Array.from({ length: 11 }, (_, i) => i).map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "Bag" : "Bags"}
                  </option>
                ))}

              </select>

            </div>

          </div>

          {mapsError && (
            <p className="mt-3 text-xs text-red-400">
              {mapsError}
            </p>
          )}

          {!mapsReady && !mapsError && (
            <p className="mt-3 text-[10px] text-white/40">
              Loading address suggestions...
            </p>
          )}

          <button
            type="submit"
            disabled={!mapsReady}
            className="mt-5 h-11 w-full rounded-full bg-[#e3ae70] text-xs font-semibold text-[#171717] transition-all duration-300 hover:bg-[#c58b48] hover:shadow-[0_4px_15px_rgba(197,139,72,0.25)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Find Vehicles
          </button>

        </form>

      </div>
    </section>
  );
}