import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

export default async function DriverProfilePage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  if (session.user.role !== "DRIVER") {
    redirect("/");
  }

  const driver = await prisma.driver.findUnique({
    where: {
      userId: session.user.id,
    },
    select: {
      firstName: true,
      lastName: true,
      phone: true,
      status: true,
    },
  });

  if (!driver || driver.status !== "ACTIVE") {
    redirect("/login");
  }

  return (
    <main className="min-h-screen bg-[#f7f2ed] px-5 py-10">
      <div className="mx-auto max-w-4xl">
        <p className="text-xs font-bold tracking-[0.25em] text-[#b9854b]">
          DRIVER WORKSPACE
        </p>

        <h1 className="mt-3 text-3xl font-semibold text-[#111111]">
          My Profile
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          View your personal and driver account information.
        </p>

        <section className="mt-8 overflow-hidden rounded-2xl border border-[#e8ddd4] bg-white shadow-sm">
          <div className="bg-[#111111] px-6 py-7 text-white">
            <p className="text-xs font-bold tracking-[0.2em] text-[#e3ae70]">
              TORONTO RIO
            </p>

            <h2 className="mt-3 text-2xl font-semibold">
              {driver.firstName} {driver.lastName}
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Professional Driver
            </p>
          </div>

          <div className="grid gap-6 p-6 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                First Name
              </p>
              <p className="mt-2 font-medium text-[#111111]">
                {driver.firstName}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Last Name
              </p>
              <p className="mt-2 font-medium text-[#111111]">
                {driver.lastName}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Email Address
              </p>
              <p className="mt-2 font-medium text-[#111111]">
                {session.user.email ?? "Not available"}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Phone Number
              </p>
              <p className="mt-2 font-medium text-[#111111]">
                {driver.phone || "Not provided"}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Account Status
              </p>

              <span className="mt-2 inline-flex rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                {driver.status}
              </span>
            </div>
          </div>

          <div className="border-t border-[#eee5de] bg-[#faf8f5] px-6 py-4">
            <p className="text-xs text-gray-500">
              For changes to your personal information, please contact the
              Toronto Rio administration team.
            </p>
          </div>
        </section>

        <a
          href="/driver"
          className="mt-6 inline-flex rounded-lg bg-[#111111] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#333333]"
        >
          ← Back to Dashboard
        </a>
      </div>
    </main>
  );
}