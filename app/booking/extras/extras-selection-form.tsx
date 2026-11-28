
"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type ExtraService = {
  id: string;
  name: string;
  description: string | null;
  pricingType: "FIXED" | "PER_UNIT";
  priceCents: number;
  currency: string;
  maxQuantity: number;
};

type Props = {
  services: ExtraService[];
  queryString: string;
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
  savedAt?: string;
};

function formatMoney(amountCents: number, currency: string) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
  }).format(amountCents / 100);
}

export default function ExtrasSelectionForm({
  services,
  queryString,
}: Props) {
  const router = useRouter();

  const [selectedExtras, setSelectedExtras] = useState<
    Record<string, number>
  >({});

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function updateQuantity(service: ExtraService, quantity: number) {
    setSelectedExtras((current) => {
      const updated = { ...current };

      if (quantity <= 0) {
        delete updated[service.id];
      } else {
        updated[service.id] =
          service.pricingType === "FIXED"
            ? 1
            : Math.min(quantity, service.maxQuantity);
      }

      return updated;
    });
  }

  const totalCents = useMemo(() => {
    return services.reduce((total, service) => {
      const quantity = selectedExtras[service.id] || 0;

      if (quantity === 0) return total;

      const serviceTotal =
        service.pricingType === "PER_UNIT"
          ? service.priceCents * quantity
          : service.priceCents;

      return total + serviceTotal;
    }, 0);
  }, [services, selectedExtras]);

  function handleContinue() {
    setError("");

    try {
      const storedDraft = sessionStorage.getItem(
        "torontoRioBookingDraft"
      );

      if (!storedDraft) {
        setError(
          "Your booking details could not be found. Please return to the passenger details step."
        );
        return;
      }

      const draft = JSON.parse(storedDraft) as BookingDraft;

      if (!draft.customer || !draft.vehicle || !draft.trip) {
        setError(
          "Some booking details are missing. Please return to the previous step."
        );
        return;
      }

      const extras: SelectedExtra[] = Object.entries(
        selectedExtras
      ).map(([id, quantity]) => ({
        id,
        quantity,
      }));

      const updatedDraft: BookingDraft = {
        ...draft,
        extras,
      };

      sessionStorage.setItem(
        "torontoRioBookingDraft",
        JSON.stringify(updatedDraft)
      );

      setLoading(true);

      const destination = queryString
        ? `/booking/review?${queryString}`
        : "/booking/review";

      router.push(destination);
    } catch (error) {
      console.error("Could not save booking extras:", error);
      setError(
        "Something went wrong while saving your selections. Please try again."
      );
    }
  }

  return (
    <div className="mt-8">
      <div className="mb-5">
        <h2 className="text-xl font-semibold text-[#171717]">
          Additional Services
        </h2>

        <p className="mt-2 text-sm text-[#77716b]">
          Optional services and their current prices.
        </p>
      </div>

      {services.length === 0 ? (
        <div className="rounded-2xl border border-[#e8dfd5] bg-white p-8 text-center">
          <h3 className="text-lg font-semibold">
            No Additional Services Available
          </h3>

          <p className="mt-2 text-sm leading-6 text-[#77716b]">
            There are currently no active additional services.
            You can continue without selecting any.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {services.map((service) => {
            const quantity = selectedExtras[service.id] || 0;
            const isSelected = quantity > 0;

            const serviceTotal =
              service.pricingType === "PER_UNIT"
                ? service.priceCents * quantity
                : service.priceCents;

            return (
              <article
                key={service.id}
                className={`rounded-2xl border bg-[#111111] p-5 text-white transition ${
                  isSelected
                    ? "border-[#e3ae70] shadow-[0_0_0_1px_rgba(227,174,112,0.2)]"
                    : "border-white/10 hover:border-[#e3ae70]/50"
                }`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(event) =>
                        updateQuantity(
                          service,
                          event.target.checked ? 1 : 0
                        )
                      }
                      className="mt-1 h-4 w-4 cursor-pointer accent-[#e3ae70]"
                      aria-label={`Select ${service.name}`}
                    />

                    <div>
                      <h3 className="font-semibold text-white">
                        {service.name}
                      </h3>

                      {service.description && (
                        <p className="mt-1 text-sm leading-5 text-white/60">
                          {service.description}
                        </p>
                      )}

                      <p className="mt-2 text-xs text-[#e3ae70]">
                        {service.pricingType === "PER_UNIT"
                          ? "Price per unit"
                          : "Fixed price"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    {service.pricingType === "PER_UNIT" &&
                      isSelected && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(service, quantity - 1)
                            }
                            className="h-8 w-8 rounded-full border border-white/20 bg-[#222222] font-semibold text-white transition hover:border-[#e3ae70] hover:text-[#e3ae70]"
                            aria-label={`Decrease ${service.name} quantity`}
                          >
                            −
                          </button>

                          <span className="min-w-5 text-center text-sm font-semibold text-white">
                            {quantity}
                          </span>

                          <button
                            type="button"
                            disabled={quantity >= service.maxQuantity}
                            onClick={() =>
                              updateQuantity(service, quantity + 1)
                            }
                            className="h-8 w-8 rounded-full border border-white/20 bg-[#222222] font-semibold text-white transition hover:border-[#e3ae70] hover:text-[#e3ae70] disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label={`Increase ${service.name} quantity`}
                          >
                            +
                          </button>
                        </div>
                      )}

                    <div className="min-w-24 text-right">
                      <p className="text-sm font-bold text-[#e3ae70]">
                        {formatMoney(
                          isSelected
                            ? serviceTotal
                            : service.priceCents,
                          service.currency
                        )}
                      </p>

                      {service.pricingType === "PER_UNIT" && (
                        <p className="mt-1 text-[10px] text-white/45">
                          {formatMoney(
                            service.priceCents,
                            service.currency
                          )} each
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="mt-6 rounded-2xl bg-[#111111] p-6 text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-white/60">
              Selected Additional Services
            </p>

            <p className="mt-1 text-xl font-semibold text-[#e3ae70]">
              {formatMoney(totalCents, "CAD")}
            </p>
          </div>

          <span className="text-xs text-white/50">CAD</span>
        </div>

        <p className="mt-3 text-xs leading-5 text-white/50">
          This is the subtotal for additional services only.
          Your complete journey price will be calculated in the
          next step.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-400/30 bg-red-950/20 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-full border border-[#d8cec3] px-7 py-3 text-sm font-semibold text-[#55504b] transition hover:bg-white"
        >
          Back
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={handleContinue}
          className="rounded-full bg-[#e3ae70] px-8 py-3 text-sm font-semibold text-[#171717] transition hover:bg-[#c58b48] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Please wait..." : "Continue to Review →"}
        </button>
      </div>
    </div>
  );
}
