import { notFound } from "next/navigation";
import { prisma } from "../../../lib/prisma";
import ReviewClient from "./review-client";

type SearchParams = {
  [key: string]: string | string[] | undefined;
};

export default async function ReviewPage({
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

  const services = await prisma.extraService.findMany({
    where: {
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      priceCents: true,
      currency: true,
      pricingType: true,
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
    <ReviewClient
      vehicleName={`${vehicle.brand} ${vehicle.model}`}
      services={services}
      queryString={queryString.toString()}
    />
  );
}