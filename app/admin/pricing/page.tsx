import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";

import {
  createPricingRule,
  updatePricingRule,
  togglePricingRule,
  createExtraService,
  updateExtraService,
  toggleExtraService,
} from "./actions";

export const dynamic = "force-dynamic";

function formatMoney(amountCents: number, currency = "CAD") {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
  }).format(amountCents / 100);
}

function formatRuleType(type: string) {
  const labels: Record<string, string> = {
    BASE_FARE: "Base Fare",
    PER_KILOMETER: "Per Kilometer",
    MINIMUM_FARE: "Minimum Fare",
    DEADHEAD_PER_KILOMETER: "Deadhead / KM",
    WAITING_PER_MINUTE: "Waiting / Minute",
  };

  return labels[type] ?? type.replaceAll("_", " ");
}

export default async function AdminPricingPage() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const [
    categories,
    vehicles,
    pricingRules,
    extraServices,
    settings,
  ] = await Promise.all([
    prisma.vehicleCategory.findMany({
      orderBy: { name: "asc" },
    }),

    prisma.vehicle.findMany({
      include: {
        category: true,
      },
      orderBy: [
        { brand: "asc" },
        { model: "asc" },
      ],
    }),

    prisma.pricingRule.findMany({
      include: {
        vehicleCategory: true,
        vehicle: {
          include: {
            category: true,
          },
        },
      },
      orderBy: [
        { isActive: "desc" },
        { type: "asc" },
        { createdAt: "desc" },
      ],
    }),

    prisma.extraService.findMany({
      orderBy: [
        { isActive: "desc" },
        { name: "asc" },
      ],
    }),

    prisma.companySettings.findUnique({
      where: { singletonKey: "default" },
    }),
  ]);

  const currency = settings?.currency ?? "CAD";

  const activeRules = pricingRules.filter(
    (rule) => rule.isActive,
  ).length;

  const activeExtras = extraServices.filter(
    (service) => service.isActive,
  ).length;

  return (
    <div className="min-h-screen bg-[#f7f2ed] text-[#171717]">
      <section className="min-w-0 px-5 py-8 sm:px-8 lg:px-10">
        {/* HEADER */}
        <header className="flex flex-col justify-between gap-5 border-b border-[#ded5cc] pb-7 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c58b48]">
              Revenue Configuration
            </p>

            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              Pricing Management
            </h1>

            <p className="mt-2 text-sm text-[#77716b]">
              Manage vehicle rates, pricing rules and additional services.
            </p>
          </div>

          <div className="rounded-full bg-[#171717] px-5 py-3 text-xs font-semibold text-[#e3ae70]">
            CURRENCY: {currency}
          </div>
        </header>

        {/* SUMMARY */}
        <section className="mt-7 grid grid-cols-2 gap-4 xl:grid-cols-4">
          {[
            {
              label: "Total Pricing Rules",
              value: pricingRules.length,
            },
            {
              label: "Active Pricing Rules",
              value: activeRules,
            },
            {
              label: "Extra Services",
              value: extraServices.length,
            },
            {
              label: "Active Extra Services",
              value: activeExtras,
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm"
            >
              <p className="text-xs text-[#81766b]">
                {item.label}
              </p>

              <p className="mt-3 text-3xl font-semibold">
                {item.value}
              </p>
            </div>
          ))}
        </section>

        {/* PRICING RULES */}
        <section className="mt-9">
          <div className="mb-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#c58b48]">
              Section 01
            </p>

            <h2 className="mt-2 text-xl font-semibold">
              Vehicle Pricing Rules
            </h2>

            <p className="mt-1 text-sm text-[#81766b]">
              Set rates for a vehicle category or an individual vehicle.
            </p>
          </div>

          {/* CREATE RULE */}
          <div className="rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm sm:p-6">
            <h3 className="font-semibold">
              Create Pricing Rule
            </h3>

            <form
              action={createPricingRule}
              className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            >
              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Rule Name
                </label>

                <input
                  name="name"
                  required
                  maxLength={120}
                  placeholder="Executive SUV Rate"
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Pricing Type
                </label>

                <select
                  name="type"
                  required
                  defaultValue="PER_KILOMETER"
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                >
                  <option value="PER_KILOMETER">
                    Per Kilometer
                  </option>

                  <option value="BASE_FARE">
                    Base Fare
                  </option>

                  <option value="MINIMUM_FARE">
                    Minimum Fare
                  </option>

                  <option value="DEADHEAD_PER_KILOMETER">
                    Deadhead Per Kilometer
                  </option>

                  <option value="WAITING_PER_MINUTE">
                    Waiting Per Minute
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Price ({currency})
                </label>

                <input
                  name="amount"
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  required
                  placeholder="2.50"
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Vehicle Category
                </label>

                <select
                  name="categoryId"
                  defaultValue=""
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                >
                  <option value="">
                    Select category if applicable
                  </option>

                  {categories.map((category) => (
                    <option
                      key={category.id}
                      value={category.id}
                    >
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Individual Vehicle
                </label>

                <select
                  name="vehicleId"
                  defaultValue=""
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                >
                  <option value="">
                    Select vehicle if applicable
                  </option>

                  {vehicles.map((vehicle) => (
                    <option
                      key={vehicle.id}
                      value={vehicle.id}
                    >
                      {vehicle.brand} {vehicle.model} ·{" "}
                      {vehicle.licensePlate}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#171717] px-5 py-3 text-sm font-semibold text-[#e3ae70] transition hover:bg-[#30251b]"
                >
                  + Create Pricing Rule
                </button>
              </div>

              <p className="text-xs leading-relaxed text-[#968a7e] md:col-span-2 xl:col-span-3">
                Select either a vehicle category or an individual vehicle,
                not both. Individual vehicle rates can override category
                pricing in the booking quote logic.
              </p>
            </form>
          </div>

          {/* RULE TABLE */}
          <div className="mt-5 overflow-hidden rounded-2xl border border-[#e5dbd1] bg-white shadow-sm">
            <div className="border-b border-[#eee5dc] px-5 py-5">
              <h3 className="font-semibold">
                Existing Pricing Rules
              </h3>

              <p className="mt-1 text-xs text-[#81766b]">
                Review and update configured rates.
              </p>
            </div>

            {pricingRules.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-[#81766b]">
                No pricing rules have been created yet.
              </div>
            ) : (
              <div className="divide-y divide-[#eee5dc]">
                {pricingRules.map((rule) => {
                  const target = rule.vehicle
                    ? `${rule.vehicle.brand} ${rule.vehicle.model} · ${rule.vehicle.licensePlate}`
                    : rule.vehicleCategory?.name ?? "Unassigned";

                  return (
                    <div
                      key={rule.id}
                      className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-semibold">
                            {rule.name}
                          </h4>

                          <span
                            className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                              rule.isActive
                                ? "bg-green-100 text-green-700"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {rule.isActive ? "ACTIVE" : "INACTIVE"}
                          </span>
                        </div>

                        <p className="mt-2 text-xs text-[#81766b]">
                          {formatRuleType(rule.type)}
                          {" · "}
                          {target}
                        </p>

                        <p className="mt-2 text-lg font-bold text-[#b77b3e]">
                          {formatMoney(
                            rule.amountCents,
                            rule.currency,
                          )}
                          {rule.type === "PER_KILOMETER" ||
                          rule.type === "DEADHEAD_PER_KILOMETER"
                            ? " / km"
                            : rule.type === "WAITING_PER_MINUTE"
                              ? " / min"
                              : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <form
                          action={updatePricingRule}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <input
                            type="hidden"
                            name="id"
                            value={rule.id}
                          />

                          <input
                            name="name"
                            required
                            maxLength={120}
                            defaultValue={rule.name}
                            className="w-40 rounded-lg border border-[#e5dbd1] px-3 py-2 text-xs outline-none focus:border-[#c58b48]"
                          />

                          <input
                            name="amount"
                            type="number"
                            min="0"
                            max="1000000"
                            step="0.01"
                            required
                            defaultValue={(
                              rule.amountCents / 100
                            ).toFixed(2)}
                            className="w-24 rounded-lg border border-[#e5dbd1] px-3 py-2 text-xs outline-none focus:border-[#c58b48]"
                          />

                          <button
                            type="submit"
                            className="rounded-lg bg-[#171717] px-4 py-2 text-xs font-semibold text-[#e3ae70] hover:bg-[#30251b]"
                          >
                            Save
                          </button>
                        </form>

                        <form action={togglePricingRule}>
                          <input
                            type="hidden"
                            name="id"
                            value={rule.id}
                          />

                          <button
                            type="submit"
                            className="rounded-lg border border-[#e5dbd1] px-4 py-2 text-xs font-semibold transition hover:bg-[#f7f2ed]"
                          >
                            {rule.isActive
                              ? "Deactivate"
                              : "Activate"}
                          </button>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* EXTRA SERVICES */}
        <section className="mt-12">
          <div className="mb-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#c58b48]">
              Section 02
            </p>

            <h2 className="mt-2 text-xl font-semibold">
              Additional Services
            </h2>

            <p className="mt-1 text-sm text-[#81766b]">
              Manage optional services customers can select during booking.
            </p>
          </div>

          {/* CREATE EXTRA */}
          <div className="rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm sm:p-6">
            <h3 className="font-semibold">
              Add Extra Service
            </h3>

            <form
              action={createExtraService}
              className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            >
              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Service Name
                </label>

                <input
                  name="name"
                  required
                  maxLength={120}
                  placeholder="Child Safety Seat"
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Pricing Type
                </label>

                <select
                  name="pricingType"
                  defaultValue="FIXED"
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                >
                  <option value="FIXED">
                    Fixed Price
                  </option>

                  <option value="PER_UNIT">
                    Per Unit
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Price ({currency})
                </label>

                <input
                  name="amount"
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  required
                  placeholder="25.00"
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold">
                  Maximum Quantity
                </label>

                <input
                  name="maxQuantity"
                  type="number"
                  min="1"
                  max="100"
                  defaultValue="1"
                  required
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-2 block text-xs font-semibold">
                  Description
                </label>

                <input
                  name="description"
                  maxLength={500}
                  placeholder="Optional service description..."
                  className="w-full rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
                />
              </div>

              <div className="md:col-span-2 xl:col-span-3">
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#171717] px-5 py-3 text-sm font-semibold text-[#e3ae70] transition hover:bg-[#30251b]"
                >
                  + Add Extra Service
                </button>
              </div>
            </form>
          </div>

          {/* EXTRA SERVICE LIST */}
          <div className="mt-5 overflow-hidden rounded-2xl border border-[#e5dbd1] bg-white shadow-sm">
            <div className="border-b border-[#eee5dc] px-5 py-5">
              <h3 className="font-semibold">
                Service Directory
              </h3>

              <p className="mt-1 text-xs text-[#81766b]">
                Update service prices and availability.
              </p>
            </div>

            {extraServices.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-[#81766b]">
                No additional services have been created.
              </div>
            ) : (
              <div className="divide-y divide-[#eee5dc]">
                {extraServices.map((service) => (
                  <div
                    key={service.id}
                    className="p-5"
                  >
                    <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-semibold">
                            {service.name}
                          </h4>

                          <span
                            className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                              service.isActive
                                ? "bg-green-100 text-green-700"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {service.isActive ? "ACTIVE" : "INACTIVE"}
                          </span>
                        </div>

                        <p className="mt-2 text-xs text-[#81766b]">
                          {service.description ||
                            "No description provided."}
                        </p>

                        <p className="mt-2 text-sm font-bold text-[#b77b3e]">
                          {formatMoney(
                            service.priceCents,
                            service.currency,
                          )}
                          {service.pricingType === "PER_UNIT"
                            ? " / unit"
                            : " fixed"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <form
                          action={updateExtraService}
                          className="grid grid-cols-2 gap-2 sm:flex"
                        >
                          <input
                            type="hidden"
                            name="id"
                            value={service.id}
                          />

                          <input
                            name="name"
                            required
                            maxLength={120}
                            defaultValue={service.name}
                            className="col-span-2 w-full rounded-lg border border-[#e5dbd1] px-3 py-2 text-xs outline-none focus:border-[#c58b48] sm:col-span-1 sm:w-36"
                          />

                          <input
                            name="amount"
                            type="number"
                            min="0"
                            max="1000000"
                            step="0.01"
                            required
                            defaultValue={(
                              service.priceCents / 100
                            ).toFixed(2)}
                            className="w-full rounded-lg border border-[#e5dbd1] px-3 py-2 text-xs outline-none focus:border-[#c58b48] sm:w-24"
                          />

                          <input
                            name="maxQuantity"
                            type="number"
                            min="1"
                            max="100"
                            required
                            defaultValue={service.maxQuantity}
                            className="w-full rounded-lg border border-[#e5dbd1] px-3 py-2 text-xs outline-none focus:border-[#c58b48] sm:w-20"
                          />

                          <input
                            name="description"
                            maxLength={500}
                            defaultValue={service.description ?? ""}
                            placeholder="Description"
                            className="col-span-2 w-full rounded-lg border border-[#e5dbd1] px-3 py-2 text-xs outline-none focus:border-[#c58b48] sm:col-span-1 sm:w-40"
                          />

                          <button
                            type="submit"
                            className="col-span-2 rounded-lg bg-[#171717] px-4 py-2 text-xs font-semibold text-[#e3ae70] hover:bg-[#30251b] sm:col-span-1"
                          >
                            Save
                          </button>
                        </form>

                        <form action={toggleExtraService}>
                          <input
                            type="hidden"
                            name="id"
                            value={service.id}
                          />

                          <button
                            type="submit"
                            className="rounded-lg border border-[#e5dbd1] px-4 py-2 text-xs font-semibold transition hover:bg-[#f7f2ed]"
                          >
                            {service.isActive
                              ? "Deactivate"
                              : "Activate"}
                          </button>
                        </form>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* IMPORTANT NOTICE */}
        <section className="mt-8 rounded-2xl border border-[#e8d4b9] bg-[#fff9f1] p-5">
          <h3 className="text-sm font-semibold text-[#8d5e2f]">
            Pricing Configuration Notice
          </h3>

          <p className="mt-2 text-xs leading-relaxed text-[#8b7560]">
            Changes to active pricing rules and extra services can affect
            new booking quotes. Existing reservations retain their saved
            price snapshots. Always review your rates before activating
            a new pricing rule.
          </p>
        </section>

        <footer className="mt-7 text-center text-[10px] text-[#a49a90]">
          TORONTO RIO · PRICING MANAGEMENT
        </footer>
      </section>
    </div>
  );
}