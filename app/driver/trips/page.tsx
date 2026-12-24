import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

const statusLabels: Record<string, string> = {
  PENDING_PAYMENT: "Payment Pending",
  CONFIRMED: "Confirmed",
  DRIVER_ASSIGNED: "Driver Assigned",
  DRIVER_EN_ROUTE: "On the Way",
  DRIVER_ARRIVED: "Arrived",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  NO_SHOW: "No Show",
};

const statusStyles: Record<string, string> = {
  PENDING_PAYMENT: "bg-orange-100 text-orange-700",
  CONFIRMED: "bg-blue-100 text-blue-700",
  DRIVER_ASSIGNED: "bg-purple-100 text-purple-700",
  DRIVER_EN_ROUTE: "bg-indigo-100 text-indigo-700",
  DRIVER_ARRIVED: "bg-amber-100 text-amber-700",
  IN_PROGRESS: "bg-emerald-100 text-emerald-700",
  COMPLETED: "bg-gray-100 text-gray-600",
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatTime(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

function getStatusLabel(status: string) {
  return statusLabels[status] ?? status.replaceAll("_", " ");
}

function getStatusStyle(status: string) {
  return statusStyles[status] ?? "bg-gray-100 text-gray-600";
}

function getMapsUrl(stops: { address: string; type: string }[]) {
  const pickup = stops.find((stop) => stop.type === "PICKUP");
  const dropoff = [...stops].reverse().find(
    (stop) => stop.type === "DROPOFF"
  );

  if (!pickup || !dropoff) return null;

  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    pickup.address
  )}&destination=${encodeURIComponent(
    dropoff.address
  )}&travelmode=driving`;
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
    },
  });

  if (!driver || driver.status !== "ACTIVE") {
    redirect("/login");
  }

  const assignments = await prisma.bookingAssignment.findMany({
    where: {
      driverId: driver.id,
      unassignedAt: null,
      booking: {
        status: {
          notIn: ["CANCELLED", "EXPIRED"],
        },
      },
    },
    include: {
      booking: {
        include: {
          bookingGroup: {
            select: {
              referenceNumber: true,
              customerFirstName: true,
              customerLastName: true,
              customerPhone: true,
            },
          },
          stops: {
            orderBy: {
              sequence: "asc",
            },
          },
        },
      },
      vehicle: {
        select: {
          brand: true,
          model: true,
          licensePlate: true,
        },
      },
    },
    orderBy: {
      booking: {
        pickupDateTime: "asc",
      },
    },
  });

  const now = new Date();

  const upcomingTrips = assignments.filter(
    (item) => item.booking.pickupDateTime >= now
  );

  const pastTrips = assignments.filter(
    (item) => item.booking.pickupDateTime < now
  );

  return (
    <main className="min-h-screen bg-[#f7f2ed] text-[#171717]">
      <header className="bg-[#111111] px-5 py-5 text-white sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div>
            <p className="text-lg font-bold tracking-[0.2em] text-[#e3ae70]">
              TORONTO RIO
            </p>
            <p className="mt-1 text-[10px] tracking-[0.25em] text-gray-400">
              DRIVER PORTAL
            </p>
          </div>

          <Link
            href="/driver"
            className="rounded-lg border border-white/20 px-4 py-2 text-sm transition hover:bg-white/10"
          >
            Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <Link
            href="/driver"
            className="text-sm text-[#a36e32] hover:underline"
          >
            ← Back to Dashboard
          </Link>

          <p className="mt-6 text-xs font-bold tracking-[0.25em] text-[#b27b3f]">
            DRIVER WORKSPACE
          </p>

          <h1 className="mt-2 text-3xl font-semibold">
            My Trips
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            View your assigned journeys and passenger information.
          </p>
        </div>

        <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5">
            <p className="text-xs text-gray-500">Total Trips</p>
            <p className="mt-2 text-3xl font-bold">
              {assignments.length}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5">
            <p className="text-xs text-gray-500">Upcoming</p>
            <p className="mt-2 text-3xl font-bold text-[#b27b3f]">
              {upcomingTrips.length}
            </p>
          </div>

          <div className="col-span-2 rounded-2xl border border-[#e8ddd4] bg-white p-5 sm:col-span-1">
            <p className="text-xs text-gray-500">Past Trips</p>
            <p className="mt-2 text-3xl font-bold text-gray-500">
              {pastTrips.length}
            </p>
          </div>
        </div>

        {assignments.length === 0 ? (
          <div className="rounded-2xl border border-[#e8ddd4] bg-white px-5 py-16 text-center">
            <div className="text-4xl">🚘</div>
            <h2 className="mt-4 text-lg font-semibold">
              No assigned trips yet
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              Your assigned journeys will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {[
              {
                title: "Upcoming Trips",
                description: "Your future scheduled journeys.",
                trips: upcomingTrips,
              },
              {
                title: "Past Trips",
                description: "Your previous scheduled journeys.",
                trips: pastTrips,
              },
            ].map((section) => (
              <section key={section.title}>
                <div className="mb-4">
                  <h2 className="text-xl font-semibold">
                    {section.title}
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {section.description}
                  </p>
                </div>

                {section.trips.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#d9cbbf] bg-white/60 p-8 text-center">
                    <p className="text-sm text-gray-500">
                      No trips in this section.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {section.trips.map((assignment) => {
                      const booking = assignment.booking;
                      const customer = booking.bookingGroup;
                      const mapsUrl = getMapsUrl(booking.stops);

                      return (
                        <article
                          key={assignment.id}
                          className="rounded-2xl border border-[#e8ddd4] bg-white p-5 shadow-sm sm:p-6"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="text-xs font-bold tracking-wider text-[#b27b3f]">
                                BOOKING {customer.referenceNumber}
                              </p>

                              <h3 className="mt-2 text-lg font-semibold">
                                {formatDate(booking.pickupDateTime)}
                              </h3>

                              <p className="mt-1 text-sm text-gray-500">
                                Pickup at{" "}
                                {formatTime(booking.pickupDateTime)}
                              </p>
                            </div>

                            <span
                              className={`rounded-full px-3 py-2 text-xs font-semibold ${getStatusStyle(
                                booking.status
                              )}`}
                            >
                              {getStatusLabel(booking.status)}
                            </span>
                          </div>

                          <div className="mt-5 grid gap-5 border-t border-[#eee5de] pt-5 sm:grid-cols-2">
                            <div>
                              <p className="text-xs font-semibold text-gray-400">
                                PASSENGER
                              </p>

                              <p className="mt-2 font-semibold">
                                {customer.customerFirstName}{" "}
                                {customer.customerLastName}
                              </p>

                              <a
                                href={`tel:${customer.customerPhone}`}
                                className="mt-1 inline-block text-sm text-[#a36e32] underline"
                              >
                                {customer.customerPhone}
                              </a>

                              <p className="mt-2 text-sm text-gray-500">
                                {booking.passengerCount} passengers ·{" "}
                                {booking.luggageCount} luggage
                              </p>
                            </div>

                            <div>
                              <p className="text-xs font-semibold text-gray-400">
                                ASSIGNED VEHICLE
                              </p>

                              <p className="mt-2 font-semibold">
                                {assignment.vehicle.brand}{" "}
                                {assignment.vehicle.model}
                              </p>

                              <p className="mt-1 text-sm text-gray-500">
                                Plate: {assignment.vehicle.licensePlate}
                              </p>
                            </div>
                          </div>

                          <div className="mt-5 border-t border-[#eee5de] pt-5">
                            <p className="text-xs font-semibold text-gray-400">
                              JOURNEY ROUTE
                            </p>

                            <div className="mt-4 space-y-4">
                              {booking.stops.map((stop) => (
                                <div
                                  key={stop.id}
                                  className="flex gap-3"
                                >
                                  <div className="mt-1 h-3 w-3 shrink-0 rounded-full bg-[#c59655]" />

                                  <div>
                                    <p className="text-xs font-semibold text-[#a36e32]">
                                      {stop.type === "PICKUP"
                                        ? "PICKUP"
                                        : stop.type === "DROPOFF"
                                          ? "DROP-OFF"
                                          : "ADDITIONAL STOP"}
                                    </p>

                                    {stop.placeName && (
                                      <p className="mt-1 text-sm font-medium">
                                        {stop.placeName}
                                      </p>
                                    )}

                                    <p className="mt-1 text-sm text-gray-600">
                                      {stop.address}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {booking.specialRequests && (
                            <div className="mt-5 rounded-xl bg-[#f7f2ed] p-4">
                              <p className="text-xs font-semibold text-[#a36e32]">
                                SPECIAL REQUESTS
                              </p>
                              <p className="mt-2 text-sm text-gray-600">
                                {booking.specialRequests}
                              </p>
                            </div>
                          )}

                          {mapsUrl && (
                            <div className="mt-5 border-t border-[#eee5de] pt-5">
                              <a
                                href={mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex w-full items-center justify-center rounded-xl bg-[#171717] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#333] sm:w-auto"
                              >
                                Open Route in Google Maps ↗
                              </a>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}