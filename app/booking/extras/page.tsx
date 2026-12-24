import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "../../../lib/prisma";
import ExtrasSelectionForm from "./extras-selection-form";

type SearchParams = {
  [key: string]: string | string[] | undefined;
};

export default async function ExtrasPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;

  const vehicleId =
    typeof params.vehicle === "string" ? params.vehicle : "";

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      vehicleId
    )
  ) {
    notFound();
  }

  const vehicle = await prisma.vehicle.findFirst({
    where: {
      id: vehicleId,
      status: "ACTIVE",
    },
    select: {
      brand: true,
      model: true,
    },
  });

  if (!vehicle) {
    notFound();
  }

  const pickup =
    typeof params.pickup === "string" ? params.pickup : "—";

  const dropoff =
    typeof params.dropoff === "string" ? params.dropoff : "—";

  const extraServices = await prisma.extraService.findMany({
    where: {
      isActive: true,
    },
    orderBy: {
      name: "asc",
    },
    select: {
      id: true,
      name: true,
      description: true,
      pricingType: true,
      priceCents: true,
      currency: true,
      maxQuantity: true,
    },
  });

  const queryString = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") {
      queryString.set(key, value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        queryString.append(key, item);
      }
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f2ed] text-[#171717]">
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

      <section className="px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto max-w-3xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#c59655]">
            Step 04 · Additional Services
          </p>

          <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">
            Enhance Your Journey
          </h1>

          <p className="mt-3 text-sm leading-6 text-[#77716b]">
            Customize your journey with optional additional services.
            Select only the services you need.
          </p>

          <div className="mt-8 rounded-2xl bg-[#111111] p-6 text-white sm:p-8">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#e3ae70]">
              Your Selection
            </p>

            <h2 className="mt-3 text-xl font-semibold">
              {vehicle.brand} {vehicle.model}
            </h2>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-[#e3ae70]">Pickup</p>
                <p className="mt-1 break-words text-sm">{pickup}</p>
              </div>

              <div>
                <p className="text-xs text-[#e3ae70]">Destination</p>
                <p className="mt-1 break-words text-sm">{dropoff}</p>
              </div>
            </div>
          </div>

          <ExtrasSelectionForm
            services={extraServices}
            queryString={queryString.toString()}
          />
        </div>
      </section>

      <footer className="bg-[#111111] px-5 py-8 text-center text-xs text-white/50">
        © {new Date().getFullYear()} Toronto Rio Limo. All rights reserved.
      </footer>
    </main>
  );
}