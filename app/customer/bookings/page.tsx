import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Pending Payment",
  CONFIRMED: "Confirmed",
  DRIVER_ASSIGNED: "Driver Assigned",
  DRIVER_EN_ROUTE: "Driver En Route",
  DRIVER_ARRIVED: "Driver Arrived",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  NO_SHOW: "No Show",
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
  }).format(amount / 100);
}

function statusStyle(status: string) {
  if (status === "COMPLETED") return "bg-green-100 text-green-700";
  if (["CANCELLED", "EXPIRED", "NO_SHOW"].includes(status)) {
    return "bg-red-100 text-red-700";
  }
  if (status === "IN_PROGRESS") return "bg-blue-100 text-blue-700";
  return "bg-amber-100 text-amber-800";
}

export default async function CustomerBookingsPage() {
  const session = await auth();

  if (!session?.user) redirect("/login");
  if (session.user.role !== "CUSTOMER") redirect("/");

  const customer = await prisma.customer.findUnique({
    where: { userId: session.user.id },
    include: {
      bookingGroups: {
        include: {
          bookings: {
            include: {
              stops: { orderBy: { sequence: "asc" } },
            },
            orderBy: { pickupDateTime: "asc" },
          },
          payments: {
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!customer) redirect("/customer");

  const groups = customer.bookingGroups;

  return (
    <main className="min-h-screen bg-[#f7f2ed] px-5 py-8 text-[#171717] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/customer"
          className="text-sm font-semibold text-[#a36e32] hover:underline"
        >
          ← Dashboard
        </Link>

        <header className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-[0.25em] text-[#b9854b]">
              CUSTOMER PORTAL
            </p>
            <h1 className="mt-3 text-3xl font-semibold">
              My Bookings
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              View your reservations, journey details and payment records.
            </p>
          </div>

          <Link
            href="/booking"
            className="rounded-xl bg-[#111] px-5 py-3 text-sm font-semibold text-white hover:bg-[#333]"
          >
            Book a Ride +
          </Link>
        </header>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5">
            <p className="text-sm text-gray-500">Total Bookings</p>
            <p className="mt-2 text-3xl font-semibold">
              {groups.reduce((sum, group) => sum + group.bookings.length, 0)}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5">
            <p className="text-sm text-gray-500">Payment Records</p>
            <p className="mt-2 text-3xl font-semibold">
              {groups.reduce((sum, group) => sum + group.payments.length, 0)}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-5">
            <p className="text-sm text-gray-500">Booking Groups</p>
            <p className="mt-2 text-3xl font-semibold">{groups.length}</p>
          </div>
        </div>

        <section className="mt-10">
          <h2 className="text-xl font-semibold">Reservation History</h2>

          <div className="mt-5 space-y-5">
            {groups.length === 0 ? (
              <div className="rounded-2xl border border-[#e8ddd4] bg-white p-10 text-center">
                <h3 className="font-semibold">No bookings yet</h3>
                <p className="mt-2 text-sm text-gray-500">
                  Your reservations will appear here after booking.
                </p>
                <Link
                  href="/booking"
                  className="mt-5 inline-block rounded-xl bg-[#111] px-5 py-3 text-sm font-semibold text-white"
                >
                  Book Your First Ride
                </Link>
              </div>
            ) : (
              groups.map((group) => (
                <article
                  key={group.id}
                  className="overflow-hidden rounded-2xl border border-[#e8ddd4] bg-white shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-5">
                    <div>
                      <p className="text-xs font-bold tracking-wider text-[#a36e32]">
                        BOOKING REFERENCE
                      </p>
                      <h3 className="mt-1 text-lg font-semibold">
                        {group.referenceNumber}
                      </h3>
                      <p className="mt-1 text-xs text-gray-400">
                        Created {formatDate(group.createdAt)}
                      </p>
                    </div>

                    <p className="text-lg font-semibold">
                      {money(group.totalCents, group.currency)}
                    </p>
                  </div>

                  <div className="divide-y divide-gray-100">
                    {group.bookings.map((booking) => {
                      const pickup = booking.stops.find(
                        (stop) => stop.type === "PICKUP"
                      );

                      const dropoff = [...booking.stops]
                        .reverse()
                        .find((stop) => stop.type === "DROPOFF");

                      return (
                        <div key={booking.id} className="p-5">
                          <div className="flex flex-wrap justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold">
                                {formatDate(booking.pickupDateTime)}
                              </p>
                              <p className="mt-1 text-xs text-gray-400">
                                {booking.passengerCount} passenger(s) ·{" "}
                                {booking.luggageCount} luggage item(s)
                              </p>
                            </div>

                            <span
                              className={`h-fit rounded-full px-3 py-2 text-xs font-semibold ${statusStyle(
                                booking.status
                              )}`}
                            >
                              {STATUS_LABELS[booking.status] ?? booking.status}
                            </span>
                          </div>

                          <div className="mt-5 grid gap-4 sm:grid-cols-2">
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

                          {(booking.flightNumber || booking.specialRequests) && (
                            <div className="mt-4 rounded-xl bg-[#f9f7f4] p-4 text-sm">
                              {booking.flightNumber && (
                                <p>Flight: {booking.flightNumber}</p>
                              )}
                              {booking.specialRequests && (
                                <p className="mt-1">
                                  Notes: {booking.specialRequests}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="border-t border-gray-100 bg-[#faf9f7] p-5">
                    <p className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-400">
                      Payment History
                    </p>

                    {group.payments.length === 0 ? (
                      <p className="text-sm text-gray-500">
                        No payment records.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {group.payments.map((payment) => (
                          <div
                            key={payment.id}
                            className="flex flex-wrap justify-between gap-3 text-sm"
                          >
                            <div>
                              <p className="font-medium">
                                {payment.method} · {payment.status}
                              </p>
                              <p className="mt-1 text-xs text-gray-400">
                                {formatDate(payment.createdAt)}
                              </p>
                            </div>
                            <p className="font-semibold">
                              {money(payment.amountCents, payment.currency)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </main>
  );
}