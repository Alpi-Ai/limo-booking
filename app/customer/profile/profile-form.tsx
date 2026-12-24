"use client";

import { useActionState } from "react";
import { updateCustomerProfile } from "./actions";

type CustomerProfile = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  companyName: string;
  billingAddress: string;
};

const initialState: {
  success?: string;
  error?: string;
} = {};

export default function ProfileForm({
  customer,
}: {
  customer: CustomerProfile;
}) {
  const [state, formAction, pending] = useActionState(
    updateCustomerProfile,
    initialState
  );

  const inputClass =
    "mt-2 w-full rounded-xl border border-[#e5ded7] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#b9854b]";

  return (
    <form action={formAction} className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Personal Information</h2>
        <p className="mt-1 text-sm text-gray-500">
          Keep your contact details up to date.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium">
          First Name
          <input
            name="firstName"
            defaultValue={customer.firstName}
            required
            maxLength={80}
            className={inputClass}
          />
        </label>

        <label className="text-sm font-medium">
          Last Name
          <input
            name="lastName"
            defaultValue={customer.lastName}
            required
            maxLength={80}
            className={inputClass}
          />
        </label>
      </div>

      <label className="block text-sm font-medium">
        Email Address
        <input
          value={customer.email}
          readOnly
          className={`${inputClass} bg-gray-50 text-gray-500`}
        />
      </label>

      <label className="block text-sm font-medium">
        Phone Number
        <input
          name="phone"
          type="tel"
          defaultValue={customer.phone}
          required
          maxLength={30}
          className={inputClass}
        />
      </label>

      <label className="block text-sm font-medium">
        Company Name
        <input
          name="companyName"
          defaultValue={customer.companyName}
          maxLength={150}
          className={inputClass}
        />
      </label>

      <label className="block text-sm font-medium">
        Billing Address
        <textarea
          name="billingAddress"
          defaultValue={customer.billingAddress}
          maxLength={300}
          rows={3}
          className={inputClass}
        />
      </label>

      {state.error && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {state.error}
        </p>
      )}

      {state.success && (
        <p className="rounded-xl bg-green-50 p-3 text-sm text-green-700">
          {state.success}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-[#111] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#333] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Saving..." : "Save Changes"}
      </button>
    </form>
  );
}