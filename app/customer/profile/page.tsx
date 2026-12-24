import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";
import ProfileForm from  "./profile-form";

export const dynamic = "force-dynamic";

export default async function CustomerProfilePage() {
  const session = await auth();

  if (!session?.user) redirect("/login");
  if (session.user.role !== "CUSTOMER") redirect("/");

  const customer = await prisma.customer.findUnique({
    where: { userId: session.user.id },
  });

  if (!customer) redirect("/customer");

  return (
    <main className="min-h-screen bg-[#f7f2ed] px-5 py-8 text-[#171717] sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/customer"
          className="text-sm font-semibold text-[#a36e32] hover:underline"
        >
          ← Dashboard
        </Link>

        <header className="mt-7">
          <p className="text-xs font-bold tracking-[0.25em] text-[#b9854b]">
            CUSTOMER PORTAL
          </p>
          <h1 className="mt-3 text-3xl font-semibold">My Profile</h1>
          <p className="mt-2 text-sm text-gray-500">
            Manage your personal and billing information.
          </p>
        </header>

        <section className="mt-8 rounded-2xl border border-[#e8ddd4] bg-white p-6 shadow-sm sm:p-8">
          <ProfileForm
            customer={{
              firstName: customer.firstName,
              lastName: customer.lastName,
              email: customer.email,
              phone: customer.phone,
              companyName: customer.companyName ?? "",
              billingAddress: customer.billingAddress ?? "",
            }}
          />
        </section>

        <div className="mt-5 rounded-xl border border-[#e8ddd4] bg-white p-5 text-sm text-gray-500">
          Your login email is currently read-only. To change your account email,
          please contact customer support.
        </div>
      </div>
    </main>
  );
}