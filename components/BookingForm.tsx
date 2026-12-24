
"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

type SelectedPlace = {
  address: string;
  placeId: string;
  latitude: number;
  longitude: number;
};

type PlaceSuggestion = {
  placePrediction: any;
};

type Field = "pickup" | "dropoff";

const TIME_ZONE = "America/Toronto";
const MINIMUM_NOTICE_HOURS = 2;
const MAX_ADVANCE_DAYS = 90;
const TIME_INTERVAL_MINUTES = 5;
const LONG_DISTANCE_WARNING_KM = 250;

function getTorontoDateTime(offsetHours = 0) {
  const date = new Date(Date.now() + offsetHours * 60 * 60 * 1000);

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

function getRoundedMinimumTime() {
  const minimum = getTorontoDateTime(MINIMUM_NOTICE_HOURS);
  const [hours, minutes] = minimum.time.split(":").map(Number);

  const roundedMinutes =
    Math.ceil(minutes / TIME_INTERVAL_MINUTES) *
    TIME_INTERVAL_MINUTES;

  if (roundedMinutes >= 60) {
    const nextDate = new Date(`${minimum.date}T12:00:00Z`);
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);

    return {
      date: nextDate.toISOString().slice(0, 10),
      time: `${String((hours + 1) % 24).padStart(2, "0")}:00`,
    };
  }

  return {
    date: minimum.date,
    time: `${String(hours).padStart(2, "0")}:${String(
      roundedMinutes
    ).padStart(2, "0")}`,
  };
}

function addDaysToDate(dateString: string, days: number) {
  const date = new Date(`${dateString}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().split("T")[0];
}

function formatTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;

  return `${displayHour}:${String(minutes).padStart(
    2,
    "0"
  )} ${period}`;
}

type DropdownProps = {
  label: string;
  value: string;
  placeholder: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

function CustomDropdown({
  label,
  value,
  placeholder,
  options,
  onChange,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const selected = options.find((option) => option.value === value);

  return (
    <div ref={wrapperRef} className="relative min-w-0">
      <label className="mb-2 block text-[11px] font-semibold text-white">
        {label}
      </label>

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex h-10 w-full items-center justify-between rounded-lg border border-white/10 bg-white px-3 text-left text-xs text-black outline-none transition hover:border-[#d9a45f] focus:border-[#d9a45f]"
      >
        <span className={selected ? "text-black" : "text-gray-500"}>
          {selected?.label ?? placeholder}
        </span>

        <span className="ml-2 text-gray-600">▾</span>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full z-[70] mt-1 max-h-52 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-xl"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={value === option.value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              className={`block w-full px-3 py-2.5 text-left text-xs transition hover:bg-[#f7f2ed] ${
                value === option.value
                  ? "bg-[#f7f2ed] font-semibold text-[#a36e32]"
                  : "text-gray-800"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BookingForm() {
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTime, setPickupTime] = useState("");

  const [pickupText, setPickupText] = useState("");
  const [dropoffText, setDropoffText] = useState("");

  const [pickup, setPickup] = useState<SelectedPlace | null>(null);
  const [dropoff, setDropoff] = useState<SelectedPlace | null>(null);

  const [passengers, setPassengers] = useState("");
  const [luggage, setLuggage] = useState("");

  const [pickupSuggestions, setPickupSuggestions] = useState<
    PlaceSuggestion[]
  >([]);

  const [dropoffSuggestions, setDropoffSuggestions] = useState<
    PlaceSuggestion[]
  >([]);

  const [mapsReady, setMapsReady] = useState(false);
  const [mapsError, setMapsError] = useState("");
  const [activeField, setActiveField] = useState<Field | null>(null);

  const [timeMenuOpen, setTimeMenuOpen] = useState(false);
  const [distanceModalOpen, setDistanceModalOpen] = useState(false);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [isCalculatingDistance, setIsCalculatingDistance] = useState(false);

  const placesLibrary = useRef<any>(null);
  const pickupToken = useRef<any>(null);
  const dropoffToken = useRef<any>(null);

  const pickupRequestId = useRef(0);
  const dropoffRequestId = useRef(0);

  const dateInputRef = useRef<HTMLInputElement>(null);
  const timeWrapperRef = useRef<HTMLDivElement>(null);

  const today = getTorontoDateTime().date;
  const minimumDateTime = getRoundedMinimumTime();
  const maximumDate = addDaysToDate(today, MAX_ADVANCE_DAYS);

  const passengerOptions = Array.from({ length: 14 }, (_, index) => ({
    value: String(index + 1),
    label: `${index + 1} ${index === 0 ? "Passenger" : "Passengers"}`,
  }));

  const luggageOptions = Array.from({ length: 11 }, (_, index) => ({
    value: String(index),
    label: `${index} ${index === 1 ? "Bag" : "Bags"}`,
  }));

  const timeOptions = Array.from(
    { length: (24 * 60) / TIME_INTERVAL_MINUTES },
    (_, index) => {
      const totalMinutes = index * TIME_INTERVAL_MINUTES;
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;

      return `${String(hours).padStart(2, "0")}:${String(
        minutes
      ).padStart(2, "0")}`;
    }
  ).filter((time) => {
    if (pickupDate > minimumDateTime.date) return true;
    if (pickupDate < minimumDateTime.date) return false;

    return time >= minimumDateTime.time;
  });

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

        const places = (await importLibrary("places")) as any;

        if (cancelled) return;

        placesLibrary.current = places;

        pickupToken.current = new places.AutocompleteSessionToken();
        dropoffToken.current = new places.AutocompleteSessionToken();

        setMapsReady(true);
        setMapsError("");
      } catch (error) {
        console.error("Google Places initialization error:", error);

        if (!cancelled) {
          setMapsError(
            "Google address suggestions could not be loaded. Please refresh the page."
          );
        }
      }
    }

    initializePlaces();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (
      !mapsReady ||
      !placesLibrary.current ||
      pickupText.trim().length < 3 ||
      pickup?.address === pickupText
    ) {
      setPickupSuggestions([]);
      return;
    }

    const requestId = ++pickupRequestId.current;

    const timer = setTimeout(async () => {
      try {
        const { suggestions } =
          await placesLibrary.current.AutocompleteSuggestion.fetchAutocompleteSuggestions(
            {
              input: pickupText,
              sessionToken: pickupToken.current,
              includedRegionCodes: ["ca"],
              language: "en",
            }
          );

        if (requestId !== pickupRequestId.current) return;

        setPickupSuggestions(
          suggestions.filter((item: any) => item.placePrediction)
        );
      } catch (error) {
        console.error("Pickup suggestions error:", error);

        if (requestId === pickupRequestId.current) {
          setPickupSuggestions([]);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [pickupText, mapsReady, pickup]);

  useEffect(() => {
    if (
      !mapsReady ||
      !placesLibrary.current ||
      dropoffText.trim().length < 3 ||
      dropoff?.address === dropoffText
    ) {
      setDropoffSuggestions([]);
      return;
    }

    const requestId = ++dropoffRequestId.current;

    const timer = setTimeout(async () => {
      try {
        const { suggestions } =
          await placesLibrary.current.AutocompleteSuggestion.fetchAutocompleteSuggestions(
            {
              input: dropoffText,
              sessionToken: dropoffToken.current,
              includedRegionCodes: ["ca"],
              language: "en",
            }
          );

        if (requestId !== dropoffRequestId.current) return;

        setDropoffSuggestions(
          suggestions.filter((item: any) => item.placePrediction)
        );
      } catch (error) {
        console.error("Dropoff suggestions error:", error);

        if (requestId === dropoffRequestId.current) {
          setDropoffSuggestions([]);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [dropoffText, mapsReady, dropoff]);

  async function selectPlace(prediction: any, field: Field) {
    try {
      const place = prediction.toPlace();

      await place.fetchFields({
        fields: [
          "id",
          "formattedAddress",
          "location",
          "addressComponents",
        ],
      });

      if (
        !place.id ||
        !place.formattedAddress ||
        !place.location
      ) {
        throw new Error(
          "Google Place ID, address or coordinates are missing."
        );
      }

      const country = place.addressComponents?.find(
        (component: any) => component.types?.includes("country")
      );

      if (country?.shortText !== "CA") {
        setMapsError("Please select an address located in Canada.");
        return;
      }

      const selected: SelectedPlace = {
        address: place.formattedAddress,
        placeId: place.id,
        latitude: place.location.lat(),
        longitude: place.location.lng(),
      };

      if (field === "pickup") {
        setPickup(selected);
        setPickupText(selected.address);
        setPickupSuggestions([]);
        pickupRequestId.current++;

        pickupToken.current =
          new placesLibrary.current.AutocompleteSessionToken();
      } else {
        setDropoff(selected);
        setDropoffText(selected.address);
        setDropoffSuggestions([]);
        dropoffRequestId.current++;

        dropoffToken.current =
          new placesLibrary.current.AutocompleteSessionToken();
      }

      setActiveField(null);
      setMapsError("");
      setDistanceModalOpen(false);
      setDistanceKm(null);
    } catch (error) {
      console.error("Place selection error:", error);

      setMapsError(
        "The selected address could not be loaded. Please try again."
      );
    }
  }

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        timeWrapperRef.current &&
        !timeWrapperRef.current.contains(event.target as Node)
      ) {
        setTimeMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  function validateDateTime() {
    if (!pickupDate || !pickupTime) {
      setMapsError("Please select your pickup date and time.");
      return false;
    }

    if (pickupDate < today) {
      setMapsError("Pickup date cannot be in the past.");
      return false;
    }

    if (pickupDate > maximumDate) {
      setMapsError(
        `Bookings can only be made up to ${MAX_ADVANCE_DAYS} days in advance.`
      );
      return false;
    }

    if (pickupDate < minimumDateTime.date) {
      setMapsError(
        `Please select a pickup time at least ${MINIMUM_NOTICE_HOURS} hours in advance.`
      );
      return false;
    }

    if (
      pickupDate === minimumDateTime.date &&
      pickupTime < minimumDateTime.time
    ) {
      setMapsError(
        `Please select a pickup time at least ${MINIMUM_NOTICE_HOURS} hours in advance.`
      );
      return false;
    }

    const [hours, minutes] = pickupTime.split(":").map(Number);

    if (
      Number.isNaN(hours) ||
      Number.isNaN(minutes) ||
      minutes % TIME_INTERVAL_MINUTES !== 0
    ) {
      setMapsError("Please select a pickup time in 5-minute intervals.");
      return false;
    }

    return true;
  }

  function continueToFleet(
    longDistanceConfirmed = false,
    calculatedDistanceKm: number | null = distanceKm
  ) {
    if (!pickup || !dropoff) {
      setMapsError("Please select both addresses from Google's suggestions.");
      return;
    }

    if (!pickup.placeId || !dropoff.placeId) {
      setMapsError(
        "Please select both addresses from Google's suggestions so their Google Place IDs can be saved."
      );
      return;
    }

    const params = new URLSearchParams();

    params.set("pickup", pickup.address);
    params.set("dropoff", dropoff.address);

    params.set("pickupPlaceId", pickup.placeId);
    params.set("dropoffPlaceId", dropoff.placeId);

    params.set("pickupLat", pickup.latitude.toString());
    params.set("pickupLng", pickup.longitude.toString());

    params.set("dropoffLat", dropoff.latitude.toString());
    params.set("dropoffLng", dropoff.longitude.toString());

    params.set("date", pickupDate);
    params.set("time", pickupTime);
    params.set("passengers", passengers);
    params.set("luggage", luggage);

    if (calculatedDistanceKm !== null) {
      params.set("distanceKm", calculatedDistanceKm.toFixed(2));
    }

    params.set(
      "longDistanceConfirmed",
      longDistanceConfirmed ? "true" : "false"
    );

    window.location.href = `/fleet?${params.toString()}`;
  }

  async function calculateDrivingDistance() {
    if (!pickup || !dropoff) {
      setMapsError(
        "Please select both pickup and destination addresses from Google's suggestions."
      );
      return;
    }

    if (!pickup.placeId || !dropoff.placeId) {
      setMapsError(
        "Please select both addresses from Google's suggestions."
      );
      return;
    }

    setIsCalculatingDistance(true);
    setMapsError("");

    try {
      const response = await fetch("/api/route-distance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          origin: {
            latitude: pickup.latitude,
            longitude: pickup.longitude,
          },
          destination: {
            latitude: dropoff.latitude,
            longitude: dropoff.longitude,
          },
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to calculate the driving distance."
        );
      }

      const calculatedDistance = Number(result.distanceKm);

      if (
        !Number.isFinite(calculatedDistance) ||
        calculatedDistance <= 0
      ) {
        throw new Error("Google returned an invalid driving distance.");
      }

      setDistanceKm(calculatedDistance);

      if (calculatedDistance >= LONG_DISTANCE_WARNING_KM) {
        setDistanceModalOpen(true);
      } else {
        continueToFleet(false, calculatedDistance);
      }
    } catch (error) {
      console.error("Driving distance calculation error:", error);

      setMapsError(
        error instanceof Error
          ? error.message
          : "Unable to calculate the driving distance. Please try again."
      );
    } finally {
      setIsCalculatingDistance(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setMapsError("");
    setDistanceModalOpen(false);
    setDistanceKm(null);

    const form = e.currentTarget;

    if (!form.reportValidity()) return;

    if (!pickup || !dropoff) {
      setMapsError(
        "Please select both pickup and destination addresses from Google's suggestions."
      );
      return;
    }

    if (!pickup.placeId || !dropoff.placeId) {
      setMapsError(
        "Please select both addresses from Google's suggestions."
      );
      return;
    }

    if (!passengers || luggage === "") {
      setMapsError("Please select passengers and luggage.");
      return;
    }

    if (
      pickup.latitude === dropoff.latitude &&
      pickup.longitude === dropoff.longitude
    ) {
      setMapsError("Pickup and destination cannot be the same.");
      return;
    }

    if (pickup.placeId === dropoff.placeId) {
      setMapsError("Pickup and destination cannot be the same.");
      return;
    }

    if (!validateDateTime()) return;

    calculateDrivingDistance();
  }

  function handleGoBack() {
    setDistanceModalOpen(false);
    setDistanceKm(null);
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
            Enter your trip details and we will show you the vehicles that fit your journey.
          </p>
        </div>

        <form
          id="quick-booking-form"
          onSubmit={handleSubmit}
          className="rounded-[20px] border border-white/5 bg-[#111111] p-5 shadow-[0_15px_35px_rgba(0,0,0,0.12)] sm:p-7"
        >
          <div className="mb-5 grid gap-4 md:grid-cols-2">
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
                  setPickupSuggestions([]);
                  setDistanceModalOpen(false);
                  setDistanceKm(null);
                  setMapsError("");
                }}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#202020] px-3 text-xs text-white outline-none transition placeholder:text-[#999] focus:border-[#d9a45f]"
              />

              {activeField === "pickup" &&
                pickupSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border border-white/10 bg-white shadow-xl">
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
                  setDropoffSuggestions([]);
                  setDistanceModalOpen(false);
                  setDistanceKm(null);
                  setMapsError("");
                }}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#202020] px-3 text-xs text-white outline-none transition placeholder:text-[#999] focus:border-[#d9a45f]"
              />

              {activeField === "dropoff" &&
                dropoffSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border border-white/10 bg-white shadow-xl">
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

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="date"
                className="mb-2 block text-[11px] font-semibold text-white"
              >
                Pickup Date
              </label>

              <input
                ref={dateInputRef}
                id="date"
                name="date"
                type="date"
                required
                min={today}
                max={maximumDate}
                value={pickupDate}
                onClick={() => dateInputRef.current?.showPicker?.()}
                onChange={(e) => {
                  setPickupDate(e.target.value);
                  setPickupTime("");
                  setTimeMenuOpen(false);
                  setDistanceModalOpen(false);
                  setDistanceKm(null);
                  setMapsError("");
                }}
                className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-white px-3 text-xs text-black outline-none focus:border-[#d9a45f]"
              />

              <p className="mt-1 text-[9px] text-white/40">
                Book up to 90 days in advance.
              </p>
            </div>

            <div ref={timeWrapperRef} className="relative">
              <label className="mb-2 block text-[11px] font-semibold text-white">
                Pickup Time
              </label>

              <button
                type="button"
                disabled={!pickupDate}
                aria-expanded={timeMenuOpen}
                onClick={() => setTimeMenuOpen((current) => !current)}
                className="flex h-10 w-full items-center justify-between rounded-lg border border-white/10 bg-white px-3 text-left text-xs text-black outline-none transition hover:border-[#d9a45f] disabled:cursor-not-allowed disabled:bg-[#d8d8d8]"
              >
                <span className={pickupTime ? "text-black" : "text-gray-500"}>
                  {pickupTime ? formatTime(pickupTime) : "Select pickup time"}
                </span>
                <span className="text-gray-600">◷</span>
              </button>

              {timeMenuOpen && (
                <div className="absolute left-0 right-0 top-full z-[80] mt-1 max-h-52 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-xl">
                  {timeOptions.length === 0 ? (
                    <p className="px-3 py-3 text-xs text-gray-500">
                      No available times for this date.
                    </p>
                  ) : (
                    timeOptions.map((time) => (
                      <button
                        key={time}
                        type="button"
                        onClick={() => {
                          setPickupTime(time);
                          setTimeMenuOpen(false);
                          setDistanceModalOpen(false);
                          setDistanceKm(null);
                          setMapsError("");
                        }}
                        className={`block w-full px-3 py-2 text-left text-xs transition hover:bg-[#f7f2ed] ${
                          pickupTime === time
                            ? "bg-[#f7f2ed] font-semibold text-[#a36e32]"
                            : "text-gray-800"
                        }`}
                      >
                        {formatTime(time)}
                      </button>
                    ))
                  )}
                </div>
              )}

              <p className="mt-1 text-[9px] text-white/40">
                At least 2 hours' notice required. Times are available every 5 minutes.
              </p>
            </div>

            <CustomDropdown
              label="Passengers"
              value={passengers}
              placeholder="Select passengers"
              options={passengerOptions}
              onChange={(value) => {
                setPassengers(value);
                setDistanceModalOpen(false);
                setDistanceKm(null);
                setMapsError("");
              }}
            />

            <CustomDropdown
              label="Luggage"
              value={luggage}
              placeholder="Select luggage"
              options={luggageOptions}
              onChange={(value) => {
                setLuggage(value);
                setDistanceModalOpen(false);
                setDistanceKm(null);
                setMapsError("");
              }}
            />
          </div>

          {mapsError && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300"
            >
              {mapsError}
            </p>
          )}

          <button
            type="submit"
            disabled={!mapsReady || isCalculatingDistance}
            className="mt-5 flex h-11 w-full items-center justify-center rounded-full bg-[#e3ae70] text-xs font-semibold text-[#171717] transition-all duration-300 hover:bg-[#c58b48] hover:shadow-[0_4px_15px_rgba(197,139,72,0.25)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isCalculatingDistance ? "Calculating Route..." : "Find Vehicles"}
          </button>
        </form>
      </div>

      {distanceModalOpen && distanceKm !== null && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 px-4 py-6 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              handleGoBack();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="long-distance-title"
            className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[#d9a45f]/40 bg-[#111111] p-6 shadow-[0_25px_80px_rgba(0,0,0,0.55)] sm:p-8"
          >
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-[#d9a45f]/40 bg-[#d9a45f]/10 text-2xl text-[#e3ae70]">
              !
            </div>

            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#d9a45f]">
              Journey Distance Confirmation
            </p>

            <h2
              id="long-distance-title"
              className="mt-3 text-2xl font-semibold text-white sm:text-3xl"
            >
              Long-Distance Journey
            </h2>

            <p className="mt-3 text-sm leading-6 text-white/65">
              Your selected journey is at or above our standard 250 km service
              distance. Please confirm that you would like to continue.
            </p>

            <div className="my-6 rounded-xl border border-white/10 bg-white/[0.04] p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">
                Estimated driving distance
              </p>

              <p className="mt-2 text-3xl font-bold text-[#e3ae70]">
                {distanceKm.toFixed(1)} km
              </p>

              <p className="mt-1 text-[10px] text-white/40">
                Calculated using Google Maps driving route.
              </p>
            </div>

            <p className="text-xs leading-5 text-white/55">
              By continuing, you confirm that you want to proceed with this
              long-distance journey and view the available vehicles.
            </p>

            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleGoBack}
                className="h-12 rounded-full border border-white/20 bg-transparent px-5 text-xs font-semibold text-white transition hover:border-white/40 hover:bg-white/5"
              >
                Go Back
              </button>

              <button
                type="button"
                onClick={() => continueToFleet(true, distanceKm)}
                className="h-12 rounded-full bg-[#e3ae70] px-5 text-xs font-bold text-[#171717] transition hover:bg-[#c58b48]"
              >
                Confirm & Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
