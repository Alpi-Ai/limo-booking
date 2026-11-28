
import { redirect } from "next/navigation";
import { auth } from "../../auth";
import { prisma } from "../../lib/prisma";
import AdminSidebar from "./components/admin-sidebar";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const [bookingCount, customerCount, driverCount, vehicleCount] =
    await Promise.all([
      prisma.booking.count(),
      prisma.customer.count(),
      prisma.driver.count(),
      prisma.vehicle.count(),
    ]);

  const stats = [
    {
      label: "Total Bookings",
      value: bookingCount,
      description: "Registered journey records",
      icon: "▣",
    },
    {
      label: "Total Customers",
      value: customerCount,
      description: "Customer profiles",
      icon: "♧",
    },
    {
      label: "Total Drivers",
      value: driverCount,
      description: "Driver records",
      icon: "♙",
    },
    {
      label: "Total Vehicles",
      value: vehicleCount,
      description: "Fleet vehicles",
      icon: "🚘",
    },
  ];

  return (
    <main className="flex min-h-screen bg-[#f7f2ed] text-[#171717]">
      <AdminSidebar />

      <section className="min-w-0 flex-1 px-6 py-8 sm:px-10">
        <header className="flex flex-col justify-between gap-5 border-b border-[#ded5cc] pb-7 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c58b48]">
              Business Overview
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              Dashboard
            </h1>
            <p className="mt-2 text-sm text-[#77716b]">
              Welcome back, {session.user.email}
            </p>
          </div>

          <div className="rounded-full bg-[#e3ae70] px-5 py-3 text-xs font-semibold text-[#171717]">
            ADMINISTRATOR
          </div>
        </header>

        <section className="mt-9">
          <div className="mb-5">
            <p className="text-lg font-semibold">Business Statistics</p>
            <p className="mt-1 text-sm text-[#77716b]">
              Overview of your Toronto Rio limousine business.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => (
              <article
                key={stat.label}
                className="rounded-2xl border border-black/10 bg-[#111111] p-5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.08)] transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-white/65">{stat.label}</p>
                  <span className="text-xl text-[#e3ae70]">{stat.icon}</span>
                </div>

                <p className="mt-5 text-4xl font-semibold tabular-nums text-[#e3ae70]">
                  {stat.value}
                </p>

                <p className="mt-3 text-xs text-white/45">
                  {stat.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-[#e5dbd1] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-lg font-semibold">Recent Activity</p>
              <p className="mt-1 text-sm text-[#77716b]">
                Booking activity and business updates.
              </p>
            </div>

            <span className="rounded-full bg-[#f7f2ed] px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[#a8753e]">
              Live database
            </span>
          </div>

          {bookingCount === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-[#ded5cc] px-5 py-10 text-center">
              <p className="text-sm font-semibold">No bookings yet</p>
              <p className="mt-2 text-xs text-[#77716b]">
                New reservations will appear here after the booking process is
                connected to the database.
              </p>
            </div>
          ) : (
            <p className="mt-6 text-sm text-[#625c56]">
              There are {bookingCount} booking records in the database. Open
              Bookings to review them.
            </p>
          )}
        </section>
      </section>
    </main>
  );
}
