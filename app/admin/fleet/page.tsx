
import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";
import AdminSidebar from "../components/admin-sidebar";
import { createVehicle, updateVehicleStatus } from "./actions";

export const dynamic = "force-dynamic";

function formatMoney(amountCents: number) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
  }).format(amountCents / 100);
}

export default async function AdminFleetPage() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const [vehicles, categories] = await Promise.all([
    prisma.vehicle.findMany({
      include: {
        category: true,
        pricingRules: {
          where: {
            type: "PER_KILOMETER",
            isActive: true,
          },
          orderBy: { updatedAt: "desc" },
          take: 1,
        },
      },
      orderBy: [{ status: "asc" }, { brand: "asc" }],
    }),
    prisma.vehicleCategory.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const activeCount = vehicles.filter(
    (vehicle) => vehicle.status === "ACTIVE"
  ).length;

  const maintenanceCount = vehicles.filter(
    (vehicle) => vehicle.status === "MAINTENANCE"
  ).length;

  const inactiveCount = vehicles.filter(
    (vehicle) => vehicle.status === "INACTIVE"
  ).length;

  return (
    <main className="flex min-h-screen bg-[#f7f2ed] text-[#171717]">
      <AdminSidebar />

      <section className="min-w-0 flex-1 px-6 py-8 sm:px-10">
        <header className="flex flex-col justify-between gap-5 border-b border-[#ded5cc] pb-7 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c58b48]">
              Vehicle Management
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              Fleet
            </h1>
            <p className="mt-2 text-sm text-[#77716b]">
              Manage vehicles, capacities and kilometre rates.
            </p>
          </div>

          <div className="rounded-full bg-[#e3ae70] px-5 py-3 text-xs font-semibold text-[#171717]">
            {vehicles.length} VEHICLES
          </div>
        </header>

        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            { label: "Active", value: activeCount },
            { label: "Maintenance", value: maintenanceCount },
            { label: "Inactive", value: inactiveCount },
          ].map((item) => (
            <article
              key={item.label}
              className="rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-[#77716b]">{item.label}</p>
              <p className="mt-3 text-3xl font-semibold">{item.value}</p>
            </article>
          ))}
        </section>

        <section className="mt-8 rounded-2xl border border-[#e5dbd1] bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Add New Vehicle</h2>
          <p className="mt-1 text-sm text-[#77716b]">
            Add a vehicle and set its individual price per kilometre.
          </p>

          {categories.length === 0 ? (
            <p className="mt-5 rounded-lg bg-[#f7f2ed] p-4 text-sm text-[#77716b]">
              No active vehicle categories found. Create a category before
              adding a vehicle.
            </p>
          ) : (
            <form
              action={createVehicle}
              className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
            >
              <label className="text-sm font-medium">
                Brand *
                <input
                  name="brand"
                  required
                  placeholder="Cadillac"
                  className="mt-2 w-full rounded-lg border border-[#ded5cc] px-3 py-3 font-normal outline-none focus:border-[#c58b48]"
                />
              </label>

              <label className="text-sm font-medium">
                Model *
                <input
                  name="model"
                  required
                  placeholder="Escalade"
                  className="mt-2 w-full rounded-lg border border-[#ded5cc] px-3 py-3 font-normal outline-none focus:border-[#c58b48]"
                />
              </label>

              <label className="text-sm font-medium">
                Year *
                <input
                  name="year"
                  type="number"
                  min="1990"
                  max={new Date().getFullYear() + 1}
                  required
                  placeholder="2025"
                  className="mt-2 w-full rounded-lg border border-[#ded5cc] px-3 py-3 font-normal outline-none focus:border-[#c58b48]"
                />
              </label>

              <label className="text-sm font-medium">
                License Plate *
                <input
                  name="licensePlate"
                  required
                  placeholder="DEMO007"
                  className="mt-2 w-full rounded-lg border border-[#ded5cc] px-3 py-3 font-normal uppercase outline-none focus:border-[#c58b48]"
                />
              </label>

              <label className="text-sm font-medium">
                Color
                <input
                  name="color"
                  placeholder="Black"
                  className="mt-2 w-full rounded-lg border border-[#ded5cc] px-3 py-3 font-normal outline-none focus:border-[#c58b48]"
                />
              </label>

              <label className="text-sm font-medium">
                Category *
                <select
                  name="categoryId"
                  required
                  defaultValue=""
                  className="mt-2 w-full rounded-lg border border-[#ded5cc] bg-white px-3 py-3 font-normal outline-none focus:border-[#c58b48]"
                >
                  <option value="" disabled>
                    Select category
                  </option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-medium">
                Passenger Capacity *
                <input
                  name="passengerCapacity"
                  type="number"
                  min="1"
                  required
                  placeholder="6"
                  className="mt-2 w-full rounded-lg border border-[#ded5cc] px-3 py-3 font-normal outline-none focus:border-[#c58b48]"
                />
              </label>

              <label className="text-sm font-medium">
                Luggage Capacity *
                <input
                  name="luggageCapacity"
                  type="number"
                  min="0"
                  required
                  placeholder="4"
                  className="mt-2 w-full rounded-lg border border-[#ded5cc] px-3 py-3 font-normal outline-none focus:border-[#c58b48]"
                />
              </label>

              <label className="text-sm font-medium">
                Price per KM (CAD) *
                <input
                  name="price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  placeholder="4.00"
                  className="mt-2 w-full rounded-lg border border-[#ded5cc] px-3 py-3 font-normal outline-none focus:border-[#c58b48]"
                />
              </label>

              <div className="flex items-end sm:col-span-2 xl:col-span-3">
                <button
                  type="submit"
                  className="rounded-full bg-[#111111] px-7 py-3 text-sm font-semibold text-[#e3ae70] transition hover:bg-[#292929]"
                >
                  Add Vehicle
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="mt-8 overflow-hidden rounded-2xl border border-[#e5dbd1] bg-white shadow-sm">
          <div className="border-b border-[#eee5dc] px-5 py-5">
            <h2 className="font-semibold">All Vehicles</h2>
            <p className="mt-1 text-xs text-[#8a8178]">
              Vehicle information and individual kilometre rates.
            </p>
          </div>

          {vehicles.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-[#77716b]">
              No vehicles found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-[#f7f2ed] text-[10px] uppercase tracking-wider text-[#81766b]">
                  <tr>
                    <th className="px-5 py-4">Vehicle</th>
                    <th className="px-5 py-4">Plate</th>
                    <th className="px-5 py-4">Category</th>
                    <th className="px-5 py-4">Capacity</th>
                    <th className="px-5 py-4">Price / KM</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Change Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#eee5dc]">
                  {vehicles.map((vehicle) => (
                    <tr key={vehicle.id} className="hover:bg-[#fbf8f5]">
                      <td className="px-5 py-4">
                        <p className="font-semibold">
                          {vehicle.brand} {vehicle.model}
                        </p>
                        <p className="mt-1 text-xs text-[#81766b]">
                          {vehicle.year}
                          {vehicle.color ? ` · ${vehicle.color}` : ""}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-medium">
                        {vehicle.licensePlate}
                      </td>

                      <td className="px-5 py-4 text-[#625c56]">
                        {vehicle.category.name}
                      </td>

                      <td className="px-5 py-4 text-[#625c56]">
                        {vehicle.passengerCapacity ??
                          vehicle.category.passengerCapacity}{" "}
                        passengers
                        <p className="mt-1 text-xs text-[#81766b]">
                          {vehicle.luggageCapacity ??
                            vehicle.category.luggageCapacity} bags
                        </p>
                      </td>

                      <td className="px-5 py-4 font-semibold">
                        {vehicle.pricingRules[0]
                          ? `${formatMoney(vehicle.pricingRules[0].amountCents)} / km`
                          : "Not set"}
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-full bg-[#f7eadb] px-3 py-1 text-xs font-semibold text-[#a66d32]">
                          {vehicle.status.replaceAll("_", " ")}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <form
                          action={updateVehicleStatus}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="hidden"
                            name="vehicleId"
                            value={vehicle.id}
                          />
                          <select
                            name="status"
                            defaultValue={vehicle.status}
                            className="rounded-lg border border-[#ded5cc] bg-white px-2 py-2 text-xs"
                          >
                            <option value="ACTIVE">Active</option>
                            <option value="INACTIVE">Inactive</option>
                            <option value="MAINTENANCE">Maintenance</option>
                          </select>
                          <button
                            type="submit"
                            className="rounded-lg bg-[#111111] px-3 py-2 text-xs font-semibold text-[#e3ae70] hover:bg-[#292929]"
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
