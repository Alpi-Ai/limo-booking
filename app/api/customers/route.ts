import { NextRequest, NextResponse } from "next/server";
import { prisma } from "../../../lib/prisma";
import { customerSchema } from "../../../lib/validations/customer";

export async function POST(request: NextRequest) {
  try {
      let body: unknown;

try {
  body = await request.json();
} catch {
  return NextResponse.json(
    { error: "Invalid JSON request body." },
    { status: 400 }
  );
}

    // Validate incoming customer data
    const validation = customerSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Validation failed.",
          details: validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Create customer in PostgreSQL
    const customer = await prisma.customer.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        type: data.type,
        companyName: data.companyName || null,
        billingAddress: data.billingAddress || null,
      },
    });

    return NextResponse.json(
      {
        message: "Customer created successfully.",
        customer,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Customer creation failed:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}


