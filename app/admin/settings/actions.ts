"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

async function requireAdmin() {
  const session = await auth();

  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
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
    redirect("/login");
  }
}

function readInteger(
  formData: FormData,
  field: string,
  min: number,
  max: number
) {
  const value = Number(formData.get(field));

  if (
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new Error(`Invalid value for ${field}.`);
  }

  return value;
}

function readDecimal(
  formData: FormData,
  field: string,
  min: number,
  max: number
) {
  const value = Number(formData.get(field));

  if (
    !Number.isFinite(value) ||
    value < min ||
    value > max
  ) {
    throw new Error(`Invalid value for ${field}.`);
  }

  return value;
}

function readString(
  formData: FormData,
  field: string,
  maxLength: number
) {
  const value = String(formData.get(field) ?? "").trim();

  if (!value || value.length > maxLength) {
    throw new Error(`Invalid value for ${field}.`);
  }

  return value;
}

export async function saveCompanySettings(formData: FormData) {
  await requireAdmin();

  const companyName = readString(
    formData,
    "companyName",
    120
  );

  const currency = readString(
    formData,
    "currency",
    3
  ).toUpperCase();

  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error("Invalid currency code.");
  }

  const timeZone = readString(
    formData,
    "timeZone",
    80
  );

  try {
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
    }).format(new Date());
  } catch {
    throw new Error("Invalid time zone.");
  }

  const taxRatePercent = readDecimal(
    formData,
    "taxRatePercent",
    0,
    100
  );

  const maximumAdvanceBookingDays = readInteger(
    formData,
    "maximumAdvanceBookingDays",
    1,
    730
  );

  const minimumLeadTimeMinutes = readInteger(
    formData,
    "minimumLeadTimeMinutes",
    0,
    10080
  );

  const preparationBufferMinutes = readInteger(
    formData,
    "preparationBufferMinutes",
    0,
    1440
  );

  const longDistanceWarningKm = readDecimal(
    formData,
    "longDistanceWarningKm",
    1,
    10000
  );

  const freeDeadheadDistanceKm = readDecimal(
    formData,
    "freeDeadheadDistanceKm",
    0,
    10000
  );

  const deadheadRateCentsPerKm = Math.round(
    readDecimal(
      formData,
      "deadheadRate",
      0,
      100000
    ) * 100
  );

  const freeWaitingMinutes = readInteger(
    formData,
    "freeWaitingMinutes",
    0,
    1440
  );

  const waitingRateCentsPerMinute = Math.round(
    readDecimal(
      formData,
      "waitingRate",
      0,
      100000
    ) * 100
  );

  const dynamicLeadTimeEnabled =
    formData.get("dynamicLeadTimeEnabled") === "on";

  await prisma.companySettings.upsert({
    where: {
      singletonKey: "default",
    },

    create: {
      singletonKey: "default",
      companyName,
      currency,
      timeZone,
      taxRateBasisPoints: Math.round(
        taxRatePercent * 100
      ),
      maximumAdvanceBookingDays,
      minimumLeadTimeMinutes,
      preparationBufferMinutes,
      longDistanceWarningKm,
      freeDeadheadDistanceKm,
      deadheadRateCentsPerKm,
      freeWaitingMinutes,
      waitingRateCentsPerMinute,
      dynamicLeadTimeEnabled,
    },

    update: {
      companyName,
      currency,
      timeZone,
      taxRateBasisPoints: Math.round(
        taxRatePercent * 100
      ),
      maximumAdvanceBookingDays,
      minimumLeadTimeMinutes,
      preparationBufferMinutes,
      longDistanceWarningKm,
      freeDeadheadDistanceKm,
      deadheadRateCentsPerKm,
      freeWaitingMinutes,
      waitingRateCentsPerMinute,
      dynamicLeadTimeEnabled,
    },
  });

  revalidatePath("/admin/settings");
  revalidatePath("/admin/reports");
  revalidatePath("/fleet");

  redirect("/admin/settings?saved=1");
}