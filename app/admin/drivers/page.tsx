import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";
import AdminSidebar from "../components/admin-sidebar";
import { createDriver, updateDriverStatus } from "./actions";

export const dynamic = "force-dynamic";

export default async function DriversPage() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const admin = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      role: true,
      isActive: true,
    },
  });

  if (!admin || admin.role !== "ADMIN" || !admin.isActive) {
    redirect("/login");
  }

  const drivers = await prisma.driver.findMany({
    include: {
      user: {
        select: {
          email: true,
          isActive: true,
        },
      },
      _count: {
        select: {
          assignments: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const activeCount = drivers.filter((d) => d.status === "ACTIVE").length;
  const inactiveCount = drivers.filter((d) => d.status === "INACTIVE").length;
  const leaveCount = drivers.filter((d) => d.status === "ON_LEAVE").length;

  return (
    <main className="flex min-h-screen bg-[#f7f2ed] text-[#171717]">
      <AdminSidebar />

      <section className="min-w-0 flex-1 px-6 py-8 sm:px-10">
        <header className="border-b border-[#ded5cc] pb-7">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c58b48]">
            Team Management
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            Drivers
          </h1>
          <p className="mt-2 text-sm text-[#77716b]">
            Manage your drivers and their account status.
          </p>
        </header>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            { label: "Active Drivers", value: activeCount },
            { label: "Inactive Drivers", value: inactiveCount },
            { label: "On Leave", value: leaveCount },
          ].map((item) => (
            <article
              key={item.label}
              className="rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-[#77716b]">{item.label}</p>
              <p className="mt-3 text-3xl font-semibold text-[#c58b48]">
                {item.value}
              </p>
            </article>
          ))}
        </div>

        <section className="mt-8 rounded-2xl border border-[#e5dbd1] bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Add New Driver</h2>
          <p className="mt-1 text-sm text-[#77716b]">
            Create a driver profile and login account.
          </p>

          <form action={createDriver} className="mt-6 grid gap-4 sm:grid-cols-2">
            <input
              name="firstName"
              placeholder="First name"
              required
              minLength={2}
              maxLength={80}
              className="rounded-lg border border-[#ded5cc] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
            />

            <input
              name="lastName"
              placeholder="Last name"
              required
              minLength={2}
              maxLength={80}
              className="rounded-lg border border-[#ded5cc] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
            />

            <input
              name="phone"
              type="tel"
              placeholder="Phone number"
              required
              minLength={7}
              maxLength={30}
              className="rounded-lg border border-[#ded5cc] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
            />

            <input
              name="email"
              type="email"
              placeholder="Email address"
              required
              maxLength={254}
              className="rounded-lg border border-[#ded5cc] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
            />

            <input
              name="password"
              type="password"
              placeholder="Temporary password (min. 12 characters)"
              required
              minLength={12}
              maxLength={128}
              className="rounded-lg border border-[#ded5cc] px-4 py-3 text-sm outline-none focus:border-[#c58b48] sm:col-span-2"
            />

            <button
              type="submit"
              className="rounded-lg bg-[#111111] px-5 py-3 text-sm font-semibold text-[#e3ae70] transition hover:bg-[#292929] sm:col-span-2"
            >
              Create Driver
            </button>
          </form>
        </section>

        <section className="mt-8 overflow-hidden rounded-2xl border border-[#e5dbd1] bg-white shadow-sm">
          <div className="border-b border-[#eee5dd] p-6">
            <h2 className="text-lg font-semibold">Driver Directory</h2>
            <p className="mt-1 text-sm text-[#77716b]">
              {drivers.length} registered driver(s)
            </p>
          </div>

          {drivers.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#77716b]">
              No drivers registered yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#f7f2ed] text-xs uppercase text-[#77716b]">
                  <tr>
                    <th className="px-6 py-4">Driver</th>
                    <th className="px-6 py-4">Contact</th>
                    <th className="px-6 py-4">Assignments</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Update</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#eee5dd]">
                  {drivers.map((driver) => (
                    <tr key={driver.id}>
                      <td className="px-6 py-4 font-semibold">
                        {driver.firstName} {driver.lastName}
                      </td>

                      <td className="px-6 py-4">
                        <p>{driver.user.email}</p>
                        <p className="mt-1 text-xs text-[#77716b]">
                          {driver.phone}
                        </p>
                      </td>

                      <td className="px-6 py-4">
                        {driver._count.assignments}
                      </td>

                      <td className="px-6 py-4">
                        <span className="rounded-full bg-[#f7f2ed] px-3 py-1 text-xs font-semibold">
                          {driver.status}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <form action={updateDriverStatus} className="flex gap-2">
                          <input
                            type="hidden"
                            name="driverId"
                            value={driver.id}
                          />

                          <select
                            name="status"
                            defaultValue={driver.status}
                            className="min-w-28 rounded-lg border border-[#ded5cc] px-2 py-2 text-xs"
                          >
                            <option value="ACTIVE">Active</option>
                            <option value="INACTIVE">Inactive</option>
                            <option value="ON_LEAVE">On Leave</option>
                          </select>

                          <button
                            type="submit"
                            className="rounded-lg bg-[#111111] px-3 py-2 text-xs font-semibold text-[#e3ae70]"
                          >
                            Save
                          </button>
                        </form>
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