import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  q?: string;
  status?: string;
}>;

const paymentStatuses = [
  "PENDING",
  "SUCCEEDED",
  "FAILED",
  "UNPAID",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
  "CANCELLED",
] as const;

function formatMoney(amountCents: number, currency = "CAD") {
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

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    PENDING: "Pending",
    SUCCEEDED: "Succeeded",
    FAILED: "Failed",
    UNPAID: "Unpaid",
    PARTIALLY_REFUNDED: "Partially Refunded",
    REFUNDED: "Refunded",
    CANCELLED: "Cancelled",
  };

  return labels[status] ?? status.replaceAll("_", " ");
}

function statusClass(status: string) {
  const classes: Record<string, string> = {
    SUCCEEDED: "bg-emerald-100 text-emerald-700",
    PENDING: "bg-amber-100 text-amber-700",
    UNPAID: "bg-amber-100 text-amber-700",
    FAILED: "bg-red-100 text-red-700",
    CANCELLED: "bg-gray-100 text-gray-600",
    PARTIALLY_REFUNDED: "bg-blue-100 text-blue-700",
    REFUNDED: "bg-purple-100 text-purple-700",
  };

  return classes[status] ?? "bg-gray-100 text-gray-600";
}

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const params = await searchParams;

  const search = params.q?.trim() ?? "";
  const selectedStatus = paymentStatuses.includes(
    params.status as (typeof paymentStatuses)[number]
  )
    ? params.status!
    : "";

  const where: any = {};

  if (selectedStatus) {
    where.status = selectedStatus;
  }

  if (search) {
    where.OR = [
      {
        bookingGroup: {
          is: {
            referenceNumber: {
              contains: search,
              mode: "insensitive",
            },
          },
        },
      },
      {
        bookingGroup: {
          is: {
            customerEmail: {
              contains: search,
              mode: "insensitive",
            },
          },
        },
      },
      {
        stripePaymentIntentId: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        stripeCheckoutSessionId: {
          contains: search,
          mode: "insensitive",
        },
      },
    ];
  }

  const [
    payments,
    totalPayments,
    successfulPayments,
    pendingPayments,
    refundedPayments,
  ] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        bookingGroup: {
          select: {
            id: true,
            referenceNumber: true,
            customerFirstName: true,
            customerLastName: true,
            customerEmail: true,
            customerPhone: true,
            totalCents: true,
            currency: true,
            bookings: {
              select: {
                id: true,
                status: true,
                pickupDateTime: true,
              },
              orderBy: {
                pickupDateTime: "asc",
              },
            },
          },
        },
        refunds: {
          orderBy: {
            createdAt: "desc",
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    }),

    prisma.payment.count(),

    prisma.payment.count({
      where: {
        status: "SUCCEEDED",
      },
    }),

    prisma.payment.count({
      where: {
        status: "PENDING",
      },
    }),

    prisma.payment.count({
      where: {
        status: {
          in: ["REFUNDED", "PARTIALLY_REFUNDED"],
        },
      },
    }),
  ]);

  return (
    <div className="min-h-screen bg-[#f7f4ef] px-6 py-8 text-[#171717] md:px-10">
      <div className="mx-auto max-w-[1500px]">
        {/* HEADER */}
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#ded8ce] pb-7 md:flex-row md:items-end">
          <div>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.3em] text-[#b9854e]">
              Financial Management
            </p>

            <h1 className="text-3xl font-semibold tracking-tight">
              Payments
            </h1>

            <p className="mt-2 text-sm text-[#77716a]">
              Monitor transactions, payment statuses and customer refunds.
            </p>
          </div>

          <div className="rounded-lg border border-[#e4d8c8] bg-white px-5 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[#999087]">
              Payment Provider
            </p>
            <p className="mt-1 font-semibold text-[#171717]">
              Stripe
              <span className="ml-2 rounded-full bg-emerald-100 px-2 py-1 text-[9px] font-bold text-emerald-700">
                CONNECTED
              </span>
            </p>
          </div>
        </div>

        {/* SUMMARY CARDS */}
        <div className="mb-9 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Total Payments"
            value={totalPayments}
            description="All recorded transactions"
          />

          <SummaryCard
            label="Successful Payments"
            value={successfulPayments}
            description="Payments completed successfully"
            accent="green"
          />

          <SummaryCard
            label="Pending Payments"
            value={pendingPayments}
            description="Awaiting payment confirmation"
            accent="gold"
          />

          <SummaryCard
            label="Refunded Payments"
            value={refundedPayments}
            description="Full or partial refunds"
            accent="purple"
          />
        </div>

        {/* PAYMENT HISTORY */}
        <section className="overflow-hidden rounded-xl border border-[#e5dfd6] bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-[#eee9e2] p-6">
            <div>
              <h2 className="text-lg font-semibold">
                Transaction History
              </h2>

              <p className="mt-1 text-sm text-[#888078]">
                Showing the latest {payments.length} transactions.
                Maximum 100 records per search.
              </p>
            </div>

            <form
              method="GET"
              className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px_auto_auto]"
            >
              <input
                type="text"
                name="q"
                defaultValue={search}
                placeholder="Search reference, email or Stripe ID..."
                className="min-w-0 rounded-lg border border-[#e5dfd6] bg-[#fbfaf8] px-4 py-3 text-sm outline-none transition focus:border-[#c18a53]"
              />

              <select
                name="status"
                defaultValue={selectedStatus}
                className="rounded-lg border border-[#e5dfd6] bg-[#fbfaf8] px-4 py-3 text-sm outline-none focus:border-[#c18a53]"
              >
                <option value="">All Payment Statuses</option>

                {paymentStatuses.map((status) => (
                  <option key={status} value={status}>
                    {statusLabel(status)}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="rounded-lg bg-[#171717] px-6 py-3 text-sm font-semibold text-[#e3ae70] transition hover:bg-[#292929]"
              >
                Search
              </button>

              <a
                href="/admin/payments"
                className="rounded-lg border border-[#e5dfd6] px-5 py-3 text-center text-sm transition hover:bg-[#f7f4ef]"
              >
                Clear
              </a>
            </form>
          </div>

          {payments.length === 0 ? (
            <div className="px-6 py-20 text-center">
              <div className="mb-3 text-3xl text-[#c4b8a8]">▤</div>

              <h3 className="font-semibold">No payments found</h3>

              <p className="mt-2 text-sm text-[#888078]">
                No transactions match your search criteria.
              </p>
            </div>
          ) : (
            <>
              {/* DESKTOP TABLE */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-left">
                  <thead className="bg-[#faf8f5] text-[10px] uppercase tracking-wider text-[#888078]">
                    <tr>
                      <th className="px-6 py-4">Booking / Customer</th>
                      <th className="px-6 py-4">Payment Method</th>
                      <th className="px-6 py-4">Amount</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4">Payment Date</th>
                      <th className="px-6 py-4">Refunds</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#eee9e2]">
                    {payments.map((payment) => {
                      const customer =
                        payment.bookingGroup;

                      const successfulRefunds =
                        payment.refunds.filter(
                          (refund) => refund.status === "SUCCEEDED"
                        );

                      const refundedAmount =
                        successfulRefunds.reduce(
                          (sum, refund) => sum + refund.amountCents,
                          0
                        );

                      const pickup =
                        customer.bookings[0]?.pickupDateTime;

                      return (
                        <tr
                          key={payment.id}
                          className="align-top transition hover:bg-[#fcfbf9]"
                        >
                          <td className="px-6 py-5">
                            <p className="font-semibold text-[#b9854e]">
                              {customer.referenceNumber}
                            </p>

                            <p className="mt-2 text-sm font-medium">
                              {customer.customerFirstName}{" "}
                              {customer.customerLastName}
                            </p>

                            <p className="mt-1 text-xs text-[#888078]">
                              {customer.customerEmail}
                            </p>

                            <p className="mt-2 text-[10px] text-[#aaa198]">
                              ID: {payment.id.slice(0, 8)}
                            </p>

                            {pickup && (
                              <p className="mt-2 text-xs text-[#77716a]">
                                Pickup: {formatDate(pickup)}
                              </p>
                            )}
                          </td>

                          <td className="px-6 py-5">
                            <span className="rounded-md bg-[#f3f0eb] px-3 py-1.5 text-xs font-semibold">
                              {payment.method}
                            </span>

                            <p className="mt-3 max-w-[180px] truncate text-[10px] text-[#aaa198]">
                              {payment.stripePaymentIntentId
                                ? `PI: ${payment.stripePaymentIntentId}`
                                : payment.stripeCheckoutSessionId
                                  ? `Session: ${payment.stripeCheckoutSessionId}`
                                  : "No Stripe ID"}
                            </p>
                          </td>

                          <td className="px-6 py-5">
                            <p className="font-semibold">
                              {formatMoney(
                                payment.amountCents,
                                payment.currency
                              )}
                            </p>

                            {refundedAmount > 0 && (
                              <p className="mt-2 text-xs text-purple-700">
                                Refunded:{" "}
                                {formatMoney(
                                  refundedAmount,
                                  payment.currency
                                )}
                              </p>
                            )}
                          </td>

                          <td className="px-6 py-5">
                            <span
                              className={`inline-flex rounded-full px-3 py-1.5 text-[10px] font-bold ${statusClass(
                                payment.status
                              )}`}
                            >
                              {statusLabel(payment.status)}
                            </span>

                            {payment.paidAt && (
                              <p className="mt-2 text-[10px] text-[#999087]">
                                Paid: {formatDate(payment.paidAt)}
                              </p>
                            )}
                          </td>

                          <td className="px-6 py-5 text-sm text-[#77716a]">
                            {formatDate(payment.createdAt)}
                          </td>

                          <td className="px-6 py-5">
                            {payment.refunds.length === 0 ? (
                              <span className="text-xs text-[#aaa198]">
                                No refunds
                              </span>
                            ) : (
                              <div className="space-y-2">
                                {payment.refunds.map((refund) => (
                                  <div
                                    key={refund.id}
                                    className="rounded-lg bg-[#faf8f5] p-3"
                                  >
                                    <p className="text-sm font-semibold">
                                      {formatMoney(
                                        refund.amountCents,
                                        refund.currency
                                      )}
                                    </p>

                                    <p className="mt-1 text-[10px] text-[#888078]">
                                      {refund.status}
                                    </p>

                                    {refund.reason && (
                                      <p className="mt-1 max-w-[160px] text-[10px] text-[#888078]">
                                        {refund.reason}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* MOBILE CARDS */}
              <div className="space-y-4 p-4 lg:hidden">
                {payments.map((payment) => {
                  const customer = payment.bookingGroup;

                  return (
                    <div
                      key={payment.id}
                      className="rounded-lg border border-[#e8e2d9] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#b9854e]">
                            {customer.referenceNumber}
                          </p>

                          <p className="mt-2 text-sm font-semibold">
                            {customer.customerFirstName}{" "}
                            {customer.customerLastName}
                          </p>

                          <p className="mt-1 break-all text-xs text-[#888078]">
                            {customer.customerEmail}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${statusClass(
                            payment.status
                          )}`}
                        >
                          {statusLabel(payment.status)}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#eee9e2] pt-4">
                        <div>
                          <p className="text-[10px] uppercase text-[#999087]">
                            Amount
                          </p>

                          <p className="mt-1 font-semibold">
                            {formatMoney(
                              payment.amountCents,
                              payment.currency
                            )}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] uppercase text-[#999087]">
                            Method
                          </p>

                          <p className="mt-1 font-semibold">
                            {payment.method}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] uppercase text-[#999087]">
                            Created
                          </p>

                          <p className="mt-1 text-xs">
                            {formatDate(payment.createdAt)}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] uppercase text-[#999087]">
                            Refunds
                          </p>

                          <p className="mt-1 text-xs">
                            {payment.refunds.length}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* FOOTER NOTE */}
        <div className="mt-6 rounded-lg border border-[#e5dfd6] bg-white/70 p-4">
          <p className="text-xs leading-6 text-[#888078]">
            Payment records are retrieved directly from the database.
            Stripe transaction identifiers and refund records are displayed
            for administrative review. Refund processing is not performed
            from this page.
          </p>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  description,
  accent = "default",
}: {
  label: string;
  value: number;
  description: string;
  accent?: "default" | "green" | "gold" | "purple";
}) {
  const accentClasses = {
    default: "text-[#171717]",
    green: "text-emerald-700",
    gold: "text-[#b9854e]",
    purple: "text-purple-700",
  };

  return (
    <div className="rounded-xl border border-[#e5dfd6] bg-white p-5 shadow-sm">
      <p className="text-xs font-medium text-[#888078]">
        {label}
      </p>

      <p
        className={`mt-3 text-3xl font-semibold tracking-tight ${accentClasses[accent]}`}
      >
        {value.toLocaleString("en-CA")}
      </p>

      <p className="mt-2 text-[10px] text-[#aaa198]">
        {description}
      </p>
    </div>
  );
}