"use server";

import { auth } from "../../../auth";
import { prisma } from "../../../lib/prisma";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export type ProfileActionState = {
  success?: string;
  error?: string;
};

export async function updateCustomerProfile(
  _previousState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  const session = await auth();

  if (!session?.user || session.user.role !== "CUSTOMER") {
    return { error: "You are not authorized to update this profile." };
  }

  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const billingAddress = String(
    formData.get("billingAddress") ?? ""
  ).trim();
  const companyName = String(formData.get("companyName") ?? "").trim();

  if (!firstName || !lastName || !phone) {
    return { error: "First name, last name and phone are required." };
  }

  if (
    firstName.length > 80 ||
    lastName.length > 80 ||
    phone.length > 30 ||
    billingAddress.length > 300 ||
    companyName.length > 150
  ) {
    return { error: "One or more fields are too long." };
  }

  const customer = await prisma.customer.findUnique({
    where: { userId: session.user.id },
    select: { id: true },
  });

  if (!customer) {
    return { error: "Customer profile not found." };
  }

  await prisma.customer.update({
    where: { id: customer.id },
    data: {
      firstName,
      lastName,
      phone,
      billingAddress: billingAddress || null,
      companyName: companyName || null,
    },
  });

  revalidatePath("/customer");
  revalidatePath("/customer/profile");

  return { success: "Your profile has been updated successfully." };
}