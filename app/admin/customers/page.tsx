import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{
    search?: string;
    type?: string;
    page?: string;
  }>;
};

const PAGE_SIZE = 20;

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeZone: "America/Toronto",
  }).format(date);
}

function buildPageUrl(page: number, search: string, type: string) {
  const params = new URLSearchParams();

  if (search) params.set("search", search);
  if (type !== "ALL") params.set("type", type);

  params.set("page", String(page));

  return `/admin/customers?${params.toString()}`;
}

export default async function AdminCustomersPage({
  searchParams,
}: PageProps) {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const params = await searchParams;

  const search = params.search?.trim().slice(0, 150) ?? "";

  const selectedType = ["ALL", "INDIVIDUAL", "CORPORATE"].includes(
    params.type ?? "ALL"
  )
    ? params.type ?? "ALL"
    : "ALL";

  const requestedPage = Number.parseInt(params.page ?? "1", 10);

  const currentPage =
    Number.isFinite(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;

  const where = {
    ...(selectedType !== "ALL"
      ? {
          type: selectedType as "INDIVIDUAL" | "CORPORATE",
        }
      : {}),
    ...(search
      ? {
          OR: [
            {
              firstName: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              lastName: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              email: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              phone: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              companyName: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };

  const [
    totalCustomers,
    totalMatching,
    individualCount,
    corporateCount,
    registeredCount,
  ] = await Promise.all([
    prisma.customer.count(),

    prisma.customer.count({ where }),

    prisma.customer.count({
      where: { type: "INDIVIDUAL" },
    }),

    prisma.customer.count({
      where: { type: "CORPORATE" },
    }),

    prisma.customer.count({
      where: {
        userId: { not: null },
      },
    }),
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(totalMatching / PAGE_SIZE)
  );

  const safePage = Math.min(currentPage, totalPages);

  const customers = await prisma.customer.findMany({
    where,
    skip: (safePage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    orderBy: {
      createdAt: "desc",
    },
    include: {
      user: {
        select: {
          id: true,
          isActive: true,
        },
      },
      _count: {
        select: {
          bookingGroups: true,
        },
      },
    },
  });

  return (
    <div className="min-h-screen bg-[#f7f2ed] text-[#171717]">
      <section className="min-w-0 px-5 py-8 sm:px-8 lg:px-10">
        {/* HEADER */}
        <header className="flex flex-col justify-between gap-5 border-b border-[#ded5cc] pb-7 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c58b48]">
              Customer Management
            </p>

            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              Customers
            </h1>

            <p className="mt-2 text-sm text-[#77716b]">
              Manage customer profiles and reservation activity.
            </p>
          </div>

          <div className="rounded-full bg-[#171717] px-5 py-3 text-xs font-semibold text-[#e3ae70]">
            {totalCustomers} CUSTOMERS
          </div>
        </header>

        {/* SUMMARY */}
        <section className="mt-7 grid grid-cols-2 gap-4 xl:grid-cols-4">
          {[
            {
              label: "Total Customers",
              value: totalCustomers,
            },
            {
              label: "Individual",
              value: individualCount,
            },
            {
              label: "Corporate",
              value: corporateCount,
            },
            {
              label: "Registered Accounts",
              value: registeredCount,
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

        {/* SEARCH */}
        <section className="mt-7 rounded-2xl border border-[#e5dbd1] bg-white p-5 shadow-sm">
          <h2 className="font-semibold">
            Find Customers
          </h2>

          <p className="mt-1 text-xs text-[#8a8178]">
            Search by name, email, phone number or company.
          </p>

          <form
            action="/admin/customers"
            method="GET"
            className="mt-4 grid gap-3 lg:grid-cols-[1fr_220px_auto_auto]"
          >
            <input
              type="search"
              name="search"
              defaultValue={search}
              placeholder="Name, email, phone or company..."
              className="min-w-0 rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none transition placeholder:text-[#aaa198] focus:border-[#c58b48]"
            />

            <select
              name="type"
              defaultValue={selectedType}
              className="rounded-xl border border-[#e5dbd1] bg-[#fbf8f5] px-4 py-3 text-sm outline-none focus:border-[#c58b48]"
            >
              <option value="ALL">All Customer Types</option>
              <option value="INDIVIDUAL">Individual</option>
              <option value="CORPORATE">Corporate</option>
            </select>

            <button
              type="submit"
              className="rounded-xl bg-[#171717] px-6 py-3 text-sm font-semibold text-[#e3ae70] transition hover:bg-[#30251b]"
            >
              Search
            </button>

            <Link
              href="/admin/customers"
              className="rounded-xl border border-[#e5dbd1] px-6 py-3 text-center text-sm font-semibold text-[#77716b] transition hover:bg-[#f7f2ed]"
            >
              Clear
            </Link>
          </form>
        </section>

        {/* CUSTOMER TABLE */}
        <section className="mt-7 overflow-hidden rounded-2xl border border-[#e5dbd1] bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-[#eee5dc] px-5 py-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold">
                Customer Directory
              </h2>

              <p className="mt-1 text-xs text-[#8a8178]">
                Customer profiles and booking history overview.
              </p>
            </div>

            <span className="rounded-full bg-[#f7f2ed] px-4 py-2 text-[10px] font-bold text-[#81766b]">
              {totalMatching} RESULTS
            </span>
          </div>

          {customers.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f7f2ed] text-2xl text-[#c58b48]">
                ♙
              </div>

              <p className="mt-4 text-lg font-semibold">
                No customers found
              </p>

              <p className="mx-auto mt-2 max-w-md text-sm text-[#77716b]">
                Try changing your search term or customer type.
              </p>

              <Link
                href="/admin/customers"
                className="mt-6 inline-flex rounded-full bg-[#e3ae70] px-6 py-3 text-sm font-semibold text-[#171717]"
              >
                Clear Filters
              </Link>
            </div>
          ) : (
            <>
              {/* DESKTOP TABLE */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left">
                  <thead className="bg-[#fbf8f5] text-[10px] font-bold uppercase tracking-wider text-[#968a7e]">
                    <tr>
                      <th className="px-5 py-4">Customer</th>
                      <th className="px-5 py-4">Contact</th>
                      <th className="px-5 py-4">Type</th>
                      <th className="px-5 py-4">Account</th>
                      <th className="px-5 py-4">Bookings</th>
                      <th className="px-5 py-4">Joined</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#eee5dc]">
                    {customers.map((customer) => (
                      <tr
                        key={customer.id}
                        className="transition hover:bg-[#fdfbf9]"
                      >
                        <td className="px-5 py-5">
                          <p className="font-semibold">
                            {customer.firstName} {customer.lastName}
                          </p>

                          {customer.companyName && (
                            <p className="mt-1 text-xs text-[#81766b]">
                              {customer.companyName}
                            </p>
                          )}

                          <p className="mt-1 text-[10px] text-[#a49a90]">
                            ID: {customer.id.slice(0, 8)}
                          </p>
                        </td>

                        <td className="px-5 py-5">
                          <p className="text-sm">
                            {customer.email}
                          </p>

                          <p className="mt-1 text-xs text-[#81766b]">
                            {customer.phone}
                          </p>
                        </td>

                        <td className="px-5 py-5">
                          <span className="rounded-full bg-[#f7f2ed] px-3 py-1 text-[10px] font-bold text-[#8b6742]">
                            {customer.type}
                          </span>
                        </td>

                        <td className="px-5 py-5">
                          {customer.user ? (
                            <span
                              className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                                customer.user.isActive
                                  ? "bg-green-100 text-green-700"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              {customer.user.isActive
                                ? "ACTIVE"
                                : "INACTIVE"}
                            </span>
                          ) : (
                            <span className="rounded-full bg-gray-100 px-3 py-1 text-[10px] font-bold text-gray-600">
                              GUEST
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-5">
                          <span className="font-semibold">
                            {customer._count.bookingGroups}
                          </span>

                          <span className="ml-1 text-xs text-[#81766b]">
                            reservations
                          </span>
                        </td>

                        <td className="px-5 py-5 text-xs text-[#81766b]">
                          {formatDate(customer.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* MOBILE CARDS */}
              <div className="divide-y divide-[#eee5dc] md:hidden">
                {customers.map((customer) => (
                  <article
                    key={customer.id}
                    className="p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">
                          {customer.firstName} {customer.lastName}
                        </h3>

                        {customer.companyName && (
                          <p className="mt-1 text-xs text-[#81766b]">
                            {customer.companyName}
                          </p>
                        )}
                      </div>

                      <span className="rounded-full bg-[#f7f2ed] px-3 py-1 text-[10px] font-bold text-[#8b6742]">
                        {customer.type}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 text-xs text-[#625c56]">
                      <p>{customer.email}</p>
                      <p>{customer.phone}</p>

                      <p>
                        Account:{" "}
                        {customer.user
                          ? customer.user.isActive
                            ? "Active"
                            : "Inactive"
                          : "Guest"}
                      </p>

                      <p>
                        Reservations:{" "}
                        <strong>
                          {customer._count.bookingGroups}
                        </strong>
                      </p>

                      <p>
                        Joined: {formatDate(customer.createdAt)}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {/* PAGINATION */}
          {totalMatching > 0 && (
            <div className="flex flex-col items-center justify-between gap-4 border-t border-[#eee5dc] bg-[#fdfbf9] px-5 py-4 sm:flex-row">
              <p className="text-xs text-[#81766b]">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, totalMatching)} of{" "}
                {totalMatching}
              </p>

              <div className="flex items-center gap-2">
                {safePage > 1 ? (
                  <Link
                    href={buildPageUrl(
                      safePage - 1,
                      search,
                      selectedType
                    )}
                    className="rounded-lg border border-[#e5dbd1] bg-white px-4 py-2 text-xs font-semibold hover:bg-[#f7f2ed]"
                  >
                    ← Previous
                  </Link>
                ) : (
                  <span className="rounded-lg border border-[#eee5dc] px-4 py-2 text-xs text-[#b8afa7]">
                    ← Previous
                  </span>
                )}

                <span className="rounded-lg bg-[#171717] px-4 py-2 text-xs font-bold text-[#e3ae70]">
                  {safePage} / {totalPages}
                </span>

                {safePage < totalPages ? (
                  <Link
                    href={buildPageUrl(
                      safePage + 1,
                      search,
                      selectedType
                    )}
                    className="rounded-lg border border-[#e5dbd1] bg-white px-4 py-2 text-xs font-semibold hover:bg-[#f7f2ed]"
                  >
                    Next →
                  </Link>
                ) : (
                  <span className="rounded-lg border border-[#eee5dc] px-4 py-2 text-xs text-[#b8afa7]">
                    Next →
                  </span>
                )}
              </div>
            </div>
          )}
        </section>

        <footer className="mt-6 text-center text-[10px] text-[#a49a90]">
          TORONTO RIO · CUSTOMER MANAGEMENT
        </footer>
      </section>
    </div>
  );
}