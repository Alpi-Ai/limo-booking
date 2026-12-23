
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Props = {
  tripData: Record<string, string>;
  selectedVehicleName: string;
  priceCentsPerKm: number | null;
};

const inputClass =
  "h-12 w-full rounded-lg border border-white/10 bg-[#222222] px-4 text-sm text-white placeholder:text-white/40 outline-none transition focus:border-[#e3ae70]";

export default function BookingDetailsForm({
  tripData,
  selectedVehicleName,
  priceCentsPerKm,
}: Props) {
  const router = useRouter();

  const [customerType, setCustomerType] = useState("INDIVIDUAL");
  const [loading, setLoading] = useState(false);

  const vehicleId = tripData.vehicle || "";
  const vehicleName = selectedVehicleName;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;

    if (!form.reportValidity()) return;

    const formData = new FormData(form);

    const customerData = {
      firstName: String(formData.get("firstName") || "").trim(),
      lastName: String(formData.get("lastName") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      customerType,
      companyName: String(formData.get("companyName") || "").trim(),
      flightNumber: String(formData.get("flightNumber") || "").trim(),
      airline: String(formData.get("airline") || "").trim(),
      specialRequests: String(formData.get("specialRequests") || "").trim(),
    };

    const bookingDraft = {
      trip: tripData,
      customer: customerData,
      vehicle: {
        id: vehicleId,
        name: vehicleName,
      },
      savedAt: new Date().toISOString(),
    };

    try {
      sessionStorage.setItem(
        "torontoRioBookingDraft",
        JSON.stringify(bookingDraft)
      );

      setLoading(true);

      const params = new URLSearchParams(tripData);

      router.push(`/booking/extras?${params.toString()}`);
    } catch {
      setLoading(false);
      alert("Your booking details could not be saved. Please try again.");
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f2ed] text-[#171717]">
      {/* HEADER */}
      <header className="bg-[#111111] px-5 py-5 text-white sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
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

      <section className="px-5 py-12 sm:px-8 md:py-16">
        <div className="mx-auto max-w-4xl">
          {/* TITLE */}
          <div className="mb-9">
            <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#c59655]">
              Step 03 · Passenger Details
            </p>

            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Your Information
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#77716b]">
              Please enter your contact information so we can prepare
              your reservation.
            </p>
          </div>

          {/* SELECTED VEHICLE */}
          <div className="mb-7 rounded-2xl bg-[#111111] p-5 text-white sm:p-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#e3ae70]">
              Selected Vehicle
            </p>

            <h2 className="mt-2 text-xl font-semibold">
              {vehicleName}
            </h2>

            <div className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-[#e3ae70]">Pickup</p>
                <p className="mt-1 break-words">
                  {tripData.pickup || "—"}
                </p>
              </div>

              <div>
                <p className="text-xs text-[#e3ae70]">Destination</p>
                <p className="mt-1 break-words">
                  {tripData.dropoff || "—"}
                </p>
              </div>

              <div>
                <p className="text-xs text-[#e3ae70]">Date</p>
                <p className="mt-1">{tripData.date || "—"}</p>
              </div>

              <div>
                <p className="text-xs text-[#e3ae70]">Time</p>
                <p className="mt-1">{tripData.time || "—"}</p>
              </div>
            </div>
          </div>

          {/* CUSTOMER FORM */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-[#292522] bg-[#111111] p-5 text-white shadow-xl sm:p-8"
          >
            <div className="mb-7">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#e3ae70]">
                Passenger Details
              </p>

              <h2 className="text-xl font-semibold">
                Contact Information
              </h2>

              <p className="mt-1 text-sm text-white/55">
                Fields marked with * are required.
              </p>
            </div>

            {/* CUSTOMER TYPE */}
            <div className="mb-7">
              <label className="mb-3 block text-sm font-semibold text-white">
                Customer Type
              </label>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCustomerType("INDIVIDUAL")}
                  aria-pressed={customerType === "INDIVIDUAL"}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    customerType === "INDIVIDUAL"
                      ? "border-[#e3ae70] bg-[#e3ae70] text-[#171717]"
                      : "border-white/15 bg-[#222222] text-white/70 hover:border-[#e3ae70]"
                  }`}
                >
                  Individual
                </button>

                <button
                  type="button"
                  onClick={() => setCustomerType("CORPORATE")}
                  aria-pressed={customerType === "CORPORATE"}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    customerType === "CORPORATE"
                      ? "border-[#e3ae70] bg-[#e3ae70] text-[#171717]"
                      : "border-white/15 bg-[#222222] text-white/70 hover:border-[#e3ae70]"
                  }`}
                >
                  Corporate
                </button>
              </div>
            </div>

            {/* COMPANY NAME */}
            {customerType === "CORPORATE" && (
              <div className="mb-5">
                <label
                  htmlFor="companyName"
                  className="mb-2 block text-sm font-semibold"
                >
                  Company Name *
                </label>

                <input
                  id="companyName"
                  name="companyName"
                  type="text"
                  required
                  maxLength={150}
                  placeholder="Enter company name"
                  className={inputClass}
                />
              </div>
            )}

            {/* NAME FIELDS */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="firstName"
                  className="mb-2 block text-sm font-semibold"
                >
                  First Name *
                </label>

                <input
                  id="firstName"
                  name="firstName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  autoComplete="given-name"
                  placeholder="Enter first name"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="lastName"
                  className="mb-2 block text-sm font-semibold"
                >
                  Last Name *
                </label>

                <input
                  id="lastName"
                  name="lastName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  autoComplete="family-name"
                  placeholder="Enter last name"
                  className={inputClass}
                />
              </div>
            </div>

            {/* EMAIL AND PHONE */}
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-semibold"
                >
                  Email Address *
                </label>

                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  placeholder="example@email.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="phone"
                  className="mb-2 block text-sm font-semibold"
                >
                  Phone Number *
                </label>

                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  required
                  minLength={7}
                  maxLength={20}
                  autoComplete="tel"
                  placeholder="+1 416 555 0123"
                  className={inputClass}
                />
              </div>
            </div>

            {/* FLIGHT INFORMATION */}
            <div className="mb-7 mt-9 border-t border-white/10 pt-7">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#e3ae70]">
                Airport Pickup
              </p>

              <h2 className="text-xl font-semibold">
                Flight Information
              </h2>

              <p className="mt-1 text-sm text-white/55">
                Optional – complete this section for airport pickups.
              </p>

              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="flightNumber"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Flight Number
                  </label>

                  <input
                    id="flightNumber"
                    name="flightNumber"
                    type="text"
                    maxLength={30}
                    placeholder="e.g. AC123"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="airline"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Airline
                  </label>

                  <input
                    id="airline"
                    name="airline"
                    type="text"
                    maxLength={80}
                    placeholder="Enter airline"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            {/* SPECIAL REQUESTS */}
            <div className="mb-8">
              <label
                htmlFor="specialRequests"
                className="mb-2 block text-sm font-semibold"
              >
                Special Requests
              </label>

              <textarea
                id="specialRequests"
                name="specialRequests"
                rows={4}
                maxLength={1000}
                placeholder="Let us know if you have any special requirements..."
                className="w-full resize-y rounded-lg border border-white/10 bg-[#222222] p-4 text-sm text-white placeholder:text-white/40 outline-none transition focus:border-[#e3ae70]"
              />
            </div>

            {/* ACTIONS */}
            <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <Link
                href={`/fleet?${new URLSearchParams(
                  Object.fromEntries(
                    Object.entries(tripData).filter(
                      ([key]) => key !== "vehicle"
                    )
                  )
                ).toString()}`}
                className="py-3 text-center text-sm font-semibold text-white/60 transition hover:text-[#e3ae70]"
              >
                ← Back to Vehicle Selection
              </Link>

              <button
                type="submit"
                disabled={loading}
                className="h-12 rounded-full bg-[#e3ae70] px-8 text-sm font-semibold text-[#171717] transition hover:bg-[#c58b48] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Please wait..." : "Continue to Extras →"}
              </button>
            </div>
          </form>
        </div>
      </section>

      <footer className="bg-[#111111] px-5 py-8 text-center text-xs text-white/50">
        © {new Date().getFullYear()} Toronto Rio Limo. All rights reserved.
      </footer>
    </main>
  );
}
