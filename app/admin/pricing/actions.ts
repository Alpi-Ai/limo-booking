"use server";

import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";
import { revalidatePath } from "next/cache";

const PRICING_TYPES = [
  "BASE_FARE",
  "PER_KILOMETER",
  "MINIMUM_FARE",
  "DEADHEAD_PER_KILOMETER",
  "WAITING_PER_MINUTE",
] as const;

const EXTRA_TYPES = ["FIXED", "PER_UNIT"] as const;

async function requireAdmin() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    throw new Error("Unauthorized.");
  }

  const admin = await prisma.user.findFirst({
    where: {
      id: session.user.id,
      role: "ADMIN",
      isActive: true,
    },
    select: {
      id: true,
    },
  });

  if (!admin) {
    throw new Error("Admin access is required.");
  }

  return admin;
}

function readText(formData: FormData, key: string) {
  const value = formData.get(key);

  return typeof value === "string" ? value.trim() : "";
}

function readPrice(formData: FormData, key: string) {
  const value = Number(readText(formData, key));

  if (
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1000000
  ) {
    throw new Error("Please enter a valid price.");
  }

  const cents = Math.round(value * 100);

  if (!Number.isSafeInteger(cents)) {
    throw new Error("Invalid price amount.");
  }

  return cents;
}

function refreshPricing() {
  revalidatePath("/admin/pricing");
  revalidatePath("/admin/fleet");
  revalidatePath("/fleet");
}

export async function createPricingRule(formData: FormData) {
  await requireAdmin();

  const name = readText(formData, "name");
  const type = readText(formData, "type");
  const categoryId = readText(formData, "categoryId");
  const vehicleId = readText(formData, "vehicleId");
  const amountCents = readPrice(formData, "amount");

  if (!name || name.length > 120) {
    throw new Error("Please enter a valid pricing rule name.");
  }

  if (!PRICING_TYPES.includes(type as (typeof PRICING_TYPES)[number])) {
    throw new Error("Invalid pricing rule type.");
  }

  if (Boolean(categoryId) === Boolean(vehicleId)) {
    throw new Error("Select either a vehicle category or a vehicle.");
  }

  if (categoryId) {
    const category = await prisma.vehicleCategory.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });

    if (!category) {
      throw new Error("Vehicle category not found.");
    }
  }

  if (vehicleId) {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
      select: { id: true },
    });

    if (!vehicle) {
      throw new Error("Vehicle not found.");
    }
  }

  const settings = await prisma.companySettings.findUnique({
    where: { singletonKey: "default" },
    select: { currency: true },
  });

  if (!settings) {
    throw new Error("Company settings are missing.");
  }

  await prisma.pricingRule.create({
    data: {
      name,
      type: type as (typeof PRICING_TYPES)[number],
      vehicleCategoryId: categoryId || null,
      vehicleId: vehicleId || null,
      amountCents,
      currency: settings.currency,
      isActive: true,
    },
  });

  refreshPricing();
}

export async function updatePricingRule(formData: FormData) {
  await requireAdmin();

  const id = readText(formData, "id");
  const name = readText(formData, "name");
  const amountCents = readPrice(formData, "amount");

  if (!id || !name || name.length > 120) {
    throw new Error("Invalid pricing rule information.");
  }

  const existing = await prisma.pricingRule.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new Error("Pricing rule not found.");
  }

  await prisma.pricingRule.update({
    where: { id },
    data: {
      name,
      amountCents,
    },
  });

  refreshPricing();
}

export async function togglePricingRule(formData: FormData) {
  await requireAdmin();

  const id = readText(formData, "id");

  if (!id) {
    throw new Error("Pricing rule ID is required.");
  }

  const rule = await prisma.pricingRule.findUnique({
    where: { id },
    select: {
      id: true,
      isActive: true,
    },
  });

  if (!rule) {
    throw new Error("Pricing rule not found.");
  }

  await prisma.pricingRule.update({
    where: { id },
    data: {
      isActive: !rule.isActive,
    },
  });

  refreshPricing();
}

export async function createExtraService(formData: FormData) {
  await requireAdmin();

  const name = readText(formData, "name");
  const description = readText(formData, "description");
  const pricingType = readText(formData, "pricingType");
  const amountCents = readPrice(formData, "amount");
  const maxQuantity = Number(readText(formData, "maxQuantity") || "1");

  if (!name || name.length > 120) {
    throw new Error("Please enter a valid service name.");
  }

  if (
    !EXTRA_TYPES.includes(
      pricingType as (typeof EXTRA_TYPES)[number],
    )
  ) {
    throw new Error("Invalid service pricing type.");
  }

  if (
    !Number.isInteger(maxQuantity) ||
    maxQuantity < 1 ||
    maxQuantity > 100
  ) {
    throw new Error("Maximum quantity must be between 1 and 100.");
  }

  const settings = await prisma.companySettings.findUnique({
    where: { singletonKey: "default" },
    select: { currency: true },
  });

  if (!settings) {
    throw new Error("Company settings are missing.");
  }

  await prisma.extraService.create({
    data: {
      name,
      description: description || null,
      pricingType: pricingType as (typeof EXTRA_TYPES)[number],
      priceCents: amountCents,
      currency: settings.currency,
      maxQuantity,
      isActive: true,
    },
  });

  refreshPricing();
}

export async function updateExtraService(formData: FormData) {
  await requireAdmin();

  const id = readText(formData, "id");
  const name = readText(formData, "name");
  const description = readText(formData, "description");
  const amountCents = readPrice(formData, "amount");

  const maxQuantity = Number(readText(formData, "maxQuantity"));

  if (!id || !name || name.length > 120) {
    throw new Error("Invalid service information.");
  }

  if (
    !Number.isInteger(maxQuantity) ||
    maxQuantity < 1 ||
    maxQuantity > 100
  ) {
    throw new Error("Maximum quantity must be between 1 and 100.");
  }

  const existing = await prisma.extraService.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new Error("Extra service not found.");
  }

  await prisma.extraService.update({
    where: { id },
    data: {
      name,
      description: description || null,
      priceCents: amountCents,
      maxQuantity,
    },
  });

  refreshPricing();
}

export async function toggleExtraService(formData: FormData) {
  await requireAdmin();

  const id = readText(formData, "id");

  if (!id) {
    throw new Error("Service ID is required.");
  }

  const service = await prisma.extraService.findUnique({
    where: { id },
    select: {
      id: true,
      isActive: true,
    },
  });

  if (!service) {
    throw new Error("Extra service not found.");
  }

  await prisma.extraService.update({
    where: { id },
    data: {
      isActive: !service.isActive,
    },
  });

  refreshPricing();
}