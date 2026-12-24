"use server";

import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { redirect } from "next/navigation";

export async function registerCustomer(formData: FormData) {
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!firstName || !lastName || !email || !phone || !password) {
    redirect("/register?error=missing");
  }

  if (
    firstName.length > 80 ||
    lastName.length > 80 ||
    email.length > 254 ||
    phone.length > 30 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    redirect("/register?error=invalid");
  }

  // Password security validation
  const strongPassword =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

  if (!strongPassword.test(password)) {
    redirect("/register?error=password");
  }

  if (password !== confirmPassword) {
    redirect("/register?error=mismatch");
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    redirect("/register?error=exists");
  }

  const passwordHash = await hashPassword(password);

  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          role: "CUSTOMER",
          isActive: true,
        },
      });

      await tx.customer.create({
        data: {
          firstName,
          lastName,
          email,
          phone,
          type: "INDIVIDUAL",
          userId: user.id,
        },
      });
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      redirect("/register?error=exists");
    }

    throw error;
  }

  redirect("/login?registered=1");
}