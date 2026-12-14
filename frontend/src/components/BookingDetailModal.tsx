'use client';

import { MouseEvent } from 'react';
import { BookingDetail } from '@/types/dispatch';

interface BookingDetailModalProps {
  readonly booking: BookingDetail | null;
  readonly loading: boolean;
  readonly onClose: () => void;
}

function stopModalPropagation(e: MouseEvent<HTMLDivElement>): void {
  e.stopPropagation();
}

export function BookingDetailModal({
  booking,
  loading,
  onClose
}: BookingDetailModalProps) {
  if (!booking && !loading) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-red-950/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-red-200 bg-white shadow-xl"
        onClick={stopModalPropagation}
      >
        <div className="flex items-center justify-between bg-red-600 px-5 py-3.5 text-white">
          <h3 className="text-base font-semibold">Booking Status History</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/25"
          >
            Close
          </button>
        </div>

        <div className="p-5">
          {loading || !booking ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Loading booking details...
            </p>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-red-100 bg-rose-50/50 p-3 text-xs text-slate-700">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-900">
                    {booking.patientName} ({booking.phone})
                  </span>
                  <span className="font-bold uppercase text-red-600">
                    {booking.priority}
                  </span>
                </div>
                <p className="mt-1">Hospital: {booking.destinationHospital}</p>
                <p className="mt-0.5 text-slate-500">
                  Pickup: {booking.pickupLat.toFixed(4)},{' '}
                  {booking.pickupLng.toFixed(4)}
                </p>
                {booking.assignedAmbulance && (
                  <p className="mt-1 font-medium text-red-900">
                    Ambulance: {booking.assignedAmbulance.vehicleNumber} (
                    {booking.assignedAmbulance.type})
                    {booking.etaMinutes !== null
                      ? ` · ETA ${booking.etaMinutes} min`
                      : ''}
                  </p>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-red-800">
                  Status Timeline
                </h4>
                <ol className="space-y-2">
                  {booking.statusHistory.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between rounded-lg border border-red-100 px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-2 font-semibold capitalize text-slate-800">
                        <span className="h-2 w-2 rounded-full bg-red-600" />
                        {entry.status.replace('_', ' ')}
                      </span>
                      <span className="text-slate-500">
                        {new Date(entry.changedAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
