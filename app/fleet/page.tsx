import { prisma } from "@/lib/prisma";
import FleetClient from "./fleet-client";

export default async function FleetPage({
  searchParams,
}: {
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
}) {
  const params = await searchParams;

  // ACTIVE VEHICLES FROM DATABASE

  const vehicles = await prisma.vehicle.findMany({
    where: {
      status: "ACTIVE",
    },

    include: {
      category: true,

      pricingRules: {
        where: {
          type: "PER_KILOMETER",
          isActive: true,
        },

        take: 1,
      },
    },

    orderBy: {
      brand: "asc",
    },
  });

  // DATABASE VEHICLES -> FRONTEND FORMAT

  const fleetVehicles = vehicles.map((vehicle) => ({
    id: vehicle.id,

    name: `${vehicle.brand} ${vehicle.model}`,

    category: vehicle.category.name,

    passengers:
      vehicle.passengerCapacity ??
      vehicle.category.passengerCapacity,

    luggage:
      vehicle.luggageCapacity ??
      vehicle.category.luggageCapacity,

    priceCents:
      vehicle.pricingRules[0]?.amountCents ?? null,

    image:
      vehicle.brand === "Cadillac"
        ? "/images/cadillacescalade.jpg"
        : vehicle.brand === "Lincoln"
          ? "/images/lincolnnavigator.jpg"
          : vehicle.brand === "Chevrolet"
            ? "/images/ChevroletSuburban.jpg"
            : vehicle.brand === "GMC"
              ? "/images/gmcyukon.jpg"
              : vehicle.model === "E-Class"
                ? "/images/Mercedes-Benz E-Class.jpg"
                : "/images/Mercedes-Benz Sprinter.jpg",
  }));

  // PRESERVE RESERVATION PARAMETERS

  const tripData: Record<string, string> = {};

  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") {
      tripData[key] = value;
    } else if (Array.isArray(value) && value.length > 0) {
      tripData[key] = value[0];
    }
  }

  return (
    <FleetClient
      vehicles={fleetVehicles}
      tripData={tripData}
    />
  );
}