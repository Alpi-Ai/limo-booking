"use server";

import { auth } from "../../../../auth";
import { prisma } from "../../../../lib/prisma";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const STATUS_FLOW: Record<string, string> = {
  DRIVER_ASSIGNED: "DRIVER_EN_ROUTE",
  DRIVER_EN_ROUTE: "DRIVER_ARRIVED",
  DRIVER_ARRIVED: "IN_PROGRESS",
  IN_PROGRESS: "COMPLETED",
};

const STATUS_LABELS: Record<string, string> = {
  DRIVER_EN_ROUTE: "En Route",
  DRIVER_ARRIVED: "Arrived",
  IN_PROGRESS: "Trip Started",
  COMPLETED: "Trip Completed",
};

export async function updateTripStatus(
  assignmentId: string,
  formData: FormData
) {
  const session = await auth();

  if (!session?.user || session.user.role !== "DRIVER") {
    throw new Error("Unauthorized.");
  }

  const requestedStatus = String(
    formData.get("status") ?? ""
  );

  const driver = await prisma.driver.findUnique({
    where: {
      userId: session.user.id,
    },
    select: {
      id: true,
      status: true,
      user: {
        select: {
          isActive: true,
        },
      },
    },
  });

  if (
    !driver ||
    driver.status !== "ACTIVE" ||
    !driver.user.isActive
  ) {
    throw new Error("Driver account is inactive.");
  }

  const currentAssignment =
    await prisma.bookingAssignment.findFirst({
      where: {
        id: assignmentId,
        driverId: driver.id,
        unassignedAt: null,
      },
      include: {
        booking: true,
      },
    });

  if (!currentAssignment) {
    throw new Error("This trip is not assigned to you.");
  }

  const currentStatus = currentAssignment.booking.status;
  const expectedNextStatus = STATUS_FLOW[currentStatus];

  if (
    !expectedNextStatus ||
    requestedStatus !== expectedNextStatus
  ) {
    throw new Error("Invalid trip status transition.");
  }

  await prisma.$transaction(async (tx) => {
    const updateResult = await tx.booking.updateMany({
      where: {
        id: currentAssignment.bookingId,
        status: currentStatus,
        assignments: {
          some: {
            id: assignmentId,
            driverId: driver.id,
            unassignedAt: null,
          },
        },
      },
      data: {
        status: requestedStatus as
          | "DRIVER_EN_ROUTE"
          | "DRIVER_ARRIVED"
          | "IN_PROGRESS"
          | "COMPLETED",

        ...(requestedStatus === "COMPLETED"
          ? { actualDropoffAt: new Date() }
          : {}),
      },
    });

    if (updateResult.count !== 1) {
      throw new Error(
        "Trip status changed. Please refresh and try again."
      );
    }

    await tx.bookingEvent.create({
      data: {
        bookingId: currentAssignment.bookingId,
        actorUserId: session.user.id,
        eventType: `DRIVER_${requestedStatus}`,
        description: `Driver updated trip status to ${
          STATUS_LABELS[requestedStatus]
        }.`,
      },
    });
  });

  revalidatePath("/driver");
  revalidatePath("/driver/trips");
  revalidatePath(`/driver/trips/${assignmentId}`);

  redirect(`/driver/trips/${assignmentId}`);
}