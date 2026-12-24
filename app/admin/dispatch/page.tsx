import DispatchAssignmentForm from "./dispatch-assignment-form";
import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Pending Payment",
  CONFIRMED: "Awaiting Assignment",
  DRIVER_ASSIGNED: "Driver Assigned",
  DRIVER_EN_ROUTE: "Driver En Route",
  DRIVER_ARRIVED: "Driver Arrived",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  NO_SHOW: "No Show",
};

const STATUS_STYLES: Record<string, string> = {
  PENDING_PAYMENT: "bg-amber-100 text-amber-800",
  CONFIRMED: "bg-blue-100 text-blue-800",
  DRIVER_ASSIGNED: "bg-purple-100 text-purple-800",
  DRIVER_EN_ROUTE: "bg-indigo-100 text-indigo-800",
  DRIVER_ARRIVED: "bg-cyan-100 text-cyan-800",
  IN_PROGRESS: "bg-emerald-100 text-emerald-800",
  COMPLETED: "bg-green-100 text-green-800",
  CANCELLED: "bg-red-100 text-red-800",
  EXPIRED: "bg-gray-100 text-gray-700",
  NO_SHOW: "bg-orange-100 text-orange-800",
};

function formatMoney(amountCents: number, currency = "CAD") {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
  }).format(amountCents / 100);
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getStatusLabel(status: string) {
  return STATUS_LABELS[status] ?? status.replaceAll("_", " ");
}

function getStatusStyle(status: string) {
  return (
    STATUS_STYLES[status] ??
    "bg-gray-100 text-gray-700"
  );
}

export default async function AdminDispatchPage() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const [bookings, drivers, vehicles, activeDrivers, activeVehicles] =
    await Promise.all([
      prisma.booking.findMany({
        where: {
          status: {
            in: [
              "CONFIRMED",
              "DRIVER_ASSIGNED",
              "DRIVER_EN_ROUTE",
              "DRIVER_ARRIVED",
              "IN_PROGRESS",
              "COMPLETED",
              "CANCELLED",
              "NO_SHOW",
            ],
          },
        },
        include: {
          bookingGroup: {
            include: {
              payments: {
                orderBy: {
                  createdAt: "desc",
                },
                take: 1,
              },
            },
          },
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
        take: 100,
      }),

      prisma.driver.findMany({
        where: {
          status: "ACTIVE",
          user: {
            isActive: true,
          },
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
        },
        orderBy: {
          firstName: "asc",
        },
      }),

      prisma.vehicle.findMany({
        where: {
          status: "ACTIVE",
        },
        select: {
          id: true,
          brand: true,
          model: true,
          licensePlate: true,
        },
        orderBy: {
          brand: "asc",
        },
      }),

      prisma.driver.count({
        where: {
          status: "ACTIVE",
          user: {
            isActive: true,
          },
        },
      }),

      prisma.vehicle.count({
        where: {
          status: "ACTIVE",
        },
      }),
    ]);

  const unassignedCount = bookings.filter(
    (booking) => booking.status === "CONFIRMED"
  ).length;

  const assignedCount = bookings.filter(
    (booking) =>
      booking.status === "DRIVER_ASSIGNED" ||
      booking.status === "DRIVER_EN_ROUTE" ||
      booking.status === "DRIVER_ARRIVED"
  ).length;

  const inProgressCount = bookings.filter(
    (booking) => booking.status === "IN_PROGRESS"
  ).length;

  const completedCount = bookings.filter(
    (booking) => booking.status === "COMPLETED"
  ).length;

  const tabs = [
    {
      label: "All Active Trips",
      count: bookings.filter(
        (booking) =>
          !["COMPLETED", "CANCELLED", "NO_SHOW"].includes(
            booking.status
          )
      ).length,
    },
    {
      label: "Unassigned",
      count: unassignedCount,
    },
    {
      label: "Assigned",
      count: assignedCount,
    },
    {
      label: "In Progress",
      count: inProgressCount,
    },
    {
      label: "Completed",
      count: completedCount,
    },
    {
      label: "Cancelled",
      count: bookings.filter(
        (booking) =>
          booking.status === "CANCELLED" ||
          booking.status === "NO_SHOW"
      ).length,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f7f2ed] text-[#171717]">
      <section className="min-w-0 px-6 py-8 sm:px-10">
        <header className="flex flex-col justify-between gap-5 border-b border-[#ded5cc] pb-7 lg:flex-row lg:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c58b48]">
              Operations Management
            </p>

            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              Dispatch Center
            </h1>

            <p className="mt-2 text-sm text-[#77716b]">
              Monitor reservations and coordinate drivers and vehicles.
            </p>
          </div>

          <div className="rounded-full bg-[#171717] px-5 py-3 text-xs font-semibold tracking-wider text-[#e3ae70]">
            TORONTO RIO OPERATIONS
          </div>
        </header>

        {/* Overview Cards */}
        <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Awaiting Assignment",
              value: unassignedCount,
              description: "Confirmed bookings",
            },
            {
              label: "Assigned Trips",
              value: assignedCount,
              description: "Driver and vehicle assigned",
            },
            {
              label: "In Progress",
              value: inProgressCount,
              description: "Currently active journeys",
            },
            {
              label: "Completed",
              value: completedCount,
              description: "Completed journeys",
            },
          ].map((item) => (
            <article
              key={item.label}
              className="rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-[#77716b]">
                {item.label}
              </p>

              <p className="mt-3 text-3xl font-semibold">
                {item.value}
              </p>

              <p className="mt-2 text-xs text-[#99918a]">
                {item.description}
              </p>
            </article>
          ))}
        </section>

        {/* Fleet Availability */}
        <section className="mt-5 grid gap-4 sm:grid-cols-2">
          <article className="flex items-center justify-between rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm">
            <div>
              <p className="text-sm text-[#77716b]">
                Active Drivers
              </p>

              <p className="mt-2 text-2xl font-semibold">
                {activeDrivers}
              </p>
            </div>

            <div className="rounded-xl bg-green-50 px-4 py-3 text-xs font-semibold text-green-700">
              ACTIVE
            </div>
          </article>

          <article className="flex items-center justify-between rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm">
            <div>
              <p className="text-sm text-[#77716b]">
                Active Vehicles
              </p>

              <p className="mt-2 text-2xl font-semibold">
                {activeVehicles}
              </p>
            </div>

            <div className="rounded-xl bg-green-50 px-4 py-3 text-xs font-semibold text-green-700">
              ACTIVE
            </div>
          </article>
        </section>

        {/* Booking Status Tabs */}
        <section className="mt-9">
          <div className="flex flex-col gap-2">
            <h2 className="text-xl font-semibold">
              Reservation Overview
            </h2>

            <p className="text-sm text-[#77716b]">
              Reservations are grouped by their current operational status.
            </p>
          </div>

          <div className="mt-5 flex gap-2 overflow-x-auto pb-2">
            {tabs.map((tab, index) => (
              <div
                key={tab.label}
                className={`shrink-0 rounded-xl border px-4 py-3 ${
                  index === 0
                    ? "border-[#171717] bg-[#171717] text-white"
                    : "border-[#e5dbd1] bg-white text-[#55504b]"
                }`}
              >
                <p className="text-xs font-semibold">
                  {tab.label}
                </p>

                <p
                  className={`mt-1 text-lg font-bold ${
                    index === 0
                      ? "text-[#e3ae70]"
                      : "text-[#171717]"
                  }`}
                >
                  {tab.count}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Reservations */}
        <section className="mt-5 overflow-hidden rounded-2xl border border-[#e5dbd1] bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-[#eee7e0] px-5 py-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold">
                Recent Reservations
              </h2>

              <p className="mt-1 text-xs text-[#99918a]">
                Showing up to 100 operational reservations
              </p>
            </div>

            <span className="rounded-full bg-[#f7f2ed] px-4 py-2 text-xs font-semibold text-[#77716b]">
              {bookings.length} BOOKINGS
            </span>
          </div>

          {bookings.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f7f2ed] text-2xl">
                🚘
              </div>

              <h3 className="mt-4 font-semibold">
                No reservations to dispatch
              </h3>

              <p className="mt-2 text-sm text-[#99918a]">
                Confirmed reservations will appear here once payment is completed.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#eee7e0]">
              {bookings.map((booking) => {
                const group = booking.bookingGroup;
                const assignment = booking.assignments[0];

                const pickup = booking.stops.find(
                  (stop) => stop.type === "PICKUP"
                );

                const dropoff = [...booking.stops]
                  .reverse()
                  .find((stop) => stop.type === "DROPOFF");

                const payment = group.payments[0];

                const canAssign = [
                  "CONFIRMED",
                  "DRIVER_ASSIGNED",
                ].includes(booking.status);

                return (
                  <article
                    key={booking.id}
                    className="p-5 transition hover:bg-[#fcfaf8]"
                  >
                    <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold tracking-wide">
                            {group.referenceNumber}
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${getStatusStyle(
                              booking.status
                            )}`}
                          >
                            {getStatusLabel(booking.status)}
                          </span>
                        </div>

                        <h3 className="mt-3 text-base font-semibold">
                          {group.customerFirstName}{" "}
                          {group.customerLastName}
                        </h3>

                        <p className="mt-1 text-xs text-[#77716b]">
                          {group.customerEmail} · {group.customerPhone}
                        </p>

                        <div className="mt-4 grid gap-3 md:grid-cols-2">
                          <div className="rounded-xl bg-[#f8f5f1] p-3">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#a18b76]">
                              Pickup
                            </p>

                            <p className="mt-2 text-sm font-medium">
                              {pickup?.address ?? "Pickup address unavailable"}
                            </p>
                          </div>

                          <div className="rounded-xl bg-[#f8f5f1] p-3">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#a18b76]">
                              Drop-off
                            </p>

                            <p className="mt-2 text-sm font-medium">
                              {dropoff?.address ?? "Drop-off address unavailable"}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#77716b]">
                          <span>
                            📅 {formatDate(booking.pickupDateTime)}
                          </span>

                          <span>
                            👥 {booking.passengerCount} passengers
                          </span>

                          <span>
                            🧳 {booking.luggageCount} luggage
                          </span>

                          {booking.distanceMeters !== null && (
                            <span>
                              ↔{" "}
                              {(booking.distanceMeters / 1000).toFixed(1)} km
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="w-full shrink-0 xl:w-64">
                        <div className="rounded-xl border border-[#eee7e0] p-4">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#a18b76]">
                            Booking Total
                          </p>

                          <p className="mt-2 text-xl font-semibold">
                            {formatMoney(
                              group.totalCents,
                              group.currency
                            )}
                          </p>

                          <div className="mt-3 border-t border-[#eee7e0] pt-3">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#a18b76]">
                              Payment
                            </p>

                            <p className="mt-1 text-xs font-semibold">
                              {payment
                                ? payment.status.replaceAll("_", " ")
                                : "No payment record"}
                            </p>
                          </div>

                          <div className="mt-3 border-t border-[#eee7e0] pt-3">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#a18b76]">
                              Driver & Vehicle
                            </p>

                            {assignment ? (
                              <div className="mt-2">
                                <p className="text-sm font-semibold">
                                  {assignment.driver.firstName}{" "}
                                  {assignment.driver.lastName}
                                </p>

                                <p className="mt-1 text-xs text-[#77716b]">
                                  {assignment.driver.phone}
                                </p>

                                <p className="mt-2 text-sm font-medium">
                                  {assignment.vehicle.brand}{" "}
                                  {assignment.vehicle.model}
                                </p>

                                <p className="mt-1 text-xs text-[#77716b]">
                                  {assignment.vehicle.licensePlate}
                                </p>
                              </div>
                            ) : (
                              <p className="mt-2 text-xs font-medium text-amber-700">
                                Awaiting assignment
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Driver and Vehicle Assignment */}
                    {canAssign && (
                      <DispatchAssignmentForm
                        bookingId={booking.id}
                        drivers={drivers.map((driver) => ({
                          id: driver.id,
                          label: `${driver.firstName} ${driver.lastName}`,
                          detail: driver.phone ?? undefined,
                        }))}
                        vehicles={vehicles.map((vehicle) => ({
                          id: vehicle.id,
                          label: `${vehicle.brand} ${vehicle.model}`,
                          detail: vehicle.licensePlate,
                        }))}
                        currentDriverId={assignment?.driverId}
                        currentVehicleId={assignment?.vehicleId}
                        isAssigned={Boolean(assignment)}
                      />
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#f0ebe6] pt-3">
                      <p className="text-[11px] text-[#99918a]">
                        Booking ID: {booking.id}
                      </p>

                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#b18a5a]">
                        {assignment
                          ? "Assignment recorded"
                          : "Assignment required"}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </section>
    </div>
  );
}