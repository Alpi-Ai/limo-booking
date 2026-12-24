import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function money(cents: number, currency = "CAD") {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    month: "short",
    year: "numeric",
    timeZone: "America/Toronto",
  }).format(date);
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export default async function AdminReportsPage() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const now = new Date();

  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(now.getDate() - 30);

  const sixMonthsAgo = new Date(now);
  sixMonthsAgo.setMonth(now.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const [
    totalBookings,
    completedBookings,
    cancelledBookings,
    pendingBookings,
    totalCustomers,
    totalDrivers,
    activeDrivers,
    totalVehicles,
    activeVehicles,
    successfulPayments,
    revenueAllTime,
    revenueLast30Days,
    monthlyPayments,
    bookingStatuses,
    recentBookings,
  ] = await Promise.all([
    prisma.booking.count(),

    prisma.booking.count({
      where: { status: "COMPLETED" },
    }),

    prisma.booking.count({
      where: { status: "CANCELLED" },
    }),

    prisma.booking.count({
      where: { status: "PENDING_PAYMENT" },
    }),

    prisma.customer.count(),

    prisma.driver.count(),

    prisma.driver.count({
      where: {
        status: "ACTIVE",
        user: { isActive: true },
      },
    }),

    prisma.vehicle.count(),

    prisma.vehicle.count({
      where: { status: "ACTIVE" },
    }),

    prisma.payment.count({
      where: { status: "SUCCEEDED" },
    }),

    prisma.payment.aggregate({
      where: { status: "SUCCEEDED" },
      _sum: { amountCents: true },
    }),

    prisma.payment.aggregate({
      where: {
        status: "SUCCEEDED",
        paidAt: { gte: thirtyDaysAgo },
      },
      _sum: { amountCents: true },
    }),

    prisma.payment.findMany({
      where: {
        status: "SUCCEEDED",
        paidAt: { gte: sixMonthsAgo },
      },
      select: {
        amountCents: true,
        currency: true,
        paidAt: true,
      },
      orderBy: { paidAt: "asc" },
    }),

    prisma.booking.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),

    prisma.booking.findMany({
      take: 8,
      orderBy: { createdAt: "desc" },
      include: {
        bookingGroup: {
          select: {
            referenceNumber: true,
            customerFirstName: true,
            customerLastName: true,
            totalCents: true,
            currency: true,
          },
        },
      },
    }),
  ]);

  const monthlyData = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(sixMonthsAgo);
    date.setMonth(sixMonthsAgo.getMonth() + index);

    const monthPayments = monthlyPayments.filter((payment) => {
      if (!payment.paidAt) return false;

      return (
        payment.paidAt.getFullYear() === date.getFullYear() &&
        payment.paidAt.getMonth() === date.getMonth()
      );
    });

    return {
      label: dateLabel(date),
      total: monthPayments.reduce(
        (sum, payment) => sum + payment.amountCents,
        0
      ),
    };
  });

  const maxMonthlyRevenue = Math.max(
    ...monthlyData.map((item) => item.total),
    1
  );

  const statusColors: Record<string, string> = {
    COMPLETED: "bg-emerald-500",
    CONFIRMED: "bg-green-400",
    DRIVER_ASSIGNED: "bg-purple-500",
    DRIVER_EN_ROUTE: "bg-blue-500",
    DRIVER_ARRIVED: "bg-cyan-500",
    IN_PROGRESS: "bg-indigo-500",
    PENDING_PAYMENT: "bg-amber-500",
    CANCELLED: "bg-red-500",
    EXPIRED: "bg-gray-400",
    NO_SHOW: "bg-orange-500",
  };

  return (
    <div className="min-h-screen bg-[#f7f4ef] px-6 py-8 text-[#171717] md:px-10">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-8 border-b border-[#ded8ce] pb-7">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#b9854e]">
            Business Intelligence
          </p>

          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            Reports & Analytics
          </h1>

          <p className="mt-2 text-sm text-[#77716a]">
            Monitor revenue, bookings, fleet and driver performance.
          </p>
        </header>

        {/* FINANCIAL SUMMARY */}

        <section>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-[#8b8177]">
            Financial Overview
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Total Revenue",
                value: money(
                  revenueAllTime._sum.amountCents ?? 0
                ),
                detail: "Successful payments",
              },
              {
                label: "Revenue · Last 30 Days",
                value: money(
                  revenueLast30Days._sum.amountCents ?? 0
                ),
                detail: "Last 30 calendar days",
              },
              {
                label: "Successful Payments",
                value: successfulPayments.toString(),
                detail: "Completed transactions",
              },
              {
                label: "Total Bookings",
                value: totalBookings.toString(),
                detail: "All recorded reservations",
              },
            ].map((item) => (
              <article
                key={item.label}
                className="rounded-xl border border-[#e5dbd1] bg-white p-5 shadow-sm"
              >
                <p className="text-sm text-[#77716a]">
                  {item.label}
                </p>

                <p className="mt-3 text-2xl font-semibold">
                  {item.value}
                </p>

                <p className="mt-2 text-xs text-[#aaa198]">
                  {item.detail}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* MONTHLY REVENUE */}

        <section className="mt-8 rounded-xl border border-[#e5dbd1] bg-white p-6 shadow-sm">
          <div className="mb-7">
            <h2 className="text-lg font-semibold">
              Monthly Revenue
            </h2>

            <p className="mt-1 text-xs text-[#888078]">
              Successful payments over the last six months.
            </p>
          </div>

          <div className="flex h-64 items-end gap-3 sm:gap-6">
            {monthlyData.map((item) => (
              <div
                key={item.label}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              >
                <p className="mb-2 text-center text-[10px] font-semibold text-[#77716a]">
                  {money(item.total)}
                </p>

                <div className="flex h-44 w-full items-end overflow-hidden rounded-t-lg bg-[#f3eee8]">
                  <div
                    className="w-full rounded-t-lg bg-[#c58b48] transition-all"
                    style={{
                      height: `${
                        item.total > 0
                          ? Math.max(
                              (item.total / maxMonthlyRevenue) * 100,
                              3
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>

                <p className="mt-3 text-center text-[10px] text-[#888078] sm:text-xs">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* OPERATIONS */}

        <section className="mt-8">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-[#8b8177]">
            Operations Overview
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Completed Bookings",
                value: completedBookings,
              },
              {
                label: "Cancelled Bookings",
                value: cancelledBookings,
              },
              {
                label: "Pending Payments",
                value: pendingBookings,
              },
              {
                label: "Total Customers",
                value: totalCustomers,
              },
              {
                label: "Total Drivers",
                value: totalDrivers,
              },
              {
                label: "Active Drivers",
                value: activeDrivers,
              },
              {
                label: "Total Vehicles",
                value: totalVehicles,
              },
              {
                label: "Active Vehicles",
                value: activeVehicles,
              },
            ].map((item) => (
              <article
                key={item.label}
                className="rounded-xl border border-[#e5dbd1] bg-white p-5 shadow-sm"
              >
                <p className="text-sm text-[#77716a]">
                  {item.label}
                </p>

                <p className="mt-3 text-3xl font-semibold">
                  {item.value}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* BOOKING STATUS */}

        <section className="mt-8 rounded-xl border border-[#e5dbd1] bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">
            Booking Status Distribution
          </h2>

          <p className="mt-1 text-xs text-[#888078]">
            Current reservation status breakdown.
          </p>

          <div className="mt-6 space-y-5">
            {bookingStatuses.map((item) => {
              const percentage =
                totalBookings > 0
                  ? (item._count._all / totalBookings) * 100
                  : 0;

              return (
                <div key={item.status}>
                  <div className="mb-2 flex justify-between gap-3 text-sm">
                    <span className="font-medium">
                      {statusLabel(item.status)}
                    </span>

                    <span className="text-[#77716a]">
                      {item._count._all} · {percentage.toFixed(1)}%
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-[#eee9e2]">
                    <div
                      className={`h-full rounded-full ${
                        statusColors[item.status] ?? "bg-gray-400"
                      }`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* RECENT BOOKINGS */}

        <section className="mt-8 overflow-hidden rounded-xl border border-[#e5dbd1] bg-white shadow-sm">
          <div className="border-b border-[#eee9e2] p-6">
            <h2 className="text-lg font-semibold">
              Recent Reservations
            </h2>

            <p className="mt-1 text-xs text-[#888078]">
              Latest eight booking records.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-[#faf8f5] text-[10px] uppercase tracking-wider text-[#999087]">
                <tr>
                  <th className="px-6 py-4">Reference</th>
                  <th className="px-6 py-4">Customer</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Pickup</th>
                  <th className="px-6 py-4">Booking Total</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#eee9e2]">
                {recentBookings.map((booking) => (
                  <tr key={booking.id}>
                    <td className="px-6 py-4 font-semibold text-[#b9854e]">
                      {booking.bookingGroup.referenceNumber}
                    </td>

                    <td className="px-6 py-4">
                      {booking.bookingGroup.customerFirstName}{" "}
                      {booking.bookingGroup.customerLastName}
                    </td>

                    <td className="px-6 py-4">
                      {statusLabel(booking.status)}
                    </td>

                    <td className="px-6 py-4 text-xs text-[#77716a]">
                      {new Intl.DateTimeFormat("en-CA", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "America/Toronto",
                      }).format(booking.pickupDateTime)}
                    </td>

                    <td className="px-6 py-4 font-semibold">
                      {money(
                        booking.bookingGroup.totalCents,
                        booking.bookingGroup.currency
                      )}
                    </td>
                  </tr>
                ))}

                {recentBookings.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-10 text-center text-sm text-[#999087]"
                    >
                      No reservations recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <p className="mt-6 text-xs text-[#999087]">
          Reports are generated from current database records.
          Revenue figures include successful payments only.
        </p>
      </div>
    </div>
  );
}