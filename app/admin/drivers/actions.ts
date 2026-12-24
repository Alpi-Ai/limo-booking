"use server";

import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";
import { hashPassword } from "../../../lib/auth/password";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const driverSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(7).max(30),
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((v) => v.toLowerCase()),
  password: z.string().min(12).max(128),
});

async function requireAdmin() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    throw new Error("Unauthorized");
  }

  const admin = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      role: true,
      isActive: true,
    },
  });

  if (!admin || admin.role !== "ADMIN" || !admin.isActive) {
    throw new Error("Unauthorized");
  }
}

export async function createDriver(formData: FormData) {
  await requireAdmin();

  const parsed = driverSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    throw new Error("Please check the driver information.");
  }

  const { firstName, lastName, phone, email, password } = parsed.data;
  const passwordHash = await hashPassword(password);

  await prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new Error("This email address is already registered.");
    }

    await tx.user.create({
      data: {
        email,
        passwordHash,
        role: "DRIVER",
        isActive: true,
        driver: {
          create: {
            firstName,
            lastName,
            phone,
            status: "ACTIVE",
          },
        },
      },
    });
  });

  revalidatePath("/admin/drivers");
  revalidatePath("/admin");
}

export async function updateDriverStatus(formData: FormData) {
  await requireAdmin();

  const driverId = String(formData.get("driverId") ?? "");
  const status = String(formData.get("status") ?? "");

  if (
    !driverId ||
    !["ACTIVE", "INACTIVE", "ON_LEAVE"].includes(status)
  ) {
    throw new Error("Invalid driver status.");
  }

  await prisma.$transaction(async (tx) => {
    const driver = await tx.driver.update({
      where: { id: driverId },
      data: {
        status: status as "ACTIVE" | "INACTIVE" | "ON_LEAVE",
      },
      select: {
        userId: true,
      },
    });

    await tx.user.update({
      where: { id: driver.userId },
      data: {
        isActive: status === "ACTIVE",
      },
    });
  });

  revalidatePath("/admin/drivers");
  revalidatePath("/admin");
}