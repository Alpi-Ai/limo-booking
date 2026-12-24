import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { auth } from "../../auth";
import { prisma } from "../../lib/prisma";
import DriverSidebar from "./components/driver-sidebar";

export default async function DriverLayout({
  children,
}: {
  children: ReactNode;
}) {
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
      status: true,
    },
  });

  if (!driver || driver.status !== "ACTIVE") {
    redirect("/login");
  }

  return (
    <div className="flex min-h-screen bg-[#f7f2ed]">
      <DriverSidebar />

      <div className="min-w-0 flex-1">
        {children}
      </div>
    </div>
  );
}