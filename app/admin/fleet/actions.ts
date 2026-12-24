
"use server";

import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";
import { revalidatePath } from "next/cache";

async function requireAdmin() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    throw new Error("Unauthorized");
  }
}

function readText(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function readInteger(formData: FormData, key: string) {
  const value = Number(readText(formData, key));

  if (!Number.isSafeInteger(value)) {
    throw new Error(`Invalid ${key}`);
  }

  return value;
}

export async function createVehicle(formData: FormData) {
  await requireAdmin();

  const brand = readText(formData, "brand");
  const model = readText(formData, "model");
  const licensePlate = readText(formData, "licensePlate").toUpperCase();
  const color = readText(formData, "color");
  const year = readInteger(formData, "year");
  const passengerCapacity = readInteger(formData, "passengerCapacity");
  const luggageCapacity = readInteger(formData, "luggageCapacity");
  const categoryId = readText(formData, "categoryId");
  const priceCents = Math.round(Number(readText(formData, "price")) * 100);

  if (!brand || !model || !licensePlate || !categoryId) {
    throw new Error("Please complete all required fields.");
  }

  if (
    year < 1990 ||
    year > new Date().getFullYear() + 1 ||
    passengerCapacity < 1 ||
    luggageCapacity < 0 ||
    !Number.isSafeInteger(priceCents) ||
    priceCents < 0
  ) {
    throw new Error("Please enter valid vehicle details and price.");
  }

  const category = await prisma.vehicleCategory.findUnique({
    where: { id: categoryId },
  });

  if (!category || !category.isActive) {
    throw new Error("Selected category is not active.");
  }

  await prisma.$transaction(async (tx) => {
    const vehicle = await tx.vehicle.create({
      data: {
        brand,
        model,
        year,
        licensePlate,
        color: color || null,
        passengerCapacity,
        luggageCapacity,
        categoryId,
        status: "ACTIVE",
      },
    });

    await tx.pricingRule.create({
      data: {
        name: `${brand} ${model} - Per KM`,
        type: "PER_KILOMETER",
        vehicleId: vehicle.id,
        vehicleCategoryId: categoryId,
        amountCents: priceCents,
        currency: "CAD",
        isActive: true,
      },
    });
  });

  revalidatePath("/admin/fleet");
  revalidatePath("/fleet");
}

export async function updateVehicleStatus(formData: FormData) {
  await requireAdmin();

  const id = readText(formData, "vehicleId");
  const status = readText(formData, "status");

  if (!id || !["ACTIVE", "INACTIVE", "MAINTENANCE"].includes(status)) {
    throw new Error("Invalid vehicle status.");
  }

  await prisma.vehicle.update({
    where: { id },
    data: {
      status: status as "ACTIVE" | "INACTIVE" | "MAINTENANCE",
    },
  });

  revalidatePath("/admin/fleet");
  revalidatePath("/fleet");
}
