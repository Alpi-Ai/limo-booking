import { redirect } from "next/navigation";
import { auth, signOut } from "../../auth";
import { prisma } from "../../lib/prisma";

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
  CANCELLED: "bg-red-100 text-red-700",
  EXPIRED: "bg-red-100 text-red-700",
  NO_SHOW: "bg-red-100 text-red-700",
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    weekday: "long",
    year: "numeric",
    month: "long",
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

function getTorontoDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function stopLabel(type: string) {
  if (type === "PICKUP") return "Pickup";
  if (type === "DROPOFF") return "Drop-off";
  return "Additional Stop";
}

function getStatusLabel(status: string) {
  return statusLabels[status] ?? status.replaceAll("_", " ");
}

function getStatusStyle(status: string) {
  return statusStyles[status] ?? "bg-gray-100 text-gray-600";
}

function getMapsUrl(stops: { address: string; type: string }[]) {
  const pickup = stops.find((stop) => stop.type === "PICKUP");
  const dropoff = [...stops]
    .reverse()
    .find((stop) => stop.type === "DROPOFF");

  if (!pickup || !dropoff) return null;

  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    pickup.address
  )}&destination=${encodeURIComponent(
    dropoff.address
  )}&travelmode=driving`;
}

export default async function DriverPage() {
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
      firstName: true,
      lastName: true,
      phone: true,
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
  const todayKey = getTorontoDateKey(now);

  const todayTrips = assignments.filter(
    (assignment) =>
      getTorontoDateKey(assignment.booking.pickupDateTime) === todayKey
  );

  const upcomingTrips = assignments.filter(
    (assignment) =>
      assignment.booking.pickupDateTime.getTime() > now.getTime()
  );

  const activeTrips = assignments.filter((assignment) =>
    ["DRIVER_EN_ROUTE", "DRIVER_ARRIVED", "IN_PROGRESS"].includes(
      assignment.booking.status
    )
  );

  const nextTrip = upcomingTrips[0] ?? null;

  const firstName = driver.firstName;

  return (
    <main className="min-h-screen bg-[#f7f2ed] text-[#171717]">
      {/* HEADER */}

      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#111111] px-5 py-4 text-white shadow-lg sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div>
            <p className="text-lg font-bold tracking-[0.2em] text-[#e3ae70]">
              TORONTO RIO
            </p>

            <p className="mt-1 text-[10px] tracking-[0.25em] text-gray-400">
              DRIVER PORTAL
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">
                {driver.firstName} {driver.lastName}
              </p>

              <p className="text-xs text-emerald-400">
                ● Active Driver
              </p>
            </div>

            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button
                type="submit"
                className="rounded-lg border border-white/20 px-4 py-2 text-sm transition hover:bg-white/10"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">

        {/* WELCOME */}

        <section>
          <p className="text-xs font-bold tracking-[0.25em] text-[#b27b3f]">
            DRIVER DASHBOARD
          </p>

          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight">
                Good day, {firstName}
              </h1>

              <p className="mt-2 text-sm text-gray-500">
                Here is your driving schedule and daily overview.
              </p>
            </div>

            <div className="rounded-xl border border-[#e8ddd4] bg-white px-4 py-3">
              <p className="text-xs text-gray-500">Today</p>

              <p className="mt-1 text-sm font-semibold">
                {formatDate(now)}
              </p>
            </div>
          </div>
        </section>

        {/* STATISTICS */}

        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-gray-500">
              Today's Trips
            </p>

            <p className="mt-3 text-3xl font-bold">
              {todayTrips.length}
            </p>

            <p className="mt-2 text-xs text-gray-400">
              Scheduled for today
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-gray-500">
              Total Assigned
            </p>

            <p className="mt-3 text-3xl font-bold">
              {assignments.length}
            </p>

            <p className="mt-2 text-xs text-gray-400">
              All assigned trips
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-gray-500">
              Active Trips
            </p>

            <p className="mt-3 text-3xl font-bold text-emerald-600">
              {activeTrips.length}
            </p>

            <p className="mt-2 text-xs text-gray-400">
              Currently in progress
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-gray-500">
              Upcoming Trips
            </p>

            <p className="mt-3 text-3xl font-bold text-[#b27b3f]">
              {upcomingTrips.length}
            </p>

            <p className="mt-2 text-xs text-gray-400">
              Future scheduled trips
            </p>
          </div>

        </section>

        {/* NEXT TRIP */}

        <section className="overflow-hidden rounded-2xl bg-[#171717] text-white shadow-lg">

          <div className="border-b border-white/10 px-6 py-5">
            <p className="text-xs font-bold tracking-[0.25em] text-[#e3ae70]">
              NEXT ASSIGNMENT
            </p>

            <h2 className="mt-2 text-xl font-semibold">
              Your Next Trip
            </h2>
          </div>

          {nextTrip ? (
            <div className="grid gap-6 p-6 md:grid-cols-2">

              <div>
                <p className="text-xs text-gray-400">
                  Booking Reference
                </p>

                <p className="mt-2 text-xl font-bold text-[#e3ae70]">
                  {nextTrip.booking.bookingGroup.referenceNumber}
                </p>

                <p className="mt-5 text-sm text-gray-400">
                  Pickup Date
                </p>

                <p className="mt-1 font-semibold">
                  {formatDate(nextTrip.booking.pickupDateTime)}
                </p>

                <p className="mt-4 text-sm text-gray-400">
                  Pickup Time
                </p>

                <p className="mt-1 text-2xl font-bold">
                  {formatTime(nextTrip.booking.pickupDateTime)}
                </p>
              </div>

              <div className="rounded-xl bg-white/5 p-5">

                <p className="text-xs font-semibold text-[#e3ae70]">
                  PASSENGER
                </p>

                <p className="mt-2 text-lg font-semibold">
                  {nextTrip.booking.bookingGroup.customerFirstName}{" "}
                  {nextTrip.booking.bookingGroup.customerLastName}
                </p>

                <a
                  href={`tel:${nextTrip.booking.bookingGroup.customerPhone}`}
                  className="mt-2 inline-block text-sm text-gray-300 underline"
                >
                  {nextTrip.booking.bookingGroup.customerPhone}
                </a>

                <div className="mt-5 border-t border-white/10 pt-4">
                  <p className="text-xs text-gray-400">
                    Assigned Vehicle
                  </p>

                  <p className="mt-2 font-medium">
                    {nextTrip.vehicle.brand} {nextTrip.vehicle.model}
                  </p>

                  <p className="mt-1 text-sm text-gray-400">
                    {nextTrip.vehicle.licensePlate}
                  </p>
                </div>

                {getMapsUrl(nextTrip.booking.stops) && (
                  <a
                    href={getMapsUrl(nextTrip.booking.stops)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 flex w-full items-center justify-center rounded-lg bg-[#c59655] px-4 py-3 text-sm font-semibold text-black transition hover:bg-[#e3ae70]"
                  >
                    Open Navigation ↗
                  </a>
                )}

              </div>
            </div>
          ) : (
            <div className="px-6 py-10 text-center">
              <p className="text-lg font-semibold">
                No upcoming trips
              </p>

              <p className="mt-2 text-sm text-gray-400">
                Your next assigned trip will appear here.
              </p>
            </div>
          )}

        </section>

        {/* TODAY'S TRIPS */}

        <section className="rounded-2xl border border-[#e8ddd4] bg-white p-5 shadow-sm sm:p-7">

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">
                Today's Schedule
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Your trips scheduled for today.
              </p>
            </div>

            <span className="rounded-full bg-[#f7f2ed] px-4 py-2 text-sm font-semibold">
              {todayTrips.length} Trips
            </span>
          </div>

          {todayTrips.length === 0 ? (
            <div className="mt-6 rounded-xl bg-[#f7f2ed] px-5 py-10 text-center">
              <p className="font-semibold">
                No trips scheduled for today
              </p>

              <p className="mt-2 text-sm text-gray-500">
                Enjoy your free time. New assignments will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {todayTrips.map((assignment) => {
                const booking = assignment.booking;
                const customer = booking.bookingGroup;

                return (
                  <article
                    key={assignment.id}
                    className="rounded-xl border border-[#e8ddd4] p-5 transition hover:border-[#c59655]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">

                      <div>
                        <p className="text-xs font-bold tracking-wider text-[#b27b3f]">
                          {customer.referenceNumber}
                        </p>

                        <h3 className="mt-2 text-lg font-semibold">
                          {formatTime(booking.pickupDateTime)}
                        </h3>

                        <p className="mt-1 text-sm text-gray-500">
                          {customer.customerFirstName}{" "}
                          {customer.customerLastName}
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

                    <div className="mt-4 grid gap-4 border-t border-[#eee5de] pt-4 sm:grid-cols-2">

                      <div>
                        <p className="text-xs text-gray-400">
                          Passengers
                        </p>

                        <p className="mt-1 text-sm font-medium">
                          {booking.passengerCount} passengers ·{" "}
                          {booking.luggageCount} luggage
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-gray-400">
                          Vehicle
                        </p>

                        <p className="mt-1 text-sm font-medium">
                          {assignment.vehicle.brand}{" "}
                          {assignment.vehicle.model}
                        </p>

                        <p className="text-xs text-gray-500">
                          {assignment.vehicle.licensePlate}
                        </p>
                      </div>

                    </div>

                    {booking.stops.length > 0 && (
                      <div className="mt-4 border-t border-[#eee5de] pt-4">
                        <p className="text-xs font-semibold text-gray-500">
                          ROUTE
                        </p>

                        <div className="mt-3 space-y-3">
                          {booking.stops.map((stop) => (
                            <div
                              key={stop.id}
                              className="flex gap-3"
                            >
                              <div className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#c59655]" />

                              <div>
                                <p className="text-xs font-semibold text-[#a36e32]">
                                  {stopLabel(stop.type)}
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
                    )}

                    {(booking.flightNumber ||
                      booking.airline ||
                      booking.airportTerminal) && (
                      <div className="mt-4 rounded-lg bg-[#f7f2ed] p-4">
                        <p className="text-xs font-semibold text-[#a36e32]">
                          FLIGHT INFORMATION
                        </p>

                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                          {booking.flightNumber && (
                            <span>
                              Flight: {booking.flightNumber}
                            </span>
                          )}

                          {booking.airline && (
                            <span>
                              Airline: {booking.airline}
                            </span>
                          )}

                          {booking.airportTerminal && (
                            <span>
                              Terminal: {booking.airportTerminal}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {booking.specialRequests && (
                      <div className="mt-4 rounded-lg bg-[#f7f2ed] p-4">
                        <p className="text-xs font-semibold text-[#a36e32]">
                          SPECIAL REQUESTS
                        </p>

                        <p className="mt-2 text-sm text-gray-600">
                          {booking.specialRequests}
                        </p>
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap gap-3 border-t border-[#eee5de] pt-4">

                      <a
                        href={`tel:${customer.customerPhone}`}
                        className="rounded-lg border border-[#e8ddd4] px-4 py-2 text-sm font-medium transition hover:bg-[#f7f2ed]"
                      >
                        Call Passenger
                      </a>

                      {getMapsUrl(booking.stops) && (
                        <a
                          href={getMapsUrl(booking.stops)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg bg-[#171717] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#333]"
                        >
                          Open Google Maps ↗
                        </a>
                      )}

                    </div>
                  </article>
                );
              })}
            </div>
          )}

        </section>

        {/* ALL ASSIGNED TRIPS */}

        <section className="rounded-2xl border border-[#e8ddd4] bg-white p-5 shadow-sm sm:p-7">

          <div>
            <h2 className="text-xl font-semibold">
              All Assigned Trips
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Your complete assigned trip schedule.
            </p>
          </div>

          {assignments.length === 0 ? (
            <div className="mt-6 rounded-xl bg-[#f7f2ed] px-5 py-10 text-center">
              <p className="font-semibold">
                No assigned trips yet
              </p>

              <p className="mt-2 text-sm text-gray-500">
                Your assigned trips will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#eee5de] text-xs text-gray-400">
                    <th className="px-3 py-4 font-medium">REFERENCE</th>
                    <th className="px-3 py-4 font-medium">DATE</th>
                    <th className="px-3 py-4 font-medium">TIME</th>
                    <th className="px-3 py-4 font-medium">PASSENGER</th>
                    <th className="px-3 py-4 font-medium">STATUS</th>
                  </tr>
                </thead>

                <tbody>
                  {assignments.map((assignment) => {
                    const booking = assignment.booking;
                    const customer = booking.bookingGroup;

                    return (
                      <tr
                        key={assignment.id}
                        className="border-b border-[#f1ebe6] last:border-0"
                      >
                        <td className="px-3 py-4 font-semibold text-[#a36e32]">
                          {customer.referenceNumber}
                        </td>

                        <td className="px-3 py-4">
                          {formatDate(booking.pickupDateTime)}
                        </td>

                        <td className="px-3 py-4">
                          {formatTime(booking.pickupDateTime)}
                        </td>

                        <td className="px-3 py-4">
                          {customer.customerFirstName}{" "}
                          {customer.customerLastName}
                        </td>

                        <td className="px-3 py-4">
                          <span
                            className={`inline-block rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusStyle(
                              booking.status
                            )}`}
                          >
                            {getStatusLabel(booking.status)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

        </section>

        {/* FOOTER */}

        <footer className="border-t border-[#e8ddd4] py-6 text-center">
          <p className="text-xs text-gray-400">
            TORONTO RIO LIMO · DRIVER PORTAL
          </p>

          <p className="mt-2 text-xs text-gray-400">
            All times are displayed in Toronto local time.
          </p>
        </footer>

      </div>
    </main>
  );
}