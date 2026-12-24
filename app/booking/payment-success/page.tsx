"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

type PaymentStatus = "PROCESSING" | "CONFIRMED" | "FAILED";

type PaymentStatusResponse = {
  status?: PaymentStatus;
  bookingReference?: string;
  totalCents?: number;
  currency?: string;
  error?: string;
};

function PaymentSuccessContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id");

  const [status, setStatus] = useState<PaymentStatus>("PROCESSING");
  const [bookingReference, setBookingReference] = useState("");
  const [totalCents, setTotalCents] = useState<number | null>(null);
  const [message, setMessage] = useState(
    "Your payment is being verified. Please wait..."
  );

  useEffect(() => {
    if (!sessionId || !sessionId.startsWith("cs_")) {
      setStatus("FAILED");
      setMessage(
        "We could not verify this payment session. Please contact our team."
      );
      return;
    }

    let active = true;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const maxAttempts = 30;
    const pollInterval = 2000;

    async function checkPayment() {
      if (!active) return;

      attempts += 1;

      try {
        const response = await fetch(
          `/api/booking/payment-status?session_id=${encodeURIComponent(sessionId!)}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );

        const result =
          (await response.json()) as PaymentStatusResponse;

        if (!active) return;

        if (result.status === "CONFIRMED") {
          setStatus("CONFIRMED");
          setBookingReference(result.bookingReference || "");
          setTotalCents(
            typeof result.totalCents === "number"
              ? result.totalCents
              : null
          );
          setMessage(
            "Your payment has been verified and your reservation is confirmed."
          );
          return;
        }

        if (result.status === "FAILED") {
          setStatus("FAILED");
          setMessage(
            result.error ||
              "Your payment could not be completed. Please contact our team if you believe this is an error."
          );
          return;
        }

        if (attempts >= maxAttempts) {
          setStatus("PROCESSING");
          setMessage(
            "Your payment is still being verified. Please refresh this page in a moment or contact our team if the status does not update."
          );
          return;
        }

        setMessage("Your payment is being verified. Please wait...");
        timer = setTimeout(checkPayment, pollInterval);
      } catch {
        if (!active) return;

        if (attempts >= maxAttempts) {
          setMessage(
            "We are having trouble checking your payment. Please refresh this page in a moment."
          );
          return;
        }

        timer = setTimeout(checkPayment, pollInterval);
      }
    }

    void checkPayment();

    return () => {
      active = false;

      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [sessionId]);

  const isConfirmed = status === "CONFIRMED";
  const isFailed = status === "FAILED";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f2ed] px-5">
      <div className="w-full max-w-lg rounded-2xl bg-[#111111] p-10 text-center text-white shadow-xl">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full text-3xl ${
            isConfirmed
              ? "bg-green-500/15 text-green-400"
              : isFailed
                ? "bg-red-500/15 text-red-400"
                : "bg-[#e3ae70]/15 text-[#e3ae70]"
          }`}
        >
          {isConfirmed ? "✓" : isFailed ? "!" : "…"}
        </div>

        <h1
          className={`mt-6 text-3xl font-semibold ${
            isFailed ? "text-red-400" : "text-[#e3ae70]"
          }`}
        >
          {isConfirmed
            ? "Reservation Confirmed"
            : isFailed
              ? "Payment Not Completed"
              : "Verifying Payment"}
        </h1>

        <p className="mt-4 text-sm leading-6 text-white/70">
          {message}
        </p>

        {isConfirmed && bookingReference && (
          <div className="mt-7 rounded-xl border border-white/10 bg-white/5 p-5">
            <p className="text-xs uppercase tracking-widest text-[#e3ae70]">
              Booking Reference
            </p>

            <p className="mt-2 text-xl font-semibold">
              {bookingReference}
            </p>

            {totalCents !== null && (
              <p className="mt-3 text-sm text-white/70">
                Total paid:{" "}
                {(totalCents / 100).toLocaleString("en-CA", {
                  style: "currency",
                  currency: "CAD",
                })}
              </p>
            )}
          </div>
        )}

        {status === "PROCESSING" && (
          <div className="mt-7 flex justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/20 border-t-[#e3ae70]" />
          </div>
        )}

        <div className="mt-8 flex flex-col items-center gap-3">
          {isFailed && (
            <Link
              href="/booking/review"
              className="inline-block rounded-full bg-[#e3ae70] px-7 py-3 font-semibold text-black"
            >
              Return to Booking
            </Link>
          )}

          <Link
            href="/"
            className="inline-block rounded-full border border-white/20 px-7 py-3 font-semibold text-white transition hover:bg-white/10"
          >
            Return Home
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f7f2ed] px-5">
          <div className="w-full max-w-lg rounded-2xl bg-[#111111] p-10 text-center text-white shadow-xl">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-white/20 border-t-[#e3ae70]" />
            <h1 className="mt-6 text-2xl font-semibold text-[#e3ae70]">
              Verifying Payment
            </h1>
            <p className="mt-4 text-sm text-white/70">
              Please wait while we load your payment status.
            </p>
          </div>
        </main>
      }
    >
      <PaymentSuccessContent />
    </Suspense>
  );
}