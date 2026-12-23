import Link from "next/link";

export default function PaymentSuccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f2ed] px-5">
      <div className="w-full max-w-lg rounded-2xl bg-[#111111] p-10 text-center text-white">
        <h1 className="text-3xl font-semibold text-[#e3ae70]">
          Payment Received
        </h1>

        <p className="mt-4 text-sm leading-6 text-white/70">
          Thank you. Your payment is being verified and your reservation
          will be confirmed once Stripe notifies our server.
        </p>

        <Link
          href="/"
          className="mt-8 inline-block rounded-full bg-[#e3ae70] px-7 py-3 font-semibold text-black"
        >
          Return Home
        </Link>
      </div>
    </main>
  );
}