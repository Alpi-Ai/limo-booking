"use client";

import { useState, type FormEvent } from "react";
import { signIn, getSession } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const registered = searchParams.get("registered") === "1";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });

      if (!result || result.error) {
        setError("Email or password is incorrect.");
        return;
      }

      const session = await getSession();
      const role = session?.user?.role;

      if (role === "ADMIN") {
        router.replace("/admin");
      } else if (role === "DRIVER") {
        router.replace("/driver");
      } else if (role === "CUSTOMER") {
        router.replace("/customer");
      } else {
        setError("Your account does not have an authorized role.");
        return;
      }

      router.refresh();
    } catch {
      setError("An error occurred while signing in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f2ed] px-5 py-12">
      <div className="w-full max-w-md">
        <div className="mb-7 text-center">
          <Link
            href="/"
            className="text-xl font-bold tracking-[0.2em] text-[#171717]"
          >
            TORONTO <span className="text-[#c59655]">RIO</span>
          </Link>

          <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[#8b8177]">
            Premium Chauffeur Service
          </p>
        </div>

        <section className="rounded-2xl border border-[#292929] bg-[#111111] p-7 shadow-[0_20px_55px_rgba(0,0,0,0.16)] sm:p-9">
          <div className="mb-8 text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#e3ae70]">
              Secure Access
            </p>

            <h1 className="mt-3 text-3xl font-semibold text-white">
              Welcome Back
            </h1>

            <p className="mt-3 text-sm leading-6 text-[#a7a7a7]">
              Sign in to access your Toronto Rio account.
            </p>
          </div>

          {registered && (
            <p className="mb-5 rounded-lg border border-green-800 bg-green-950/50 px-4 py-3 text-sm text-green-300">
              Your account has been created successfully. You can now sign in.
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-white"
              >
                Email Address
              </label>

              <input
                id="email"
                type="email"
                autoComplete="username"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Enter your email"
                className="h-12 w-full rounded-lg border border-[#414141] bg-[#242424] px-4 text-sm text-white outline-none transition placeholder:text-[#858585] focus:border-[#e3ae70] focus:ring-1 focus:ring-[#e3ae70]"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium text-white"
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                className="h-12 w-full rounded-lg border border-[#414141] bg-[#242424] px-4 text-sm text-white outline-none transition placeholder:text-[#858585] focus:border-[#e3ae70] focus:ring-1 focus:ring-[#e3ae70]"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-900 bg-red-950/60 px-4 py-3 text-sm text-red-300"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="h-12 w-full rounded-full bg-[#e3ae70] px-5 text-sm font-semibold text-[#171717] transition hover:bg-[#c58b48] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-[#b5b5b5]">
            Don't have an account?{" "}
            <Link
              href="/register"
              className="font-semibold text-[#e3ae70] transition hover:text-white"
            >
              Create Account
            </Link>
          </div>

          <div className="mt-7 border-t border-white/10 pt-5 text-center">
            <Link
              href="/"
              className="text-sm text-[#b5b5b5] transition hover:text-[#e3ae70]"
            >
              ← Back to website
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}