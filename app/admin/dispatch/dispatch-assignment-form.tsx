"use client";

import { useState, useTransition } from "react";
import type { FormEvent } from "react";
import {
  assignBooking,
  unassignBooking,
} from "./actions";

type Option = {
  id: string;
  label: string;
  detail?: string;
};

type Props = {
  bookingId: string;
  drivers: Option[];
  vehicles: Option[];
  currentDriverId?: string;
  currentVehicleId?: string;
  isAssigned: boolean;
};

type ActionResult = {
  success: boolean;
  message: string;
};

export default function DispatchAssignmentForm({
  bookingId,
  drivers,
  vehicles,
  currentDriverId,
  currentVehicleId,
  isAssigned,
}: Props) {
  const [assignState, setAssignState] = useState<ActionResult>({
    success: false,
    message: "",
  });

  const [unassignState, setUnassignState] = useState<ActionResult>({
    success: false,
    message: "",
  });

  const [assignPending, startAssignTransition] = useTransition();
  const [unassignPending, startUnassignTransition] = useTransition();

  function handleAssign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);

    setAssignState({ success: false, message: "" });

    startAssignTransition(async () => {
      try {
        const result = await assignBooking(formData);
        setAssignState(result);
      } catch {
        setAssignState({
          success: false,
          message: "An unexpected error occurred while assigning.",
        });
      }
    });
  }

  function handleUnassign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);

    setUnassignState({ success: false, message: "" });

    startUnassignTransition(async () => {
      try {
        const result = await unassignBooking(formData);
        setUnassignState(result);
      } catch {
        setUnassignState({
          success: false,
          message: "An unexpected error occurred while removing assignment.",
        });
      }
    });
  }

  return (
    <div className="mt-4 rounded-xl border border-[#e8ded4] bg-[#fcfaf8] p-4">
      <div className="mb-4">
        <h4 className="text-sm font-semibold">
          {isAssigned ? "Change Assignment" : "Assign Driver & Vehicle"}
        </h4>

        <p className="mt-1 text-xs text-[#888078]">
          Select an available driver and vehicle for this reservation.
        </p>
      </div>

      <form
        onSubmit={handleAssign}
        className="grid gap-3 md:grid-cols-2"
      >
        <input type="hidden" name="bookingId" value={bookingId} />

        <div>
          <label
            htmlFor={`driver-${bookingId}`}
            className="mb-2 block text-xs font-semibold text-[#77716b]"
          >
            Driver
          </label>

          <select
            id={`driver-${bookingId}`}
            name="driverId"
            required
            defaultValue={currentDriverId ?? ""}
            className="w-full rounded-lg border border-[#ded5cc] bg-white px-3 py-3 text-sm outline-none focus:border-[#c58b48]"
          >
            <option value="" disabled>
              Select a driver
            </option>

            {drivers.map((driver) => (
              <option key={driver.id} value={driver.id}>
                {driver.label}
                {driver.detail ? ` — ${driver.detail}` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`vehicle-${bookingId}`}
            className="mb-2 block text-xs font-semibold text-[#77716b]"
          >
            Vehicle
          </label>

          <select
            id={`vehicle-${bookingId}`}
            name="vehicleId"
            required
            defaultValue={currentVehicleId ?? ""}
            className="w-full rounded-lg border border-[#ded5cc] bg-white px-3 py-3 text-sm outline-none focus:border-[#c58b48]"
          >
            <option value="" disabled>
              Select a vehicle
            </option>

            {vehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.label}
                {vehicle.detail ? ` — ${vehicle.detail}` : ""}
              </option>
            ))}
          </select>
        </div>

        {assignState.message && (
          <div
            className={`rounded-lg p-3 text-sm md:col-span-2 ${
              assignState.success
                ? "bg-green-50 text-green-700"
                : "bg-red-50 text-red-700"
            }`}
          >
            {assignState.message}
          </div>
        )}

        <div className="flex flex-wrap gap-2 md:col-span-2">
          <button
            type="submit"
            disabled={
              assignPending ||
              drivers.length === 0 ||
              vehicles.length === 0
            }
            className="rounded-lg bg-[#171717] px-5 py-3 text-xs font-semibold text-[#e3ae70] transition hover:bg-[#333] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {assignPending
              ? "Saving..."
              : isAssigned
                ? "Update Assignment"
                : "Confirm Assignment"}
          </button>
        </div>

        {drivers.length === 0 && (
          <p className="text-xs text-red-600 md:col-span-2">
            No active drivers are available.
          </p>
        )}

        {vehicles.length === 0 && (
          <p className="text-xs text-red-600 md:col-span-2">
            No active vehicles are available.
          </p>
        )}
      </form>

      {isAssigned && (
        <form
          onSubmit={handleUnassign}
          className="mt-3 border-t border-[#e8ded4] pt-3"
        >
          <input type="hidden" name="bookingId" value={bookingId} />

          {unassignState.message && (
            <p
              className={`mb-3 text-sm ${
                unassignState.success
                  ? "text-green-700"
                  : "text-red-700"
              }`}
            >
              {unassignState.message}
            </p>
          )}

          <button
            type="submit"
            disabled={unassignPending}
            className="rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
          >
            {unassignPending ? "Removing..." : "Remove Assignment"}
          </button>
        </form>
      )}
    </div>
  );
}