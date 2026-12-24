
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const sessionId = req.nextUrl.searchParams.get("session_id");

    if (!sessionId || !sessionId.startsWith("cs_")) {
      return NextResponse.json(
        { error: "Invalid Checkout session." },
        { status: 400 }
      );
    }

    const payment = await prisma.payment.findUnique({
      where: {
        stripeCheckoutSessionId: sessionId,
      },
      include: {
        bookingGroup: {
          include: {
            bookings: {
              select: {
                id: true,
                status: true,
                pickupDateTime: true,
              },
            },
          },
        },
      },
    });

    if (!payment) {
      return NextResponse.json(
        {
          status: "PROCESSING",
          message: "Your payment is being verified.",
        },
        {
          status: 202,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const bookingGroup = payment.bookingGroup;
    const booking = bookingGroup.bookings[0];

    if (!booking) {
      return NextResponse.json(
        { error: "Booking record could not be found." },
        { status: 404 }
      );
    }

    const responseHeaders = {
      "Cache-Control": "no-store",
    };

    if (payment.status === "SUCCEEDED") {
      return NextResponse.json(
        {
          status: "CONFIRMED",
          paymentStatus: payment.status,
          bookingStatus: booking.status,
          bookingReference: bookingGroup.referenceNumber,
          totalCents: payment.amountCents,
          currency: payment.currency,
          pickupDateTime: booking.pickupDateTime,
        },
        { headers: responseHeaders }
      );
    }

    if (
      payment.status === "FAILED" ||
      payment.status === "CANCELLED"
    ) {
      return NextResponse.json(
        {
          status: "FAILED",
          paymentStatus: payment.status,
          bookingStatus: booking.status,
          bookingReference: bookingGroup.referenceNumber,
        },
        { headers: responseHeaders }
      );
    }

    return NextResponse.json(
      {
        status: "PROCESSING",
        paymentStatus: payment.status,
        bookingStatus: booking.status,
        bookingReference: bookingGroup.referenceNumber,
      },
      {
        status: 202,
        headers: responseHeaders,
      }
    );
  } catch (error) {
    console.error("Payment status lookup failed:", error);

    return NextResponse.json(
      { error: "Unable to verify payment status." },
      { status: 500 }
    );
  }
}
