
import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";
import AdminSidebar from "../components/admin-sidebar";

export const dynamic = "force-dynamic";

function formatMoney(amountCents: number, currency: string) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
  }).format(amountCents / 100);
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Toronto",
  }).format(date);
}

export default async function AdminBookingsPage() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const bookings = await prisma.booking.findMany({
    take: 50,
    orderBy: { createdAt: "desc" },
    include: {
      bookingGroup: {
        select: {
          referenceNumber: true,
          customerFirstName: true,
          customerLastName: true,
          customerEmail: true,
          totalCents: true,
          currency: true,
          customer: {
            select: { id: true },
          },
        },
      },
    },
  });

  return (
    <main className="flex min-h-screen bg-[#f7f2ed] text-[#171717]">
      <AdminSidebar />

      <section className="min-w-0 flex-1 px-6 py-8 sm:px-10">
        <header className="flex flex-col justify-between gap-5 border-b border-[#ded5cc] pb-7 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c58b48]">
              Reservation Management
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              Bookings
            </h1>
            <p className="mt-2 text-sm text-[#77716b]">
              Review and manage customer journeys.
            </p>
          </div>

          <div className="rounded-full bg-[#e3ae70] px-5 py-3 text-xs font-semibold text-[#171717]">
            {bookings.length} RECORDS
          </div>
        </header>

        <section className="mt-8 overflow-hidden rounded-2xl border border-[#e5dbd1] bg-white shadow-sm">
          <div className="border-b border-[#eee5dc] px-5 py-5">
            <h2 className="font-semibold">Recent Reservations</h2>
            <p className="mt-1 text-xs text-[#8a8178]">
              Latest 50 journey records from the database.
            </p>
          </div>

          {bookings.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f7f2ed] text-2xl text-[#c58b48]">
                ▣
              </div>
              <p className="mt-4 text-lg font-semibold">No bookings yet</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#77716b]">
                Customer reservations will appear here once the booking
                process is connected to the database.
              </p>
              <a
                href="/#booking"
                className="mt-6 inline-flex rounded-full bg-[#e3ae70] px-6 py-3 text-sm font-semibold text-[#171717] transition hover:bg-[#d69a58]"
              >
                Visit Booking Form
              </a>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-[#f7f2ed] text-[10px] uppercase tracking-wider text-[#81766b]">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Reference</th>
                    <th className="px-5 py-4 font-semibold">Customer</th>
                    <th className="px-5 py-4 font-semibold">Pickup Date</th>
                    <th className="px-5 py-4 font-semibold">Passengers</th>
                    <th className="px-5 py-4 font-semibold">Total</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#eee5dc]">
                  {bookings.map((booking) => (
                    <tr
                      key={booking.id}
                      className="transition hover:bg-[#fbf8f5]"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-[#b77b3e]">
                          {booking.bookingGroup.referenceNumber}
                        </p>
                        <p className="mt-1 text-[10px] text-[#9a9188]">
                          {booking.id.slice(0, 8)}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium">
                          {booking.bookingGroup.customerFirstName}{" "}
                          {booking.bookingGroup.customerLastName}
                        </p>
                        <p className="mt-1 text-xs text-[#81766b]">
                          {booking.bookingGroup.customerEmail}
                        </p>
                        <p className="mt-1 text-[10px] text-[#a49a90]">
                          {booking.bookingGroup.customer
                            ? "Registered customer"
                            : "Guest customer"}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-[#625c56]">
                        {formatDate(booking.pickupDateTime)}
                      </td>

                      <td className="px-5 py-4 text-[#625c56]">
                        {booking.passengerCount}
                      </td>

                      <td className="px-5 py-4 font-semibold">
                        {formatMoney(
                          booking.bookingGroup.totalCents,
                          booking.bookingGroup.currency
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex rounded-full bg-[#f7eadb] px-3 py-1 text-xs font-semibold text-[#a66d32]">
                          {booking.status.replaceAll("_", " ")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
