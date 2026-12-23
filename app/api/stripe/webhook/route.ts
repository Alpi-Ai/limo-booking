import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!secretKey || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook configuration is missing." },
      { status: 500 }
    );
  }

  const stripe = new Stripe(secretKey);

  const signature = req.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json(
      { error: "Missing Stripe signature." },
      { status: 400 }
    );
  }

  let event: Stripe.Event;

  try {
    const rawBody = await req.text();

    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret
    );
  } catch (error) {
    console.error("Stripe signature verification failed:", error);

    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 400 }
    );
  }

  try {
    const existingEvent = await prisma.stripeWebhookEvent.findUnique({
      where: { stripeEventId: event.id },
    });

    if (existingEvent?.status === "PROCESSED") {
      return NextResponse.json({ received: true, duplicate: true });
    }

    await prisma.stripeWebhookEvent.upsert({
      where: { stripeEventId: event.id },
      create: {
        stripeEventId: event.id,
        eventType: event.type,
        status: "RECEIVED",
        payload: JSON.parse(JSON.stringify(event)),
      },
      update: {
        status: "RECEIVED",
        errorMessage: null,
      },
    });

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;

      if (session.payment_status !== "paid") {
        return NextResponse.json({ received: true });
      }

      const paymentId = session.metadata?.paymentId;
      const bookingGroupId = session.metadata?.bookingGroupId;
      const bookingId = session.metadata?.bookingId;

      if (!paymentId || !bookingGroupId || !bookingId) {
        throw new Error("Stripe session metadata is incomplete.");
      }

      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
      });

      if (!payment || payment.bookingGroupId !== bookingGroupId) {
        throw new Error("Payment record could not be verified.");
      }

      if (
        payment.amountCents !== session.amount_total ||
        payment.currency.toLowerCase() !== session.currency
      ) {
        throw new Error("Stripe payment amount or currency mismatch.");
      }

      await prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: "SUCCEEDED",
            stripeCheckoutSessionId: session.id,
            stripePaymentIntentId:
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : undefined,
            paidAt: new Date(),
          },
        });

        await tx.booking.updateMany({
          where: {
            id: bookingId,
            bookingGroupId,
            status: "PENDING_PAYMENT",
          },
          data: {
            status: "CONFIRMED",
          },
        });

        await tx.stripeWebhookEvent.update({
          where: { stripeEventId: event.id },
          data: {
            status: "PROCESSED",
            processedAt: new Date(),
            errorMessage: null,
          },
        });
      });
    } else if (
      event.type === "checkout.session.async_payment_failed" ||
      event.type === "checkout.session.expired"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      const paymentId = session.metadata?.paymentId;

      if (paymentId) {
        await prisma.payment.updateMany({
          where: {
            id: paymentId,
            status: "PENDING",
          },
          data: {
            status:
              event.type === "checkout.session.expired"
                ? "CANCELLED"
                : "FAILED",
          },
        });
      }

      await prisma.stripeWebhookEvent.update({
        where: { stripeEventId: event.id },
        data: {
          status: "PROCESSED",
          processedAt: new Date(),
        },
      });
    } else {
      await prisma.stripeWebhookEvent.update({
        where: { stripeEventId: event.id },
        data: {
          status: "PROCESSED",
          processedAt: new Date(),
        },
      });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing error:", error);

    await prisma.stripeWebhookEvent.update({
      where: { stripeEventId: event.id },
      data: {
        status: "FAILED",
        errorMessage:
          error instanceof Error ? error.message : "Webhook processing failed.",
      },
    });

    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}