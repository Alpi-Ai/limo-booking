import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { saveCompanySettings } from "./actions";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{
    saved?: string;
  }>;
};

function Field({
  label,
  name,
  defaultValue,
  type = "text",
  step,
  min,
  max,
  suffix,
}: {
  label: string;
  name: string;
  defaultValue: string | number;
  type?: string;
  step?: string;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-semibold text-[#5f5851]">
        {label}
      </span>

      <div className="flex items-center rounded-lg border border-[#e4ddd4] bg-[#fcfbf9] focus-within:border-[#c58b48]">
        <input
          name={name}
          type={type}
          defaultValue={defaultValue}
          step={step}
          min={min}
          max={max}
          required
          className="w-full rounded-lg bg-transparent px-4 py-3 text-sm outline-none"
        />

        {suffix && (
          <span className="px-3 text-xs text-[#999087]">
            {suffix}
          </span>
        )}
      </div>
    </label>
  );
}

export default async function AdminSettingsPage({
  searchParams,
}: PageProps) {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const [settings, params] = await Promise.all([
    prisma.companySettings.findUnique({
      where: {
        singletonKey: "default",
      },
    }),
    searchParams,
  ]);

  const values = settings ?? {
    companyName: "Toronto Rio Limo",
    currency: "CAD",
    timeZone: "America/Toronto",
    maximumAdvanceBookingDays: 90,
    minimumLeadTimeMinutes: 30,
    dynamicLeadTimeEnabled: true,
    preparationBufferMinutes: 20,
    freeDeadheadDistanceKm: 15,
    deadheadRateCentsPerKm: 0,
    longDistanceWarningKm: 250,
    freeWaitingMinutes: 15,
    waitingRateCentsPerMinute: 0,
    taxRateBasisPoints: 1300,
  };

  return (
    <div className="min-h-screen bg-[#f7f4ef] px-6 py-8 text-[#171717] md:px-10">
      <div className="mx-auto max-w-[1200px]">
        <header className="mb-8 border-b border-[#ded8ce] pb-7">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#b9854e]">
            Administration
          </p>

          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            Company Settings
          </h1>

          <p className="mt-2 text-sm text-[#77716a]">
            Manage company information, booking rules and operational fees.
          </p>
        </header>

        {params.saved === "1" && (
          <div className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-medium text-emerald-700">
            Settings saved successfully.
          </div>
        )}

        <form action={saveCompanySettings} className="space-y-7">
          {/* COMPANY */}

          <section className="rounded-xl border border-[#e5dbd1] bg-white p-6 shadow-sm">
            <div className="mb-6">
              <h2 className="text-lg font-semibold">
                Company Information
              </h2>

              <p className="mt-1 text-xs text-[#888078]">
                Basic company and regional settings.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Company Name"
                name="companyName"
                defaultValue={values.companyName}
              />

              <label className="block">
                <span className="mb-2 block text-xs font-semibold text-[#5f5851]">
                  Currency
                </span>

                <select
                  name="currency"
                  defaultValue={values.currency}
                  className="w-full rounded-lg border border-[#e4ddd4] bg-[#fcfbf9] px-4 py-3 text-sm outline-none"
                >
                  <option value="CAD">CAD - Canadian Dollar</option>
                  <option value="USD">USD - US Dollar</option>
                </select>
              </label>

              <Field
                label="Time Zone"
                name="timeZone"
                defaultValue={values.timeZone}
              />

              <Field
                label="Tax Rate"
                name="taxRatePercent"
                type="number"
                step="0.01"
                min={0}
                max={100}
                suffix="%"
                defaultValue={(
                  values.taxRateBasisPoints / 100
                ).toFixed(2)}
              />
            </div>
          </section>

          {/* BOOKING RULES */}

          <section className="rounded-xl border border-[#e5dbd1] bg-white p-6 shadow-sm">
            <div className="mb-6">
              <h2 className="text-lg font-semibold">
                Booking Rules
              </h2>

              <p className="mt-1 text-xs text-[#888078]">
                Control booking availability and preparation times.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Maximum Advance Booking"
                name="maximumAdvanceBookingDays"
                type="number"
                min={1}
                max={730}
                suffix="days"
                defaultValue={values.maximumAdvanceBookingDays}
              />

              <Field
                label="Minimum Lead Time"
                name="minimumLeadTimeMinutes"
                type="number"
                min={0}
                max={10080}
                suffix="minutes"
                defaultValue={values.minimumLeadTimeMinutes}
              />

              <Field
                label="Preparation Buffer"
                name="preparationBufferMinutes"
                type="number"
                min={0}
                max={1440}
                suffix="minutes"
                defaultValue={values.preparationBufferMinutes}
              />

              <Field
                label="Long Distance Warning"
                name="longDistanceWarningKm"
                type="number"
                step="0.1"
                min={1}
                max={10000}
                suffix="km"
                defaultValue={Number(
                  values.longDistanceWarningKm
                )}
              />
            </div>

            <label className="mt-6 flex items-center gap-3 rounded-lg bg-[#faf8f5] p-4">
              <input
                type="checkbox"
                name="dynamicLeadTimeEnabled"
                defaultChecked={values.dynamicLeadTimeEnabled}
                className="h-4 w-4 accent-[#c58b48]"
              />

              <span>
                <span className="block text-sm font-semibold">
                  Enable Dynamic Lead Time
                </span>

                <span className="mt-1 block text-xs text-[#888078]">
                  Allow booking validation to consider dynamic lead-time rules.
                </span>
              </span>
            </label>
          </section>

          {/* OPERATIONAL FEES */}

          <section className="rounded-xl border border-[#e5dbd1] bg-white p-6 shadow-sm">
            <div className="mb-6">
              <h2 className="text-lg font-semibold">
                Operational Fees
              </h2>

              <p className="mt-1 text-xs text-[#888078]">
                Configure deadhead and waiting charges.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Free Deadhead Distance"
                name="freeDeadheadDistanceKm"
                type="number"
                step="0.1"
                min={0}
                max={10000}
                suffix="km"
                defaultValue={Number(
                  values.freeDeadheadDistanceKm
                )}
              />

              <Field
                label="Deadhead Rate"
                name="deadheadRate"
                type="number"
                step="0.01"
                min={0}
                suffix={values.currency}
                defaultValue={(
                  values.deadheadRateCentsPerKm / 100
                ).toFixed(2)}
              />

              <Field
                label="Free Waiting Time"
                name="freeWaitingMinutes"
                type="number"
                min={0}
                max={1440}
                suffix="minutes"
                defaultValue={values.freeWaitingMinutes}
              />

              <Field
                label="Waiting Rate"
                name="waitingRate"
                type="number"
                step="0.01"
                min={0}
                suffix={`${values.currency} / min`}
                defaultValue={(
                  values.waitingRateCentsPerMinute / 100
                ).toFixed(2)}
              />
            </div>
          </section>

          {/* SAVE */}

          <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#e5dbd1] bg-white p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold">
                Save Company Settings
              </p>

              <p className="mt-1 text-xs text-[#888078]">
                Changes will be saved to the company settings database record.
              </p>
            </div>

            <button
              type="submit"
              className="rounded-lg bg-[#171717] px-8 py-3 text-sm font-semibold text-[#e3ae70] transition hover:bg-[#292929]"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}