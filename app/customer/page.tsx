import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "../../auth";
import { prisma } from "../../lib/prisma";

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

function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
  }).format(amount / 100);
}

function statusStyle(status: string) {
  if (status === "COMPLETED") {
    return "bg-green-100 text-green-700";
  }

  if (["CANCELLED", "EXPIRED", "NO_SHOW"].includes(status)) {
    return "bg-red-100 text-red-700";
  }

  if (status === "IN_PROGRESS") {
    return "bg-blue-100 text-blue-700";
  }

  return "bg-amber-100 text-amber-800";
}

export default async function CustomerDashboardPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  if (session.user.role !== "CUSTOMER") {
    redirect("/");
  }

  const customer = await prisma.customer.findUnique({
    where: {
      userId: session.user.id,
    },
    include: {
      bookingGroups: {
        include: {
          bookings: {
            include: {
              stops: {
                orderBy: {
                  sequence: "asc",
                },
              },
              assignments: {
                where: {
                  unassignedAt: null,
                },
                include: {
                  driver: true,
                  vehicle: true,
                },
                orderBy: {
                  assignedAt: "desc",
                },
                take: 1,
              },
            },
            orderBy: {
              pickupDateTime: "asc",
            },
          },
          payments: {
            orderBy: {
              createdAt: "desc",
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  if (!customer) {
    return (
      <main className="min-h-screen bg-[#f7f2ed] px-5 py-12">
        <div className="mx-auto max-w-3xl rounded-2xl border border-[#e8ddd4] bg-white p-8">
          <h1 className="text-2xl font-semibold">
            Complete Your Customer Profile
          </h1>

          <p className="mt-3 text-sm text-gray-500">
            Your login is active, but a customer profile has not
            been connected to your account yet. Please contact
            our team to complete your account setup.
          </p>

          <Link
            href="/"
            className="mt-6 inline-block rounded-xl bg-[#111111] px-5 py-3 text-sm font-semibold text-white"
          >
            Return Home
          </Link>
        </div>
      </main>
    );
  }

  const allBookings = customer.bookingGroups.flatMap((group) =>
    group.bookings.map((booking) => ({
      ...booking,
      referenceNumber: group.referenceNumber,
      totalCents: group.totalCents,
      currency: group.currency,
    }))
  );

  const now = new Date();

  const upcomingBookings = allBookings
    .filter(
      (booking) =>
        booking.pickupDateTime >= now &&
        !["CANCELLED", "EXPIRED", "COMPLETED", "NO_SHOW"].includes(
          booking.status
        )
    )
    .sort(
      (a, b) =>
        a.pickupDateTime.getTime() - b.pickupDateTime.getTime()
    );

  const recentBookings = [...allBookings]
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime()
    )
    .slice(0, 5);

  const totalSpent = customer.bookingGroups.reduce(
    (total, group) => {
      const successfulPayments = group.payments
        .filter((payment) => payment.status === "SUCCEEDED")
        .reduce(
          (sum, payment) => sum + payment.amountCents,
          0
        );

      return total + successfulPayments;
    },
    0
  );

  const firstName = customer.firstName;

  return (
    <main className="min-h-screen bg-[#f7f2ed] px-5 py-8 text-[#171717] sm:px-8">
      <div className="mx-auto max-w-7xl">

        <header className="flex flex-wrap items-center justify-between gap-5 border-b border-[#ded5cc] pb-7">
          <div>
            <p className="text-xs font-bold tracking-[0.25em] text-[#b9854b]">
              TORONTO RIO LIMO
            </p>

            <h1 className="mt-3 text-3xl font-semibold">
              Welcome back, {firstName}
            </h1>

            <p className="mt-2 text-sm text-gray-500">
              Manage your reservations and travel details.
            </p>
          </div>

          <Link
            href="/#booking"
            className="rounded-xl bg-[#111111] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#333333]"
          >
            Book a Ride +
          </Link>
        </header>

        <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-6">
            <p className="text-sm text-gray-500">
              Total Reservations
            </p>

            <p className="mt-3 text-3xl font-semibold">
              {allBookings.length}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-6">
            <p className="text-sm text-gray-500">
              Upcoming Rides
            </p>

            <p className="mt-3 text-3xl font-semibold">
              {upcomingBookings.length}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-6">
            <p className="text-sm text-gray-500">
              Completed Rides
            </p>

            <p className="mt-3 text-3xl font-semibold">
              {
                allBookings.filter(
                  (booking) => booking.status === "COMPLETED"
                ).length
              }
            </p>
          </div>

          <div className="rounded-2xl border border-[#e8ddd4] bg-white p-6">
            <p className="text-sm text-gray-500">
              Successful Payments
            </p>

            <p className="mt-3 text-2xl font-semibold">
              {formatMoney(
                totalSpent,
                customer.bookingGroups[0]?.currency ?? "CAD"
              )}
            </p>
          </div>

        </section>

        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-wider text-[#b9854b]">
                YOUR JOURNEYS
              </p>

              <h2 className="mt-2 text-2xl font-semibold">
                Upcoming Reservations
              </h2>
            </div>

            <Link
              href="/customer/bookings"
              className="text-sm font-semibold text-[#a36e32] hover:underline"
            >
              View All →
            </Link>
          </div>

          <div className="mt-5 space-y-4">
            {upcomingBookings.length === 0 ? (
              <div className="rounded-2xl border border-[#e8ddd4] bg-white p-8 text-center">
                <h3 className="font-semibold">
                  No upcoming reservations
                </h3>

                <p className="mt-2 text-sm text-gray-500">
                  Your next journey starts here.
                </p>

                <Link
                  href="/#booking"
                  className="mt-5 inline-block rounded-xl bg-[#111111] px-5 py-3 text-sm font-semibold text-white"
                >
                  Book Your Ride
                </Link>
              </div>
            ) : (
              upcomingBookings.slice(0, 3).map((booking) => {
                const pickup = booking.stops.find(
                  (stop) => stop.type === "PICKUP"
                );

                const dropoff = [...booking.stops]
                  .reverse()
                  .find((stop) => stop.type === "DROPOFF");

                const assignment = booking.assignments[0];

                return (
                  <article
                    key={booking.id}
                    className="rounded-2xl border border-[#e8ddd4] bg-white p-6 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold tracking-wider text-[#a36e32]">
                          {booking.referenceNumber}
                        </p>

                        <h3 className="mt-2 text-lg font-semibold">
                          {formatDate(booking.pickupDateTime)}
                        </h3>
                      </div>

                      <span
                        className={`rounded-full px-3 py-2 text-xs font-semibold ${statusStyle(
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

                    <div className="mt-5 rounded-xl border border-[#eee7e0] bg-[#faf8f5] p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#a36e32]">
                        Driver & Vehicle
                      </p>

                      {assignment ? (
                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                          <div>
                            <p className="text-xs text-gray-500">
                              Your Driver
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {assignment.driver.firstName}{" "}
                              {assignment.driver.lastName}
                            </p>

                            <a
                              href={`tel:${assignment.driver.phone}`}
                              className="mt-1 inline-block text-sm font-medium text-[#a36e32] hover:underline"
                            >
                              {assignment.driver.phone}
                            </a>
                          </div>

                          <div>
                            <p className="text-xs text-gray-500">
                              Assigned Vehicle
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {assignment.vehicle.brand}{" "}
                              {assignment.vehicle.model}
                            </p>

                            <p className="mt-1 text-sm text-gray-600">
                              Plate: {assignment.vehicle.licensePlate}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2 text-sm text-amber-700">
                          Your driver and vehicle are awaiting assignment.
                        </p>
                      )}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm font-semibold">
                        {formatMoney(
                          booking.totalCents,
                          booking.currency
                        )}
                      </p>

                      <Link
                        href="/customer/bookings"
                        className="text-sm font-semibold text-[#a36e32] hover:underline"
                      >
                        Reservation Details →
                      </Link>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        <section className="mt-10">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-semibold">
              Recent Reservations
            </h2>

            <Link
              href="/customer/bookings"
              className="text-sm font-semibold text-[#a36e32] hover:underline"
            >
              View All →
            </Link>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-[#e8ddd4] bg-white">
            {recentBookings.length === 0 ? (
              <p className="p-8 text-center text-sm text-gray-500">
                You have no reservations yet.
              </p>
            ) : (
              <div className="divide-y divide-gray-100">
                {recentBookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-5"
                  >
                    <div>
                      <p className="text-sm font-semibold">
                        {booking.referenceNumber}
                      </p>

                      <p className="mt-1 text-sm text-gray-500">
                        {formatDate(booking.pickupDateTime)}
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <span
                        className={`rounded-full px-3 py-2 text-xs font-semibold ${statusStyle(
                          booking.status
                        )}`}
                      >
                        {STATUS_LABELS[booking.status] ?? booking.status}
                      </span>

                      <span className="text-sm font-semibold">
                        {formatMoney(
                          booking.totalCents,
                          booking.currency
                        )}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <footer className="mt-12 flex flex-wrap justify-between gap-4 border-t border-[#ded5cc] pt-6 text-sm text-gray-500">
          <p>
            {customer.firstName} {customer.lastName}
          </p>

          <div className="flex gap-5">
            <Link
              href="/customer/bookings"
              className="hover:text-[#a36e32]"
            >
              My Bookings
            </Link>

            <Link
              href="/customer/profile"
              className="hover:text-[#a36e32]"
            >
              My Profile
            </Link>
          </div>
        </footer>

      </div>
    </main>
  );
}