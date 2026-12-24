import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

function getStripe() {
  if (!stripeSecretKey) {
    throw new Error("STRIPE_SECRET_KEY is missing.");
  }

  return new Stripe(stripeSecretKey);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const bookingGroupId = String(body.bookingGroupId || "");
    const bookingId = String(body.bookingId || "");

    if (!bookingGroupId || !bookingId) {
      return NextResponse.json(
        { error: "Booking information is missing." },
        { status: 400 }
      );
    }

    const group = await prisma.bookingGroup.findUnique({
      where: { id: bookingGroupId },
      include: {
        bookings: {
          where: { id: bookingId },
        },
      },
    });

    if (!group || group.bookings.length !== 1) {
      return NextResponse.json(
        { error: "Reservation not found." },
        { status: 404 }
      );
    }

    if (
      group.currency !== "CAD" ||
      !Number.isInteger(group.totalCents) ||
      group.totalCents <= 0
    ) {
      return NextResponse.json(
        { error: "Invalid reservation amount." },
        { status: 400 }
      );
    }

    const booking = group.bookings[0];

    if (booking.status !== "PENDING_PAYMENT") {
      return NextResponse.json(
        { error: "This reservation is not awaiting payment." },
        { status: 409 }
      );
    }

    const stripe = getStripe();

    // Reuse an existing open Stripe session if possible.
    const existingPayment = await prisma.payment.findFirst({
      where: {
        bookingGroupId,
        status: "PENDING",
        stripeCheckoutSessionId: { not: null },
      },
      orderBy: { createdAt: "desc" },
    });

    if (existingPayment?.stripeCheckoutSessionId) {
      const existingSession = await stripe.checkout.sessions.retrieve(
        existingPayment.stripeCheckoutSessionId
      );

      if (existingSession.status === "open" && existingSession.url) {
        return NextResponse.json({
          success: true,
          checkoutUrl: existingSession.url,
        });
      }
    }

    const payment = await prisma.payment.create({
      data: {
        bookingGroupId,
        method: "STRIPE",
        status: "PENDING",
        amountCents: group.totalCents,
        currency: "CAD",
      },
    });

    const origin = new URL(req.url).origin;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: group.customerEmail,
      client_reference_id: group.referenceNumber,
      metadata: {
        paymentId: payment.id,
        bookingGroupId,
        bookingId,
        bookingReference: group.referenceNumber,
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "cad",
            unit_amount: group.totalCents,
            product_data: {
              name: `Toronto Rio Limo Reservation ${group.referenceNumber}`,
              description: "Private chauffeur booking",
            },
          },
        },
      ],
      success_url:
        `${origin}/booking/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:
        `${origin}/booking/payment-cancelled?booking=${encodeURIComponent(group.referenceNumber)}`,
    });

    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        stripeCheckoutSessionId: session.id,
      },
    });

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL.");
    }

    return NextResponse.json({
      success: true,
      checkoutUrl: session.url,
    });
  } catch (error) {
    console.error("Stripe checkout error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to start payment.",
      },
      { status: 500 }
    );
  }
}