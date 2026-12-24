import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "../../../../auth";
import { prisma } from "../../../../lib/prisma";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  DRIVER_ASSIGNED: "Assigned",
  DRIVER_EN_ROUTE: "En Route",
  DRIVER_ARRIVED: "Arrived",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "No Show",
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getStatusStyle(status: string) {
  if (status === "COMPLETED") {
    return "bg-green-100 text-green-700";
  }

  if (status === "CANCELLED" || status === "NO_SHOW") {
    return "bg-red-100 text-red-700";
  }

  if (status === "IN_PROGRESS") {
    return "bg-blue-100 text-blue-700";
  }

  return "bg-amber-100 text-amber-800";
}

export default async function DriverTripsPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  if (session.user.role !== "DRIVER") {
    redirect("/");
  }

  const driver = await prisma.driver.findUnique({
    where: {
      userId: session.user.id,
    },
    select: {
      id: true,
      status: true,
      user: {
        select: {
          isActive: true,
        },
      },
    },
  });

  if (
    !driver ||
    driver.status !== "ACTIVE" ||
    !driver.user.isActive
  ) {
    redirect("/login");
  }

  const assignments = await prisma.bookingAssignment.findMany({
    where: {
      driverId: driver.id,
    },
    include: {
      booking: {
        include: {
          bookingGroup: true,
          stops: {
            orderBy: {
              sequence: "asc",
            },
          },
        },
      },
      vehicle: true,
    },
    orderBy: {
      booking: {
        pickupDateTime: "desc",
      },
    },
  });

  const activeTrips = assignments.filter(
    (assignment) =>
      assignment.unassignedAt === null &&
      !["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"].includes(
        assignment.booking.status
      )
  );

  const tripHistory = assignments.filter(
    (assignment) =>
      ["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"].includes(
        assignment.booking.status
      )
  );

  return (
    <main className="min-h-screen bg-[#f7f2ed] px-5 py-8 text-[#111111]">
      <div className="mx-auto max-w-6xl">

        <Link
          href="/driver"
          className="text-sm font-medium text-[#a36e32] hover:underline"
        >
          ← Back to Dashboard
        </Link>

        <header className="mt-7">
          <p className="text-xs font-bold tracking-[0.25em] text-[#b9854b]">
            DRIVER WORKSPACE
          </p>

          <h1 className="mt-3 text-3xl font-semibold">
            My Trips
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            Manage your assigned trips and review completed journeys.
          </p>
        </header>

        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5">
            <p className="text-sm text-gray-500">
              Active Trips
            </p>
            <p className="mt-2 text-3xl font-semibold">
              {activeTrips.length}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5">
            <p className="text-sm text-gray-500">
              Completed Trips
            </p>
            <p className="mt-2 text-3xl font-semibold">
              {
                tripHistory.filter(
                  (item) => item.booking.status === "COMPLETED"
                ).length
              }
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5">
            <p className="text-sm text-gray-500">
              Total Assigned
            </p>
            <p className="mt-2 text-3xl font-semibold">
              {assignments.length}
            </p>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold">
            Active Trips
          </h2>

          <div className="mt-5 space-y-4">
            {activeTrips.length === 0 ? (
              <div className="rounded-2xl border border-[#e8ddd4] bg-white p-8 text-center">
                <p className="font-medium">
                  No active trips
                </p>
                <p className="mt-2 text-sm text-gray-500">
                  Your assigned trips will appear here.
                </p>
              </div>
            ) : (
              activeTrips.map((assignment) => {
                const booking = assignment.booking;
                const pickup = booking.stops.find(
                  (stop) => stop.type === "PICKUP"
                );

                const dropoff = [...booking.stops]
                  .reverse()
                  .find((stop) => stop.type === "DROPOFF");

                return (
                  <article
                    key={assignment.id}
                    className="rounded-2xl border border-[#e8ddd4] bg-white p-6 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold tracking-wider text-[#a36e32]">
                          {booking.bookingGroup.referenceNumber}
                        </p>

                        <h3 className="mt-2 text-lg font-semibold">
                          {booking.bookingGroup.customerFirstName}{" "}
                          {booking.bookingGroup.customerLastName}
                        </h3>

                        <p className="mt-2 text-sm text-gray-500">
                          {formatDate(booking.pickupDateTime)}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-3 py-2 text-xs font-semibold ${getStatusStyle(
                          booking.status
                        )}`}
                      >
                        {STATUS_LABELS[booking.status] ?? booking.status}
                      </span>
                    </div>

                    <div className="mt-5 grid gap-4 border-t border-gray-100 pt-5 md:grid-cols-2">
                      <div>
                        <p className="text-xs font-bold uppercase text-gray-400">
                          Pickup
                        </p>
                        <p className="mt-1 text-sm">
                          {pickup?.address ?? "Not available"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase text-gray-400">
                          Drop-off
                        </p>
                        <p className="mt-1 text-sm">
                          {dropoff?.address ?? "Not available"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-gray-500">
                        {assignment.vehicle.brand}{" "}
                        {assignment.vehicle.model} ·{" "}
                        {assignment.vehicle.licensePlate}
                      </p>

                      <Link
                        href={`/driver/trips/${assignment.id}`}
                        className="rounded-xl bg-[#111111] px-5 py-3 text-sm font-semibold text-white hover:bg-[#333333]"
                      >
                        View Trip →
                      </Link>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-semibold">
            Trip History
          </h2>

          <div className="mt-5 overflow-hidden rounded-2xl border border-[#e8ddd4] bg-white">
            {tripHistory.length === 0 ? (
              <p className="p-8 text-center text-sm text-gray-500">
                No completed or cancelled trips yet.
              </p>
            ) : (
              <div className="divide-y divide-gray-100">
                {tripHistory.map((assignment) => {
                  const booking = assignment.booking;

                  return (
                    <div
                      key={assignment.id}
                      className="flex flex-wrap items-center justify-between gap-4 p-5"
                    >
                      <div>
                        <p className="text-sm font-semibold">
                          {booking.bookingGroup.referenceNumber}
                        </p>

                        <p className="mt-1 text-sm text-gray-500">
                          {booking.bookingGroup.customerFirstName}{" "}
                          {booking.bookingGroup.customerLastName}
                        </p>

                        <p className="mt-1 text-xs text-gray-400">
                          {formatDate(booking.pickupDateTime)}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`rounded-full px-3 py-2 text-xs font-semibold ${getStatusStyle(
                            booking.status
                          )}`}
                        >
                          {STATUS_LABELS[booking.status] ?? booking.status}
                        </span>

                        <Link
                          href={`/driver/trips/${assignment.id}`}
                          className="text-sm font-semibold text-[#a36e32] hover:underline"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

      </div>
    </main>
  );
}