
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

function stopLabel(type: string) {
  if (type === "PICKUP") return "Pickup";
  if (type === "DROPOFF") return "Drop-off";
  return "Additional Stop";
}

export default async function DriverPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  if (session.user.role !== "DRIVER") {
    redirect("/admin");
  }

  const driver = await prisma.driver.findUnique({
    where: { userId: session.user.id },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      status: true,
    },
  });

  if (!driver || driver.status === "INACTIVE") {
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

  return (
    <main className="min-h-screen bg-[#f7f2ed] text-[#111111]">
      <header className="flex items-center justify-between bg-[#111111] px-6 py-5 text-white">
        <div>
          <p className="text-sm font-bold tracking-[0.2em] text-[#e3ae70]">
            TORONTO RIO
          </p>
          <p className="mt-1 text-[10px] tracking-[0.2em] text-gray-400">
            DRIVER PORTAL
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
            className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
          >
            Sign Out
          </button>
        </form>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-5 py-10">
        <section className="rounded-2xl border border-[#e8ddd4] bg-white p-6 shadow-sm">
          <p className="text-xs font-bold tracking-[0.25em] text-[#c59655]">
            DRIVER DASHBOARD
          </p>

          <h1 className="mt-3 text-2xl font-semibold">
            Welcome, {driver.firstName} {driver.lastName}
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            This is your personal driver workspace.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-[#f7f2ed] p-4">
              <p className="text-xs text-gray-500">Phone Number</p>
              <p className="mt-2 font-semibold">{driver.phone}</p>
            </div>

            <div className="rounded-xl bg-[#f7f2ed] p-4">
              <p className="text-xs text-gray-500">Account Status</p>
              <p className="mt-2 font-semibold">{driver.status}</p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#e8ddd4] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">My Trips</h2>
              <p className="mt-1 text-sm text-gray-500">
                Your assigned trips and journey details.
              </p>
            </div>

            <span className="rounded-full bg-[#f7f2ed] px-4 py-2 text-sm font-semibold">
              {assignments.length} Trips
            </span>
          </div>

          {assignments.length === 0 ? (
            <div className="mt-6 rounded-xl bg-[#f7f2ed] px-5 py-10 text-center">
              <p className="font-semibold">No assigned trips yet</p>
              <p className="mt-2 text-sm text-gray-500">
                Your assigned trips will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {assignments.map((assignment) => {
                const booking = assignment.booking;
                const customer = booking.bookingGroup;

                return (
                  <article
                    key={assignment.id}
                    className="rounded-xl border border-[#e8ddd4] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold tracking-wider text-[#c59655]">
                          BOOKING {customer.referenceNumber}
                        </p>

                        <h3 className="mt-2 text-lg font-semibold">
                          {formatDate(booking.pickupDateTime)}
                        </h3>

                        <p className="mt-1 text-sm text-gray-500">
                          Pickup time: {formatTime(booking.pickupDateTime)}
                        </p>
                      </div>

                      <span className="rounded-full bg-[#f7f2ed] px-3 py-2 text-xs font-semibold">
                        {statusLabels[booking.status] ?? booking.status}
                      </span>
                    </div>

                    <div className="mt-5 border-t border-[#eee5de] pt-5">
                      <h4 className="text-sm font-semibold">Passenger</h4>

                      <p className="mt-2 text-sm">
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

                    <div className="mt-5 border-t border-[#eee5de] pt-5">
                      <h4 className="text-sm font-semibold">Trip Route</h4>

                      <div className="mt-3 space-y-4">
                        {booking.stops.map((stop) => (
                          <div key={stop.id} className="flex gap-3">
                            <div className="mt-1 h-3 w-3 shrink-0 rounded-full bg-[#c59655]" />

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

                    <div className="mt-5 border-t border-[#eee5de] pt-5">
                      <h4 className="text-sm font-semibold">Assigned Vehicle</h4>
                      <p className="mt-2 text-sm text-gray-600">
                        {assignment.vehicle.brand}{" "}
                        {assignment.vehicle.model}
                      </p>
                      <p className="mt-1 text-sm text-gray-500">
                        Plate: {assignment.vehicle.licensePlate}
                      </p>
                    </div>

                    {booking.specialRequests && (
                      <div className="mt-5 rounded-lg bg-[#f7f2ed] p-4">
                        <h4 className="text-sm font-semibold">
                          Special Requests
                        </h4>
                        <p className="mt-2 text-sm text-gray-600">
                          {booking.specialRequests}
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
