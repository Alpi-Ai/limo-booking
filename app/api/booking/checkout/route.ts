import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type CheckoutBody = {
  trip: Record<string, string>;
  customer: Record<string, string>;
  vehicle: {
    id: string;
    name: string;
  };
  extras?: {
    id: string;
    quantity: number;
  }[];
};

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function getStripe() {
  const secret = process.env.STRIPE_SECRET_KEY;

  if (!secret) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }

  return new Stripe(secret);
}

function torontoLocalToUtc(date: string, time: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("Invalid pickup date.");
  }

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error("Invalid pickup time.");
  }

  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);

  const desiredUtcMs = Date.UTC(year, month - 1, day, hour, minute);
  let candidateMs = desiredUtcMs;

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  for (let i = 0; i < 4; i++) {
    const parts = formatter.formatToParts(new Date(candidateMs));
    const values: Record<string, string> = {};

    for (const part of parts) {
      if (part.type !== "literal") values[part.type] = part.value;
    }

    const represented = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute)
    );

    const correction = desiredUtcMs - represented;

    if (correction === 0) break;

    candidateMs += correction;
  }

  const result = new Date(candidateMs);
  const parts = formatter.formatToParts(result);
  const values: Record<string, string> = {};

  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }

  const resolved =
    `${values.year}-${values.month}-${values.day} ` +
    `${values.hour}:${values.minute}`;

  if (resolved !== `${date} ${time}`) {
    throw new Error(
      "The selected pickup time is invalid in Toronto due to a daylight-saving time change."
    );
  }

  return result;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CheckoutBody;
    const { trip, customer, vehicle, extras = [] } = body;

    if (
      !trip?.pickup ||
      !trip?.dropoff ||
      !trip?.date ||
      !trip?.time ||
      !vehicle?.id ||
      !customer?.firstName ||
      !customer?.lastName ||
      !customer?.email ||
      !customer?.phone
    ) {
      return jsonError("Required booking information is missing.");
    }

    if (
      trip.pickup.length > 500 ||
      trip.dropoff.length > 500 ||
      customer.email.length > 254
    ) {
      return jsonError("One or more fields exceed the allowed length.");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
      return jsonError("Please provide a valid email address.");
    }

    if (!Array.isArray(extras) || extras.length > 20) {
      return jsonError("Invalid additional services.");
    }

    const extraIds = extras.map((item) => item.id);

    if (new Set(extraIds).size !== extraIds.length) {
      return jsonError("Duplicate additional services are not allowed.");
    }

    for (const extra of extras) {
      if (
        !extra.id ||
        !Number.isInteger(extra.quantity) ||
        extra.quantity < 1 ||
        extra.quantity > 100
      ) {
        return jsonError("Invalid additional service quantity.");
      }
    }

    const pickupDateTime = torontoLocalToUtc(trip.date, trip.time);

    if (pickupDateTime.getTime() <= Date.now()) {
      return jsonError("Pickup date/time must be in the future.");
    }

    // Always calculate the price on the server.
    const quoteResponse = await fetch(
      new URL("/api/booking/quote", req.url),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          vehicleId: vehicle.id,
          pickup: trip.pickup,
          dropoff: trip.dropoff,
          extras,
        }),
      }
    );

    const quote = await quoteResponse.json();

    if (!quoteResponse.ok) {
      return jsonError(
        quote.error || "Unable to calculate booking price.",
        quoteResponse.status
      );
    }

    if (quote.currency !== "CAD" || !quote.breakdown) {
      return jsonError("Invalid server quote.", 502);
    }

    const breakdown = quote.breakdown;

    const totalCents = breakdown.totalCents;
    const subtotalCents = breakdown.subtotalCents;
    const taxCents = breakdown.taxCents;

    if (
      !Number.isSafeInteger(totalCents) ||
      !Number.isSafeInteger(subtotalCents) ||
      !Number.isSafeInteger(taxCents) ||
      totalCents <= 0 ||
      totalCents > 10_000_000
    ) {
      return jsonError("Invalid calculated booking amount.", 502);
    }

    const customerType =
      customer.customerType === "CORPORATE"
        ? "CORPORATE"
        : "INDIVIDUAL";

    const referenceNumber =
      `TRL-${crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;

    /*
     * Save booking and pending payment in one transaction.
     */
    const result = await prisma.$transaction(async (tx) => {
      const existingCustomer = await tx.customer.findFirst({
        where: {
          email: {
            equals: customer.email,
            mode: "insensitive",
          },
        },
        orderBy: { createdAt: "asc" },
      });

      const savedCustomer = existingCustomer
        ? await tx.customer.update({
            where: { id: existingCustomer.id },
            data: {
              firstName: customer.firstName,
              lastName: customer.lastName,
              phone: customer.phone,
              type: customerType,
              companyName: customer.companyName || null,
            },
          })
        : await tx.customer.create({
            data: {
              firstName: customer.firstName,
              lastName: customer.lastName,
              email: customer.email,
              phone: customer.phone,
              type: customerType,
              companyName: customer.companyName || null,
            },
          });

      const group = await tx.bookingGroup.create({
        data: {
          referenceNumber,
          customerId: savedCustomer.id,
          customerFirstName: customer.firstName,
          customerLastName: customer.lastName,
          customerEmail: customer.email,
          customerPhone: customer.phone,
          subtotalCents,
          taxCents,
          totalCents,
          currency: "CAD",
          priceCalculatedAt: new Date(),
          quoteExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
        },
      });

      const booking = await tx.booking.create({
        data: {
          bookingGroupId: group.id,
          status: "PENDING_PAYMENT",
          pickupDateTime,
          estimatedDurationMinutes: quote.durationMinutes,
          distanceMeters: Math.round(quote.distanceKm * 1000),
          passengerCount: Math.max(
            1,
            Math.min(100, Number(trip.passengers) || 1)
          ),
          luggageCount: Math.max(
            0,
            Math.min(100, Number(trip.luggage) || 0)
          ),
          flightNumber: customer.flightNumber || null,
          airline: customer.airline || null,
          airportTerminal: customer.airportTerminal || null,
          specialRequests: customer.specialRequests || null,

          stops: {
            create: [
              {
                type: "PICKUP",
                sequence: 1,
                address: trip.pickup,
              },
              {
                type: "DROPOFF",
                sequence: 2,
                address: trip.dropoff,
              },
            ],
          },

          events: {
            create: {
              eventType: "BOOKING_CREATED",
              description: "Booking created. Awaiting Stripe payment.",
            },
          },
        },
      });

      await tx.bookingPriceItem.create({
        data: {
          bookingId: booking.id,
          type: "DISTANCE",
          description: "Journey fare",
          quantity: 1,
          unitPriceCents: breakdown.journeyFareCents,
          totalPriceCents: breakdown.journeyFareCents,
          currency: "CAD",
        },
      });

      const services = extraIds.length
        ? await tx.extraService.findMany({
            where: {
              id: { in: extraIds },
              isActive: true,
            },
          })
        : [];

      if (services.length !== extras.length) {
        throw new Error("One or more selected extra services are unavailable.");
      }

      let savedExtrasTotal = 0;

      for (const selected of extras) {
        const service = services.find((item) => item.id === selected.id);

        if (!service) {
          throw new Error("Selected extra service was not found.");
        }

        if (service.currency !== "CAD") {
          throw new Error("Extra service must use CAD currency.");
        }

        const quantity =
          service.pricingType === "FIXED"
            ? 1
            : Math.min(selected.quantity, service.maxQuantity);

        if (quantity < 1) {
          throw new Error("Invalid extra service quantity.");
        }

        const lineTotalCents = service.priceCents * quantity;
        savedExtrasTotal += lineTotalCents;

        await tx.bookingExtraService.create({
          data: {
            bookingId: booking.id,
            extraServiceId: service.id,
            quantity,
            serviceNameSnapshot: service.name,
            unitPriceCents: service.priceCents,
            totalPriceCents: lineTotalCents,
            currency: "CAD",
          },
        });

        await tx.bookingPriceItem.create({
          data: {
            bookingId: booking.id,
            type: "EXTRA_SERVICE",
            description: service.name,
            quantity,
            unitPriceCents: service.priceCents,
            totalPriceCents: lineTotalCents,
            currency: "CAD",
          },
        });
      }

      // Ensure persisted extras agree with the quote.
      if (savedExtrasTotal !== breakdown.extrasTotalCents) {
        throw new Error(
          "Extra service prices changed. Please review your booking again."
        );
      }

      await tx.bookingPriceItem.create({
        data: {
          bookingId: booking.id,
          type: "TAX",
          description: `Tax ${(breakdown.taxRateBasisPoints / 100).toFixed(2)}%`,
          quantity: 1,
          unitPriceCents: taxCents,
          totalPriceCents: taxCents,
          currency: "CAD",
        },
      });

      const payment = await tx.payment.create({
        data: {
          bookingGroupId: group.id,
          method: "STRIPE",
          status: "PENDING",
          amountCents: totalCents,
          currency: "CAD",
        },
      });

      return { group, booking, payment };
    });

    /*
     * Create Stripe Checkout session after database transaction.
     */
    const stripe = getStripe();
    const origin = req.nextUrl.origin;

    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",

        customer_email: customer.email,

        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "cad",
              unit_amount: totalCents,
              product_data: {
                name: "Toronto Rio Limo - Chauffeur Booking",
                description: `Booking reference ${result.group.referenceNumber}`,
              },
            },
          },
        ],

        metadata: {
          paymentId: result.payment.id,
          bookingGroupId: result.group.id,
          bookingId: result.booking.id,
          bookingReference: result.group.referenceNumber,
        },

        payment_intent_data: {
          metadata: {
            paymentId: result.payment.id,
            bookingGroupId: result.group.id,
            bookingId: result.booking.id,
          },
        },

        success_url:
          `${origin}/booking/payment-success?session_id={CHECKOUT_SESSION_ID}`,

        cancel_url:
          `${origin}/booking/review?payment=cancelled`,
      },
      {
        idempotencyKey: `toronto-rio-${result.payment.id}`,
      }
    );

    if (!session.url) {
      throw new Error("Stripe did not return a Checkout URL.");
    }

    await prisma.payment.update({
      where: { id: result.payment.id },
      data: {
        stripeCheckoutSessionId: session.id,
      },
    });

    return NextResponse.json(
      {
        success: true,
        stage: "STRIPE_CHECKOUT_CREATED",
        bookingReference: result.group.referenceNumber,
        bookingGroupId: result.group.id,
        bookingId: result.booking.id,
        paymentId: result.payment.id,
        status: "PENDING_PAYMENT",
        currency: "CAD",
        totalCents,
        checkoutUrl: session.url,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Stripe checkout creation failed:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to start checkout.",
      },
      { status: 500 }
    );
  }
}