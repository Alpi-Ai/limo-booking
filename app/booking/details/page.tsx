
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import BookingDetailsForm from "./booking-details-form";

type SearchParams = {
  [key: string]: string | string[] | undefined;
};

export default async function BookingDetailsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;

  const tripData: Record<string, string> = {};

  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") {
      tripData[key] = value;
    }
  }

  const vehicleId = tripData.vehicle;

  if (
    !vehicleId ||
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

  const selectedVehicleName = `${vehicle.brand} ${vehicle.model}`;

  return (
    <BookingDetailsForm
      tripData={tripData}
      selectedVehicleName={selectedVehicleName}
    />
  );
}
