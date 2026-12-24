"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ActionResult = {
  success: boolean;
  message: string;
};

function result(success: boolean, message: string): ActionResult {
  return { success, message };
}

async function requireAdmin() {
  const session = await auth();

  if (!session?.user?.id || session.user.role !== "ADMIN") {
    throw new Error("You are not authorized to perform this action.");
  }

  const admin = await prisma.user.findFirst({
    where: {
      id: session.user.id,
      role: "ADMIN",
      isActive: true,
    },
    select: { id: true },
  });

  if (!admin) {
    throw new Error("Your administrator account is inactive.");
  }

  return admin;
}

function getTorontoDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const values: Record<string, string> = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = part.value;
    }
  }

  const weekdays: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  return {
    dayOfWeek: weekdays[values.weekday],
    minute: Number(values.hour) * 60 + Number(values.minute),
  };
}

function getBookingInterval(
  pickupDateTime: Date,
  estimatedDropoffAt: Date | null,
  estimatedDurationMinutes: number | null,
  bufferMinutes: number
) {
  let dropoff: Date;

  if (estimatedDropoffAt) {
    dropoff = estimatedDropoffAt;
  } else if (
    estimatedDurationMinutes &&
    Number.isFinite(estimatedDurationMinutes) &&
    estimatedDurationMinutes > 0
  ) {
    dropoff = new Date(
      pickupDateTime.getTime() + estimatedDurationMinutes * 60_000
    );
  } else {
    throw new Error(
      "This booking has no estimated journey duration. Please update its journey information before assigning a driver."
    );
  }

  if (dropoff <= pickupDateTime) {
    throw new Error("The booking has an invalid journey duration.");
  }

  return {
    reservedFrom: new Date(
      pickupDateTime.getTime() - bufferMinutes * 60_000
    ),
    reservedUntil: new Date(
      dropoff.getTime() + bufferMinutes * 60_000
    ),
  };
}

async function checkDriverSchedule(
  tx: Parameters<
    Parameters<typeof prisma.$transaction>[0]
  >[0],
  driverId: string,
  reservedFrom: Date,
  reservedUntil: Date
) {
  const schedules = await tx.driverSchedule.findMany({
    where: {
      driverId,
      isActive: true,
    },
  });

  // No schedule records means the driver has no configured
  // working-hour restriction yet.
  if (schedules.length === 0) {
    return;
  }

  const start = getTorontoDateParts(reservedFrom);
  const end = getTorontoDateParts(reservedUntil);

  // This first version requires the full reservation interval
  // to fit inside one configured working shift.
  if (start.dayOfWeek !== end.dayOfWeek) {
    throw new Error(
      "The reservation crosses into another day. The driver's configured shift does not cover the full reservation."
    );
  }

  const today = new Date(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Toronto",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(reservedFrom)
  );

  const validSchedule = schedules.some((schedule) => {
    if (schedule.dayOfWeek !== start.dayOfWeek) {
      return false;
    }

    if (
      schedule.effectiveFrom &&
      today < schedule.effectiveFrom
    ) {
      return false;
    }

    if (
      schedule.effectiveTo &&
      today > schedule.effectiveTo
    ) {
      return false;
    }

    return (
      start.minute >= schedule.startMinute &&
      end.minute <= schedule.endMinute
    );
  });

  if (!validSchedule) {
    throw new Error(
      "The selected driver is outside their configured working hours."
    );
  }
}

export async function assignBooking(
  formData: FormData
): Promise<ActionResult> {
  try {
    const admin = await requireAdmin();

    const bookingId = String(formData.get("bookingId") ?? "").trim();
    const driverId = String(formData.get("driverId") ?? "").trim();
    const vehicleId = String(formData.get("vehicleId") ?? "").trim();

    if (
      !UUID_REGEX.test(bookingId) ||
      !UUID_REGEX.test(driverId) ||
      !UUID_REGEX.test(vehicleId)
    ) {
      return result(false, "Invalid booking, driver or vehicle.");
    }

    await prisma.$transaction(
      async (tx) => {
        const booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: {
            bookingGroup: {
              include: {
                payments: {
                  where: {
                    status: "SUCCEEDED",
                  },
                  select: { id: true },
                  take: 1,
                },
              },
            },
            assignments: {
              where: { unassignedAt: null },
            },
          },
        });

        if (!booking) {
          throw new Error("Reservation not found.");
        }

        if (
          booking.status !== "CONFIRMED" &&
          booking.status !== "DRIVER_ASSIGNED"
        ) {
          throw new Error(
            "Only confirmed reservations can be assigned."
          );
        }

        if (booking.bookingGroup.payments.length === 0) {
          throw new Error(
            "Payment has not been confirmed. This reservation cannot be dispatched."
          );
        }

        const settings = await tx.companySettings.findUnique({
          where: { singletonKey: "default" },
          select: { preparationBufferMinutes: true },
        });

        const bufferMinutes =
          settings?.preparationBufferMinutes ?? 20;

        const { reservedFrom, reservedUntil } =
          getBookingInterval(
            booking.pickupDateTime,
            booking.estimatedDropoffAt,
            booking.estimatedDurationMinutes,
            bufferMinutes
          );

        const [driver, vehicle] = await Promise.all([
          tx.driver.findUnique({
            where: { id: driverId },
            include: {
              user: {
                select: {
                  isActive: true,
                },
              },
            },
          }),

          tx.vehicle.findUnique({
            where: { id: vehicleId },
            include: {
              category: true,
            },
          }),
        ]);

        if (
          !driver ||
          driver.status !== "ACTIVE" ||
          !driver.user.isActive
        ) {
          throw new Error(
            "The selected driver is not active or cannot log in."
          );
        }

        if (!vehicle || vehicle.status !== "ACTIVE") {
          throw new Error(
            "The selected vehicle is not active."
          );
        }

        if (
          vehicle.passengerCapacity !== null &&
          vehicle.passengerCapacity < booking.passengerCount
        ) {
          throw new Error(
            "The selected vehicle does not have enough passenger capacity."
          );
        }

        if (
          vehicle.luggageCapacity !== null &&
          vehicle.luggageCapacity < booking.luggageCount
        ) {
          throw new Error(
            "The selected vehicle does not have enough luggage capacity."
          );
        }

        const currentAssignment = booking.assignments[0];

        // Check driver and vehicle reservation conflicts.
        const conflictingAssignments =
          await tx.bookingAssignment.findMany({
            where: {
              bookingId: { not: booking.id },
              unassignedAt: null,
              OR: [
                { driverId },
                { vehicleId },
              ],
              reservedFrom: { lt: reservedUntil },
              reservedUntil: { gt: reservedFrom },
            },
            include: {
              booking: {
                select: {
                  id: true,
                  status: true,
                },
              },
            },
          });

        if (
          conflictingAssignments.some(
            (assignment) => assignment.driverId === driverId
          )
        ) {
          throw new Error(
            "This driver already has another reservation during this time."
          );
        }

        if (
          conflictingAssignments.some(
            (assignment) => assignment.vehicleId === vehicleId
          )
        ) {
          throw new Error(
            "This vehicle is already reserved during this time."
          );
        }

        // Check driver time off.
        const driverTimeOff = await tx.driverTimeOff.findFirst({
          where: {
            driverId,
            isActive: true,
            startAt: { lt: reservedUntil },
            endAt: { gt: reservedFrom },
          },
        });

        if (driverTimeOff) {
          throw new Error(
            "The selected driver is on approved time off during this reservation."
          );
        }

        // Check vehicle maintenance, repair and other blocks.
        const vehicleBlock = await tx.vehicleBlock.findFirst({
          where: {
            vehicleId,
            isActive: true,
            startAt: { lt: reservedUntil },
            endAt: { gt: reservedFrom },
          },
        });

        if (vehicleBlock) {
          throw new Error(
            "The selected vehicle is blocked for maintenance or another reason during this reservation."
          );
        }

        // Respect configured driver working hours.
        await checkDriverSchedule(
          tx,
          driverId,
          reservedFrom,
          reservedUntil
        );

        // Keep assignment history instead of overwriting it.
        if (currentAssignment) {
          await tx.bookingAssignment.update({
            where: { id: currentAssignment.id },
            data: {
              unassignedAt: new Date(),
            },
          });
        }

        await tx.bookingAssignment.create({
          data: {
            bookingId: booking.id,
            driverId,
            vehicleId,
            assignedByUserId: admin.id,
            reservedFrom,
            reservedUntil,
          },
        });

        await tx.booking.update({
          where: { id: booking.id },
          data: {
            status: "DRIVER_ASSIGNED",
          },
        });

        await tx.bookingEvent.create({
          data: {
            bookingId: booking.id,
            actorUserId: admin.id,
            eventType: currentAssignment
              ? "ASSIGNMENT_CHANGED"
              : "DRIVER_ASSIGNED",
            description: currentAssignment
              ? `Assignment changed to ${driver.firstName} ${driver.lastName} with vehicle ${vehicle.brand} ${vehicle.model} (${vehicle.licensePlate}).`
              : `Assigned driver ${driver.firstName} ${driver.lastName} and vehicle ${vehicle.brand} ${vehicle.model} (${vehicle.licensePlate}).`,
          },
        });
      },
      {
        isolationLevel: "Serializable",
        maxWait: 5_000,
        timeout: 15_000,
      }
    );

    revalidatePath("/admin/dispatch");
    revalidatePath("/admin/bookings");
    revalidatePath("/driver");

    return result(
      true,
      "Driver and vehicle successfully assigned."
    );
  } catch (error) {
    console.error("ASSIGN_BOOKING_ERROR:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Unable to assign this reservation.";

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return result(
        false,
        "Another dispatch operation happened at the same time. Please refresh and try again."
      );
    }

    return result(false, message);
  }
}

export async function unassignBooking(
  formData: FormData
): Promise<ActionResult> {
  try {
    const admin = await requireAdmin();

    const bookingId = String(formData.get("bookingId") ?? "").trim();

    if (!UUID_REGEX.test(bookingId)) {
      return result(false, "Invalid reservation.");
    }

    await prisma.$transaction(
      async (tx) => {
        const booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: {
            assignments: {
              where: { unassignedAt: null },
              include: {
                driver: true,
                vehicle: true,
              },
            },
          },
        });

        if (!booking) {
          throw new Error("Reservation not found.");
        }

        if (booking.status !== "DRIVER_ASSIGNED") {
          throw new Error(
            "This reservation does not have an active driver assignment."
          );
        }

        const assignment = booking.assignments[0];

        if (!assignment) {
          throw new Error(
            "No active assignment was found for this reservation."
          );
        }

        await tx.bookingAssignment.update({
          where: { id: assignment.id },
          data: {
            unassignedAt: new Date(),
          },
        });

        await tx.booking.update({
          where: { id: booking.id },
          data: {
            status: "CONFIRMED",
          },
        });

        await tx.bookingEvent.create({
          data: {
            bookingId: booking.id,
            actorUserId: admin.id,
            eventType: "DRIVER_UNASSIGNED",
            description:
              `Removed driver ${assignment.driver.firstName} ${assignment.driver.lastName} and vehicle ${assignment.vehicle.brand} ${assignment.vehicle.model} from this reservation.`,
          },
        });
      },
      {
        isolationLevel: "Serializable",
        maxWait: 5_000,
        timeout: 15_000,
      }
    );

    revalidatePath("/admin/dispatch");
    revalidatePath("/admin/bookings");
    revalidatePath("/driver");

    return result(
      true,
      "Assignment successfully removed."
    );
  } catch (error) {
    console.error("UNASSIGN_BOOKING_ERROR:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Unable to remove this assignment.";

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return result(
        false,
        "Another dispatch operation happened at the same time. Please refresh and try again."
      );
    }

    return result(false, message);
  }
}