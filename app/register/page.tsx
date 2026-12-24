import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { registerCustomer } from "./actions";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ error?: string }>;
};

const errors: Record<string, string> = {
  missing: "Please complete all required fields.",
  password:
    "Password must contain uppercase, lowercase, number and special character.",
  mismatch: "Passwords do not match.",
  invalid: "Please enter valid registration information.",
  exists: "An account with this email already exists.",
};

const inputClass =
  "mt-2 w-full rounded-lg border border-white/15 bg-[#f3f6fb] px-4 py-3 text-sm text-[#111] outline-none transition focus:border-[#e3ae70] focus:ring-2 focus:ring-[#e3ae70]/20";

export default async function RegisterPage({ searchParams }: Props) {
  const session = await auth();

  if (session?.user) {
    if (session.user.role === "CUSTOMER") redirect("/customer");
    if (session.user.role === "ADMIN") redirect("/admin");
    if (session.user.role === "DRIVER") redirect("/driver");
  }

  const params = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f2ed] px-5 py-8">
      <section className="w-full max-w-2xl">

        {/* Brand */}
        <div className="mb-7 text-center">
          <p className="text-sm tracking-[0.28em] text-[#111]">
            TORONTO <span className="text-[#e3ae70]">RIO</span>
          </p>

          <p className="mt-2 text-[9px] font-semibold tracking-[0.32em] text-[#99918a]">
            PREMIUM CHAUFFEUR SERVICE
          </p>
        </div>

        {/* Registration Card */}
        <div className="rounded-2xl bg-[#111] px-7 py-7 shadow-2xl sm:px-10 sm:py-8">

          <div className="text-center">
            <p className="text-[10px] font-bold tracking-[0.25em] text-[#e3ae70]">
              SECURE REGISTRATION
            </p>

            <h1 className="mt-3 text-2xl font-semibold text-white sm:text-3xl">
              Create Your Account
            </h1>

            <p className="mt-2 text-sm text-[#b5b5b5]">
              Join us and manage your Toronto Rio journeys.
            </p>
          </div>

          {params.error && (
            <div className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
              {errors[params.error] ?? "Unable to create your account."}
            </div>
          )}

          <form action={registerCustomer} className="mt-7 space-y-4">

            {/* First Name / Last Name */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-white">
                First Name
                <input
                  name="firstName"
                  required
                  maxLength={80}
                  autoComplete="given-name"
                  className={inputClass}
                />
              </label>

              <label className="block text-sm font-medium text-white">
                Last Name
                <input
                  name="lastName"
                  required
                  maxLength={80}
                  autoComplete="family-name"
                  className={inputClass}
                />
              </label>
            </div>

            {/* Email / Phone */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-white">
                Email Address
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  className={inputClass}
                />
              </label>

              <label className="block text-sm font-medium text-white">
                Phone Number
                <input
                  name="phone"
                  type="tel"
                  required
                  maxLength={30}
                  autoComplete="tel"
                  className={inputClass}
                />
              </label>
            </div>

            {/* Password / Confirm Password */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-white">
                Password
                <input
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  className={inputClass}
                />
              </label>

              <label className="block text-sm font-medium text-white">
                Confirm Password
                <input
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  className={inputClass}
                />
              </label>
            </div>

            {/* Password Requirements */}
            <div className="rounded-lg border border-white/10 bg-white/5 px-4 py-3">
              <p className="mb-2 text-xs font-semibold text-[#e3ae70]">
                Password requirements
              </p>

              <div className="grid grid-cols-1 gap-1 text-xs text-[#b5b5b5] sm:grid-cols-2">
                <p>• At least 8 characters</p>
                <p>• One uppercase letter (A–Z)</p>
                <p>• One lowercase letter (a–z)</p>
                <p>• One number (0–9)</p>
                <p>• One special character (!@#$% etc.)</p>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              className="w-full rounded-full bg-[#eab174] px-5 py-3.5 text-sm font-semibold text-[#111] transition hover:bg-[#f3c18e]"
            >
              Create Account
            </button>
          </form>

          {/* Login Link */}
          <p className="mt-5 text-center text-sm text-[#b5b5b5]">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-[#e3ae70] transition hover:text-white"
            >
              Sign In
            </Link>
          </p>

          {/* Back to Website */}
          <div className="mt-5 border-t border-white/10 pt-4 text-center">
            <Link
              href="/"
              className="text-sm text-[#b5b5b5] transition hover:text-[#e3ae70]"
            >
              ← Back to website
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}