"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type ExtraService = {
  id: string;
  name: string;
  priceCents: number;
  currency: string;
  pricingType: "FIXED" | "PER_UNIT";
};

type SelectedExtra = {
  id: string;
  quantity: number;
};

type BookingDraft = {
  trip?: Record<string, string>;
  customer?: Record<string, string>;
  vehicle?: {
    id: string;
    name: string;
  };
  extras?: SelectedExtra[];
};

type Props = {
  vehicleName: string;
  services: ExtraService[];
  queryString: string;
};

type CheckoutResult = {
  success?: boolean;
  checkoutUrl?: string;
  bookingReference?: string;
  bookingGroupId?: string;
  bookingId?: string;
  paymentId?: string;
  status?: string;
  currency?: string;
  totalCents?: number;
  error?: string;
};

type QuoteResult = {
  currency: string;
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMinutes: number;
  isLongDistance: boolean;
  longDistanceWarningKm: number;
  breakdown: {
    vehicleName: string;
    ratePerKmCents: number;
    distanceFareCents: number;
    minimumFareCents: number;
    journeyFareCents: number;
    extrasTotalCents: number;
    subtotalCents: number;
    taxRateBasisPoints: number;
    taxCents: number;
    totalCents: number;
  };
  extras: {
    id: string;
    name: string;
    quantity: number;
    unitPriceCents: number;
    totalCents: number;
  }[];
};

function formatMoney(amountCents: number, currency = "CAD") {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
  }).format(amountCents / 100);
}

function getCoordinate(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") {
    return undefined;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : undefined;
}

function getLocationPayload(trip: Record<string, string>) {
  return {
    pickupPlaceId: trip.pickupPlaceId || undefined,
    dropoffPlaceId: trip.dropoffPlaceId || undefined,
    pickupLat: getCoordinate(trip.pickupLat),
    pickupLng: getCoordinate(trip.pickupLng),
    dropoffLat: getCoordinate(trip.dropoffLat),
    dropoffLng: getCoordinate(trip.dropoffLng),
  };
}

export default function ReviewClient({
  vehicleName,
  services,
  queryString,
}: Props) {
  const router = useRouter();

  const [draft, setDraft] = useState<BookingDraft | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingQuote, setLoadingQuote] = useState(false);

  const [quote, setQuote] = useState<QuoteResult | null>(null);

  const [error, setError] = useState("");
  const [quoteError, setQuoteError] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  // LOAD BOOKING DRAFT

  useEffect(() => {
    try {
      const storedDraft = sessionStorage.getItem(
        "torontoRioBookingDraft"
      );

      if (!storedDraft) {
        setError(
          "Your booking information could not be found. Please start again."
        );
        return;
      }

      const parsed = JSON.parse(storedDraft) as BookingDraft;

      if (!parsed.trip || !parsed.customer || !parsed.vehicle) {
        setError(
          "Some booking information is missing. Please return to the previous step."
        );
        return;
      }

      if (!parsed.vehicle.id) {
        setError("Your selected vehicle could not be identified.");
        return;
      }

      setDraft(parsed);
    } catch {
      setError("Your booking information could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  // LOAD AUTHORITATIVE SERVER QUOTE

  useEffect(() => {
    if (!draft?.trip || !draft.vehicle) return;

    const controller = new AbortController();

    async function loadQuote() {
      setLoadingQuote(true);
      setQuoteError("");
      setQuote(null);

      try {
        const response = await fetch("/api/booking/quote", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          cache: "no-store",
          signal: controller.signal,
          body: JSON.stringify({
            vehicleId: draft!.vehicle!.id,
            pickup: draft!.trip!.pickup,
            dropoff: draft!.trip!.dropoff,
            ...getLocationPayload(draft!.trip!),
            extras: draft!.extras ?? [],
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to calculate your journey price."
          );
        }

        if (
          !result.breakdown ||
          !Number.isSafeInteger(result.breakdown.totalCents) ||
          result.breakdown.totalCents <= 0
        ) {
          throw new Error("The server returned an invalid price quote.");
        }

        setQuote(result as QuoteResult);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setQuoteError(
          err instanceof Error
            ? err.message
            : "Unable to calculate your journey price."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingQuote(false);
        }
      }
    }

    loadQuote();

    return () => controller.abort();
  }, [draft]);

  // DISPLAY SERVER-RETURNED EXTRAS ONLY

  const selectedServices = useMemo(() => {
    if (!quote?.extras) return [];

    return quote.extras.map((extra) => {
      const originalService = services.find(
        (service) => service.id === extra.id
      );

      return {
        ...extra,
        currency: quote.currency,
        pricingType: originalService?.pricingType ?? "PER_UNIT",
      };
    });
  }, [quote, services]);

  // START CHECKOUT

  async function handleCheckout() {
    if (!draft || !quote || saving || loadingQuote) return;

    setSaving(true);
    setSaveError("");

    try {
      const response = await fetch("/api/booking/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        cache: "no-store",
        body: JSON.stringify({
          trip: draft.trip,
          customer: draft.customer,
          vehicle: draft.vehicle,
          extras: draft.extras ?? [],
        }),
      });

      let result: CheckoutResult;

      try {
        result = (await response.json()) as CheckoutResult;
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(
          result.error ||
            "Could not start secure checkout. Please try again."
        );
      }

      if (!result.checkoutUrl) {
        throw new Error(
          result.error || "Stripe did not return a checkout URL."
        );
      }

      if (!result.checkoutUrl.startsWith("https://")) {
        throw new Error("The payment URL is invalid.");
      }

      // CHECK DISPLAYED PRICE AGAINST CHECKOUT RESPONSE

      if (
        result.totalCents !== undefined &&
        result.totalCents !== quote.breakdown.totalCents
      ) {
        throw new Error(
          "Your booking price has changed. Please review the updated amount."
        );
      }

      sessionStorage.setItem(
        "torontoRioSavedBooking",
        JSON.stringify({
          bookingReference: result.bookingReference,
          bookingGroupId: result.bookingGroupId,
          bookingId: result.bookingId,
          paymentId: result.paymentId,
          status: result.status,
          currency: result.currency || quote.currency,
          totalCents: result.totalCents,
          savedAt: new Date().toISOString(),
        })
      );

      window.location.assign(result.checkoutUrl);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Unable to start payment. Please try again."
      );

      setSaving(false);
    }
  }

  // LOADING

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f7f2ed]">
        <p className="text-sm text-[#77716b]">
          Loading your reservation...
        </p>
      </main>
    );
  }

  // BOOKING NOT FOUND

  if (error || !draft) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f7f2ed] px-5">
        <div className="max-w-md rounded-2xl bg-[#111111] p-8 text-center text-white shadow-xl">
          <h1 className="text-xl font-semibold">
            Reservation Not Found
          </h1>

          <p className="mt-3 text-sm text-white/60">
            {error}
          </p>

          <Link
            href="/"
            className="mt-6 inline-block rounded-full bg-[#e3ae70] px-6 py-3 text-sm font-semibold text-[#171717]"
          >
            Return Home
          </Link>
        </div>
      </main>
    );
  }

  const trip = draft.trip!;
  const customer = draft.customer!;

  return (
    <main className="min-h-screen bg-[#f7f2ed] text-[#171717]">
      <header className="bg-[#111111] px-5 py-5 text-white sm:px-8">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link
            href="/"
            className="text-lg font-bold tracking-[0.18em] text-[#e3ae70]"
          >
            TORONTO RIO
          </Link>

          <span className="text-xs tracking-widest text-white/60">
            SECURE BOOKING
          </span>
        </div>
      </header>

      <section className="px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto max-w-4xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#c59655]">
            Step 05 · Review
          </p>

          <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">
            Review Your Reservation
          </h1>

          <p className="mt-3 text-sm text-[#77716b]">
            Please check your information before continuing to payment.
          </p>

          <div className="mt-8 space-y-5">
            {/* JOURNEY DETAILS */}

            <section className="rounded-2xl bg-[#111111] p-6 text-white shadow-sm">
              <p className="text-xs font-bold uppercase tracking-widest text-[#e3ae70]">
                Journey Details
              </p>

              <h2 className="mt-3 text-xl font-semibold">
                {draft.vehicle?.name || vehicleName}
              </h2>

              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-[#e3ae70]">Pickup</p>
                  <p className="mt-1 break-words text-sm">
                    {trip.pickup || "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#e3ae70]">Destination</p>
                  <p className="mt-1 break-words text-sm">
                    {trip.dropoff || "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#e3ae70]">Date</p>
                  <p className="mt-1 text-sm">{trip.date || "—"}</p>
                </div>

                <div>
                  <p className="text-xs text-[#e3ae70]">Time</p>
                  <p className="mt-1 text-sm">{trip.time || "—"}</p>
                </div>

                <div>
                  <p className="text-xs text-[#e3ae70]">Passengers</p>
                  <p className="mt-1 text-sm">
                    {trip.passengers || "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#e3ae70]">Luggage</p>
                  <p className="mt-1 text-sm">
                    {trip.luggage || "—"}
                  </p>
                </div>
              </div>
            </section>

            {/* CUSTOMER INFORMATION */}

            <section className="rounded-2xl bg-[#111111] p-6 text-white shadow-sm">
              <h2 className="text-lg font-semibold">
                Customer Information
              </h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-white/50">Name</p>
                  <p className="mt-1 text-sm font-medium">
                    {customer.firstName} {customer.lastName}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-white/50">
                    Customer Type
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {customer.customerType === "CORPORATE"
                      ? "Corporate"
                      : "Individual"}
                  </p>
                </div>

                {customer.companyName && (
                  <div>
                    <p className="text-xs text-white/50">Company</p>
                    <p className="mt-1 text-sm font-medium">
                      {customer.companyName}
                    </p>
                  </div>
                )}

                <div>
                  <p className="text-xs text-white/50">Email</p>
                  <p className="mt-1 break-words text-sm font-medium">
                    {customer.email}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-white/50">Phone</p>
                  <p className="mt-1 text-sm font-medium">
                    {customer.phone}
                  </p>
                </div>

                {customer.flightNumber && (
                  <div>
                    <p className="text-xs text-white/50">
                      Flight Number
                    </p>
                    <p className="mt-1 text-sm font-medium">
                      {customer.flightNumber}
                    </p>
                  </div>
                )}

                {customer.airline && (
                  <div>
                    <p className="text-xs text-white/50">Airline</p>
                    <p className="mt-1 text-sm font-medium">
                      {customer.airline}
                    </p>
                  </div>
                )}
              </div>

              {customer.specialRequests && (
                <div className="mt-5 border-t border-white/10 pt-4">
                  <p className="text-xs text-white/50">
                    Special Requests
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">
                    {customer.specialRequests}
                  </p>
                </div>
              )}
            </section>

            {/* SERVER QUOTE */}

            <section className="rounded-2xl bg-[#111111] p-6 text-white shadow-sm">
              <h2 className="text-lg font-semibold">
                Journey Price
              </h2>

              {loadingQuote && (
                <p className="mt-5 text-sm text-white/60">
                  Calculating your journey price...
                </p>
              )}

              {quoteError && (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-300"
                >
                  {quoteError}
                </div>
              )}

              {quote && (
                <>
                  <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm text-white/60">
                        Driving Distance
                      </span>

                      <span className="text-lg font-semibold">
                        {quote.distanceKm.toFixed(2)} km
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-4">
                      <span className="text-sm text-white/60">
                        Estimated Driving Time
                      </span>

                      <span className="text-sm font-semibold">
                        {quote.durationMinutes} minutes
                      </span>
                    </div>

                    {quote.isLongDistance && (
                      <div className="mt-4 rounded-xl border border-[#e3ae70]/40 bg-[#e3ae70]/10 p-4">
                        <p className="text-sm font-semibold text-[#e3ae70]">
                          Long Distance Journey
                        </p>

                        <p className="mt-1 text-xs leading-5 text-white/70">
                          Your journey meets or exceeds our{" "}
                          {quote.longDistanceWarningKm} km long-distance
                          threshold.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm text-white/60">
                        Vehicle Journey Fare
                      </span>

                      <span className="text-sm font-semibold">
                        {formatMoney(
                          quote.breakdown.journeyFareCents,
                          quote.currency
                        )}
                      </span>
                    </div>

                    {quote.breakdown.minimumFareCents > 0 && (
                      <p className="text-xs text-white/40">
                        Minimum fare:{" "}
                        {formatMoney(
                          quote.breakdown.minimumFareCents,
                          quote.currency
                        )}
                      </p>
                    )}
                  </div>

                  {/* ADDITIONAL SERVICES */}

                  <div className="mt-6 border-t border-white/10 pt-5">
                    <h3 className="text-sm font-semibold">
                      Additional Services
                    </h3>

                    {selectedServices.length === 0 ? (
                      <p className="mt-3 text-sm text-white/50">
                        No additional services selected.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {selectedServices.map((service) => (
                          <div
                            key={service.id}
                            className="flex items-center justify-between gap-4"
                          >
                            <div>
                              <p className="text-sm">{service.name}</p>

                              <p className="mt-1 text-xs text-white/50">
                                Quantity: {service.quantity}
                              </p>
                            </div>

                            <p className="text-sm font-semibold">
                              {formatMoney(
                                service.totalCents,
                                quote.currency
                              )}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                      <span className="text-sm text-white/60">
                        Additional Services Subtotal
                      </span>

                      <span className="text-sm font-semibold">
                        {formatMoney(
                          quote.breakdown.extrasTotalCents,
                          quote.currency
                        )}
                      </span>
                    </div>
                  </div>

                  {/* PRICE BREAKDOWN */}

                  <div className="mt-6 space-y-3 border-t border-white/10 pt-5">
                    <div className="flex justify-between gap-4">
                      <span className="text-sm text-white/60">
                        Subtotal
                      </span>

                      <span className="text-sm">
                        {formatMoney(
                          quote.breakdown.subtotalCents,
                          quote.currency
                        )}
                      </span>
                    </div>

                    <div className="flex justify-between gap-4">
                      <span className="text-sm text-white/60">
                        Tax (
                        {(
                          quote.breakdown.taxRateBasisPoints / 100
                        ).toFixed(2)}
                        %)
                      </span>

                      <span className="text-sm">
                        {formatMoney(
                          quote.breakdown.taxCents,
                          quote.currency
                        )}
                      </span>
                    </div>

                    <div className="flex items-center justify-between border-t border-white/10 pt-5">
                      <span className="text-base font-semibold">
                        Total Amount
                      </span>

                      <span className="text-2xl font-bold text-[#e3ae70]">
                        {formatMoney(
                          quote.breakdown.totalCents,
                          quote.currency
                        )}
                      </span>
                    </div>
                  </div>

                  <p className="mt-5 text-xs leading-5 text-white/40">
                    Your final payment amount is independently
                    recalculated and verified by our server before
                    payment.
                  </p>
                </>
              )}
            </section>
          </div>

          {/* CHECKOUT ERROR */}

          {saveError && (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              <p className="font-semibold">
                Checkout could not be started
              </p>

              <p className="mt-1">{saveError}</p>
            </div>
          )}

          {/* ACTIONS */}

          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <button
              type="button"
              onClick={() =>
                router.push(
                  queryString
                    ? `/booking/extras?${queryString}`
                    : "/booking/extras"
                )
              }
              disabled={saving}
              className="rounded-full border border-[#d8cec3] px-7 py-3 text-sm font-semibold text-[#55504b] disabled:opacity-50"
            >
              Back to Additional Services
            </button>

            <button
              type="button"
              onClick={handleCheckout}
              disabled={
                saving ||
                loadingQuote ||
                !quote ||
                Boolean(quoteError)
              }
              className="rounded-full bg-[#e3ae70] px-8 py-3 text-sm font-semibold text-[#171717] transition hover:bg-[#efbd83] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving
                ? "Redirecting to Secure Payment..."
                : loadingQuote
                  ? "Calculating Price..."
                  : "Pay Securely"}
            </button>
          </div>

          <p className="mt-4 text-center text-xs text-[#77716b]">
            Secure payment powered by Stripe.
          </p>
        </div>
      </section>

      <footer className="bg-[#111111] px-5 py-6 text-center text-xs text-white/50">
        © {new Date().getFullYear()} Toronto Rio Limo. All rights reserved.
      </footer>
    </main>
  );
}