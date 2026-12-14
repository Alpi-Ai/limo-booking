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

type Quote = {
  currency: string;
  distanceKm: number;
  durationMinutes: number;
  totalCents: number;
  isLongDistance?: boolean;
  longDistanceWarningKm?: number;
};

type QuoteState = {
  loading: boolean;
  quote: Quote | null;
  error: string | null;
};

type Props = {
  vehicles: FleetVehicle[];
  tripData: Record<string, string>;
};

export default function FleetClient({
  vehicles,
  tripData,
}: Props) {
  const router = useRouter();

  const [quotes, setQuotes] = useState<
    Record<string, QuoteState>
  >({});

  const [selectingVehicle, setSelectingVehicle] =
    useState<string | null>(null);

  const passengers = Math.max(
    1,
    Number(tripData.passengers || 1)
  );

  const luggage = Math.max(
    0,
    Number(tripData.luggage || 0)
  );

  const pickup = tripData.pickup || "";
  const dropoff = tripData.dropoff || "";
  const date = tripData.date || "Not selected";
  const time = tripData.time || "Not selected";

  const availableVehicles = useMemo(
    () =>
      vehicles.filter(
        (vehicle) =>
          vehicle.passengers >= passengers &&
          vehicle.luggage >= luggage
      ),
    [vehicles, passengers, luggage]
  );

  useEffect(() => {
    if (
      !pickup ||
      !dropoff ||
      availableVehicles.length === 0
    ) {
      setQuotes({});
      return;
    }

    let cancelled = false;

    const initialQuotes: Record<string, QuoteState> =
      Object.fromEntries(
        availableVehicles.map((vehicle) => [
          vehicle.id,
          {
            loading: true,
            quote: null,
            error: null,
          },
        ])
      );

    setQuotes(initialQuotes);

    async function loadQuotes() {
      try {
        const response = await fetch(
          "/api/booking/quotes",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              pickup,
              dropoff,
              vehicleIds: availableVehicles.map(
                (vehicle) => vehicle.id
              ),
            }),
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error || "Price calculation failed."
          );
        }

        if (!Array.isArray(data.quotes)) {
          throw new Error(
            "Unexpected quote response."
          );
        }

        if (cancelled) return;

        const nextQuotes: Record<string, QuoteState> = {};

        for (const vehicle of availableVehicles) {
          const item = data.quotes.find(
            (quote: any) =>
              quote.vehicleId === vehicle.id
          );

          if (
            !item ||
            item.error ||
            !Number.isFinite(item.totalCents) ||
            item.totalCents < 0 ||
            typeof item.currency !== "string" ||
            !Number.isFinite(item.distanceKm) ||
            !Number.isFinite(item.durationMinutes)
          ) {
            nextQuotes[vehicle.id] = {
              loading: false,
              quote: null,
              error:
                item?.error ||
                "A valid price was not returned.",
            };

            continue;
          }

          nextQuotes[vehicle.id] = {
            loading: false,
            quote: {
              currency: item.currency,
              distanceKm: item.distanceKm,
              durationMinutes: item.durationMinutes,
              totalCents: item.totalCents,
              isLongDistance: item.isLongDistance,
              longDistanceWarningKm:
                item.longDistanceWarningKm,
            },
            error: null,
          };
        }

        setQuotes(nextQuotes);
      } catch (error) {
        if (cancelled) return;

        const message =
          error instanceof Error
            ? error.message
            : "Price calculation failed.";

        setQuotes(
          Object.fromEntries(
            availableVehicles.map((vehicle) => [
              vehicle.id,
              {
                loading: false,
                quote: null,
                error: message,
              },
            ])
          )
        );
      }
    }

    void loadQuotes();

    return () => {
      cancelled = true;
    };
  }, [pickup, dropoff, availableVehicles]);

  function selectVehicle(vehicle: FleetVehicle) {
    const quoteState = quotes[vehicle.id];
    const quote = quoteState?.quote;

    if (!quote) return;

    try {
      sessionStorage.setItem(
        "torontoRioSelectedQuote",
        JSON.stringify({
          vehicleId: vehicle.id,
          vehicleName: vehicle.name,
          ...quote,
          savedAt: new Date().toISOString(),
        })
      );

      setSelectingVehicle(vehicle.id);

      const params = new URLSearchParams(tripData);
      params.set("vehicle", vehicle.id);

      router.push(
        `/booking/details?${params.toString()}`
      );
    } catch {
      setSelectingVehicle(null);

      alert(
        "Your price quote could not be saved. Please try again."
      );
    }
  }

  function formatMoney(
    amountCents: number,
    currency: string
  ) {
    if (!Number.isFinite(amountCents)) {
      return "Price unavailable";
    }

    try {
      return new Intl.NumberFormat("en-CA", {
        style: "currency",
        currency,
      }).format(amountCents / 100);
    } catch {
      return `${(amountCents / 100).toFixed(2)} ${currency}`;
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f2ed] text-[#171717]">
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
          <div className="mb-9">
            <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#c59655]">
              Step 02 · Vehicle Selection
            </p>

            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Choose Your Vehicle
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#77716b]">
              Select the perfect vehicle for your journey.
              Travel in comfort, style and luxury with Toronto Rio.
            </p>
          </div>

          <div className="mb-10 rounded-[24px] bg-[#111111] p-6 shadow-[0_12px_30px_rgba(0,0,0,0.12)] sm:p-8">
            <p className="mb-6 text-[11px] font-bold uppercase tracking-[0.22em] text-[#e3ae70]">
              Trip Summary
            </p>

            <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ["Pickup", pickup || "Not selected"],
                ["Destination", dropoff || "Not selected"],
                ["Date", date],
                ["Time", time],
                ["Passengers", String(passengers)],
                ["Luggage", String(luggage)],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-[#e3ae70]">
                    {label}
                  </p>

                  <p className="mt-2 break-words text-sm font-semibold text-white">
                    {value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-semibold">
              Available Vehicles
            </h2>

            <span className="text-xs text-[#77716b]">
              {availableVehicles.length} Vehicles
            </span>
          </div>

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
                const quoteState = quotes[vehicle.id];
                const quote = quoteState?.quote;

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
                          Estimated Trip Price
                        </p>

                        {quoteState?.loading && (
                          <p className="mt-2 text-sm text-white/60">
                            Calculating route and price...
                          </p>
                        )}

                        {quote && (
                          <>
                            <p className="mt-1 text-2xl font-bold tracking-tight text-[#e3ae70]">
                              {formatMoney(
                                quote.totalCents,
                                quote.currency
                              )}
                            </p>

                            <p className="mt-2 text-xs text-white/55">
                              {quote.distanceKm.toFixed(2)} km
                              {" · "}
                              {quote.durationMinutes} min
                            </p>

                            {quote.isLongDistance && (
                              <p className="mt-2 text-xs text-amber-300">
                                Long-distance journey
                              </p>
                            )}
                          </>
                        )}

                        {quoteState?.error && (
                          <p className="mt-2 text-xs text-red-300">
                            {quoteState.error}
                          </p>
                        )}

                        {!quoteState && (
                          <p className="mt-2 text-sm text-white/60">
                            Waiting for price calculation...
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={
                          !quote ||
                          quoteState?.loading === true ||
                          selectingVehicle !== null
                        }
                        onClick={() => selectVehicle(vehicle)}
                        className="mt-auto flex h-11 w-full items-center justify-center rounded-full bg-[#e3ae70] px-5 text-xs font-semibold text-[#171717] transition-all duration-300 hover:bg-[#c58b48] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {selectingVehicle === vehicle.id
                          ? "Continuing..."
                          : "Select Vehicle →"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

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