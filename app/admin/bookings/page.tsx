import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{
    search?: string;
    status?: string;
  }>;
};

const STATUS_OPTIONS = [
  "ALL",
  "PENDING_PAYMENT",
  "CONFIRMED",
  "DRIVER_ASSIGNED",
  "DRIVER_EN_ROUTE",
  "DRIVER_ARRIVED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
  "NO_SHOW",
];

function formatMoney(amountCents: number, currency: string) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
  }).format(amountCents / 100);
}

function formatDate(date: Date | null) {
  if (!date) return "—";

  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Toronto",
  }).format(date);
}

function formatStatus(status: string) {
  return status.replaceAll("_", " ");
}

function statusStyle(status: string) {
  switch (status) {
    case "COMPLETED":
      return "bg-green-100 text-green-700";

    case "CANCELLED":
    case "EXPIRED":
    case "NO_SHOW":
      return "bg-red-100 text-red-700";

    case "IN_PROGRESS":
    case "DRIVER_EN_ROUTE":
    case "DRIVER_ARRIVED":
      return "bg-blue-100 text-blue-700";

    case "DRIVER_ASSIGNED":
      return "bg-purple-100 text-purple-700";

    case "CONFIRMED":
      return "bg-emerald-100 text-emerald-700";

    case "PENDING_PAYMENT":
      return "bg-orange-100 text-orange-700";

    default:
      return "bg-gray-100 text-gray-700";
  }
}

function paymentStyle(status?: string) {
  switch (status) {
    case "SUCCEEDED":
      return "text-green-700";

    case "FAILED":
    case "CANCELLED":
      return "text-red-600";

    case "PENDING":
      return "text-orange-600";

    default:
      return "text-gray-500";
  }
}

export default async function AdminBookingsPage({
  searchParams,
}: PageProps) {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const params = await searchParams;

  const search = params.search?.trim() ?? "";
  const selectedStatus = STATUS_OPTIONS.includes(
    params.status ?? "ALL"
  )
    ? params.status ?? "ALL"
    : "ALL";

  const bookings = await prisma.booking.findMany({
    where: search
      ? {
          bookingGroup: {
            is: {
              OR: [
                {
                  referenceNumber: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
                {
                  customerFirstName: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
                {
                  customerLastName: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
                {
                  customerEmail: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
                {
                  customerPhone: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
              ],
            },
          },
        }
      : undefined,

    take: 100,
    orderBy: {
      createdAt: "desc",
    },

    include: {
      bookingGroup: {
        select: {
          referenceNumber: true,
          customerFirstName: true,
          customerLastName: true,
          customerEmail: true,
          customerPhone: true,
          subtotalCents: true,
          discountCents: true,
          taxCents: true,
          totalCents: true,
          currency: true,

          customer: {
            select: {
              id: true,
            },
          },

          payments: {
            orderBy: {
              createdAt: "desc",
            },
            take: 1,
            select: {
              status: true,
              method: true,
              amountCents: true,
              currency: true,
              paidAt: true,
              createdAt: true,
            },
          },
        },
      },

      stops: {
        orderBy: {
          sequence: "asc",
        },
        select: {
          id: true,
          type: true,
          address: true,
          placeName: true,
          sequence: true,
        },
      },

      assignments: {
        where: {
          unassignedAt: null,
        },
        take: 1,
        orderBy: {
          assignedAt: "desc",
        },
        include: {
          driver: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
          vehicle: {
            select: {
              brand: true,
              model: true,
              year: true,
              licensePlate: true,
            },
          },
        },
      },
    },
  });

  const filteredBookings =
    selectedStatus === "ALL"
      ? bookings
      : bookings.filter(
          (booking) => booking.status === selectedStatus
        );

  const counts = {
    all: bookings.length,
    awaitingPayment: bookings.filter(
      (booking) => booking.status === "PENDING_PAYMENT"
    ).length,
    confirmed: bookings.filter(
      (booking) => booking.status === "CONFIRMED"
    ).length,
    assigned: bookings.filter(
      (booking) => booking.status === "DRIVER_ASSIGNED"
    ).length,
    inProgress: bookings.filter(
      (booking) =>
        booking.status === "DRIVER_EN_ROUTE" ||
        booking.status === "DRIVER_ARRIVED" ||
        booking.status === "IN_PROGRESS"
    ).length,
    completed: bookings.filter(
      (booking) => booking.status === "COMPLETED"
    ).length,
    cancelled: bookings.filter(
      (booking) =>
        booking.status === "CANCELLED" ||
        booking.status === "EXPIRED"
    ).length,
  };

  return (
    <div className="min-h-screen bg-[#f7f2ed] text-[#171717]">
      <section className="min-w-0 px-5 py-8 sm:px-8 lg:px-10">
        {/* HEADER */}
        <header className="flex flex-col justify-between gap-5 border-b border-[#ded5cc] pb-7 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c58b48]">
              Reservation Management
            </p>

            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              Bookings
            </h1>

            <p className="mt-2 text-sm text-[#77716b]">
              Search, review and monitor customer reservations.
            </p>
          </div>

          <div className="rounded-full bg-[#171717] px-5 py-3 text-xs font-semibold text-[#e3ae70]">
            {filteredBookings.length} BOOKINGS
          </div>
        </header>

        {/* SUMMARY CARDS */}
        <section className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            {
              label: "All Reservations",
              value: counts.all,
            },
            {
              label: "Awaiting Payment",
              value: counts.awaitingPayment,
            },
            {
              label: "Awaiting Assignment",
              value: counts.confirmed,
            },
            {
              label: "Completed",
              value: counts.completed,
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm"
            >
              <p className="text-xs text-[#81766b]">
                {item.label}
              </p>

              <p className="mt-3 text-3xl font-semibold">
                {item.value}
              </p>
            </div>
          ))}
        </section>

        {/* SEARCH AND FILTER */}
        <section className="mt-7 rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h2 className="font-semibold">
              Find Reservations
            </h2>

            <p className="mt-1 text-xs text-[#8a8178]">
              Search using a reference number or customer details.
            </p>
          </div>

          <form
            action="/admin/bookings"
            method="GET"
            className="grid gap-3 lg:grid-cols-[1fr_230px_auto_auto]"
          >
            <input
              type="search"
              name="search"
              defaultValue={search}
              placeholder="Reference, name, email or phone..."
              className="min-w-0 rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none transition placeholder:text-[#aaa198] focus:border-[#c58b48]"
            />

            <select
              name="status"
              defaultValue={selectedStatus}
              className="rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
            >
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status === "ALL"
                    ? "All Statuses"
                    : formatStatus(status)}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="rounded-xl bg-[#171717] px-6 py-3 text-sm font-semibold text-[#e3ae70] transition hover:bg-[#30251b]"
            >
              Search
            </button>

            <a
              href="/admin/bookings"
              className="rounded-xl border border-[#e5dbd1] px-6 py-3 text-center text-sm font-semibold text-[#77716b] transition hover:bg-[#f7f2ed]"
            >
              Clear
            </a>
          </form>
        </section>

        {/* STATUS OVERVIEW */}
        <section className="mt-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Reservation Overview
              </h2>

              <p className="mt-1 text-xs text-[#81766b]">
                Monitor reservations by their current status.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {[
              { label: "Confirmed", value: counts.confirmed },
              { label: "Assigned", value: counts.assigned },
              { label: "In Progress", value: counts.inProgress },
              { label: "Completed", value: counts.completed },
              { label: "Cancelled", value: counts.cancelled },
            ].map((item) => (
              <div
                key={item.label}
                className="min-w-[120px] rounded-xl border border-[#e5dbd1] bg-white px-4 py-3"
              >
                <p className="text-xs text-[#81766b]">
                  {item.label}
                </p>

                <p className="mt-1 text-xl font-semibold">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* BOOKINGS TABLE */}
        <section className="mt-7 overflow-hidden rounded-2xl border border-[#e5dbd1] bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-[#eee5dc] px-5 py-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold">
                Recent Reservations
              </h2>

              <p className="mt-1 text-xs text-[#8a8178]">
                Showing up to 100 matching reservations.
              </p>
            </div>

            <span className="rounded-full bg-[#f7f2ed] px-4 py-2 text-[10px] font-bold text-[#81766b]">
              {filteredBookings.length} RESULTS
            </span>
          </div>

          {filteredBookings.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f7f2ed] text-2xl text-[#c58b48]">
                ▣
              </div>

              <p className="mt-4 text-lg font-semibold">
                No reservations found
              </p>

              <p className="mx-auto mt-2 max-w-md text-sm text-[#77716b]">
                Try changing your search term or selecting another
                reservation status.
              </p>

              <a
                href="/admin/bookings"
                className="mt-6 inline-flex rounded-full bg-[#e3ae70] px-6 py-3 text-sm font-semibold text-[#171717] transition hover:bg-[#d69a58]"
              >
                Clear Filters
              </a>
            </div>
          ) : (
            <div className="divide-y divide-[#eee5dc]">
              {filteredBookings.map((booking) => {
                const group = booking.bookingGroup;
                const payment = group.payments[0];
                const assignment = booking.assignments[0];

                const pickup = booking.stops.find(
                  (stop) => stop.type === "PICKUP"
                );

                const dropoff = booking.stops.find(
                  (stop) => stop.type === "DROPOFF"
                );

                return (
                  <article
                    key={booking.id}
                    className="p-5 transition hover:bg-[#fdfbf9] sm:p-6"
                  >
                    {/* TOP ROW */}
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#b77b3e]">
                            {group.referenceNumber}
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-[10px] font-bold ${statusStyle(
                              booking.status
                            )}`}
                          >
                            {formatStatus(booking.status)}
                          </span>
                        </div>

                        <p className="mt-3 text-base font-semibold">
                          {group.customerFirstName}{" "}
                          {group.customerLastName}
                        </p>

                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#81766b]">
                          <span>{group.customerEmail}</span>
                          <span>{group.customerPhone}</span>
                        </div>

                        <p className="mt-2 text-[10px] text-[#a49a90]">
                          {group.customer
                            ? "Registered customer"
                            : "Guest customer"}
                          {" · "}
                          Booking ID: {booking.id.slice(0, 8)}
                        </p>
                      </div>

                      <div className="min-w-[190px] rounded-xl border border-[#eee5dc] bg-[#fbf8f5] p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#968a7e]">
                          Booking Total
                        </p>

                        <p className="mt-1 text-xl font-bold">
                          {formatMoney(
                            group.totalCents,
                            group.currency
                          )}
                        </p>

                        <div className="mt-3 border-t border-[#e8ded4] pt-3">
                          <p className="text-[10px] font-bold uppercase text-[#968a7e]">
                            Payment
                          </p>

                          <p
                            className={`mt-1 text-xs font-bold ${paymentStyle(
                              payment?.status
                            )}`}
                          >
                            {payment
                              ? formatStatus(payment.status)
                              : "NO PAYMENT RECORD"}
                          </p>

                          {payment?.paidAt && (
                            <p className="mt-1 text-[10px] text-[#81766b]">
                              Paid: {formatDate(payment.paidAt)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* ROUTE */}
                    <div className="mt-5 grid gap-3 lg:grid-cols-2">
                      <div className="rounded-xl bg-[#f7f2ed] p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#968a7e]">
                          Pickup
                        </p>

                        <p className="mt-2 text-sm font-medium leading-relaxed">
                          {pickup?.address ?? "Address unavailable"}
                        </p>

                        {pickup?.placeName && (
                          <p className="mt-1 text-xs text-[#81766b]">
                            {pickup.placeName}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl bg-[#f7f2ed] p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#968a7e]">
                          Drop-off
                        </p>

                        <p className="mt-2 text-sm font-medium leading-relaxed">
                          {dropoff?.address ?? "Address unavailable"}
                        </p>

                        {dropoff?.placeName && (
                          <p className="mt-1 text-xs text-[#81766b]">
                            {dropoff.placeName}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* TRIP DETAILS */}
                    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 border-b border-[#eee5dc] pb-4 text-xs text-[#625c56]">
                      <div>
                        <span className="text-[#a49a90]">
                          Pickup Date
                        </span>

                        <p className="mt-1 font-semibold">
                          {formatDate(booking.pickupDateTime)}
                        </p>
                      </div>

                      <div>
                        <span className="text-[#a49a90]">
                          Passengers
                        </span>

                        <p className="mt-1 font-semibold">
                          {booking.passengerCount}
                        </p>
                      </div>

                      <div>
                        <span className="text-[#a49a90]">
                          Luggage
                        </span>

                        <p className="mt-1 font-semibold">
                          {booking.luggageCount}
                        </p>
                      </div>

                      <div>
                        <span className="text-[#a49a90]">
                          Estimated Drop-off
                        </span>

                        <p className="mt-1 font-semibold">
                          {formatDate(booking.estimatedDropoffAt)}
                        </p>
                      </div>

                      {booking.distanceMeters !== null && (
                        <div>
                          <span className="text-[#a49a90]">
                            Distance
                          </span>

                          <p className="mt-1 font-semibold">
                            {(booking.distanceMeters / 1000).toFixed(1)} km
                          </p>
                        </div>
                      )}
                    </div>

                    {/* DRIVER AND VEHICLE */}
                    <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#968a7e]">
                          Driver & Vehicle
                        </p>

                        {assignment ? (
                          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs">
                            <span className="font-semibold">
                              {assignment.driver.firstName}{" "}
                              {assignment.driver.lastName}
                            </span>

                            <span className="text-[#81766b]">
                              {assignment.driver.phone}
                            </span>

                            <span className="font-medium text-[#b77b3e]">
                              {assignment.vehicle.year}{" "}
                              {assignment.vehicle.brand}{" "}
                              {assignment.vehicle.model}
                            </span>

                            <span className="text-[#81766b]">
                              {assignment.vehicle.licensePlate}
                            </span>
                          </div>
                        ) : (
                          <p className="mt-2 text-xs font-semibold text-orange-600">
                            Awaiting driver and vehicle assignment
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        <p className="text-[10px] text-[#a49a90]">
                          Created
                        </p>

                        <p className="mt-1 text-xs font-medium text-[#81766b]">
                          {formatDate(booking.createdAt)}
                        </p>
                      </div>
                    </div>

                    {/* ADDITIONAL DETAILS */}
                    {(booking.specialRequests ||
                      booking.flightNumber ||
                      booking.airline ||
                      booking.airportTerminal) && (
                      <div className="mt-4 rounded-xl border border-[#eee5dc] bg-white p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#968a7e]">
                          Additional Information
                        </p>

                        {booking.specialRequests && (
                          <p className="mt-2 text-sm text-[#625c56]">
                            {booking.specialRequests}
                          </p>
                        )}

                        {(booking.flightNumber ||
                          booking.airline ||
                          booking.airportTerminal) && (
                          <p className="mt-2 text-xs text-[#81766b]">
                            Flight: {booking.flightNumber ?? "—"}
                            {" · "}
                            Airline: {booking.airline ?? "—"}
                            {" · "}
                            Terminal: {booking.airportTerminal ?? "—"}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="mt-6 text-center text-[10px] text-[#a49a90]">
          TORONTO RIO · RESERVATION MANAGEMENT
        </footer>
      </section>
    </div>
  );
}