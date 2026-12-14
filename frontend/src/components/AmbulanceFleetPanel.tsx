'use client';

import { Ambulance } from '@/types/dispatch';

interface AmbulanceFleetPanelProps {
  readonly ambulances: readonly Ambulance[];
}

function countAvailableAmbulances(ambulances: readonly Ambulance[]): number {
  return ambulances.filter((a) => a.status === 'available').length;
}

export function AmbulanceFleetPanel({ ambulances }: AmbulanceFleetPanelProps) {
  const availableCount = countAvailableAmbulances(ambulances);

  return (
    <section className="overflow-hidden rounded-xl border border-red-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-red-100 bg-red-50/80 px-4 py-3">
        <h2 className="text-sm font-semibold text-red-950">
          Hyderabad Fleet
        </h2>
        <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
          {availableCount}/{ambulances.length} free
        </span>
      </div>

      <div className="max-h-96 space-y-2 overflow-y-auto p-4 pr-3">
        {ambulances.map((amb) => {
          const isAvailable = amb.status === 'available';
          return (
            <div
              key={amb.id}
              className="flex items-center justify-between rounded-lg border border-red-100 px-3 py-2 text-xs hover:border-red-200"
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-900">
                    {amb.vehicleNumber}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      amb.type === 'ALS'
                        ? 'bg-red-600 text-white'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {amb.type}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {amb.latitude.toFixed(4)}, {amb.longitude.toFixed(4)}
                </p>
              </div>

              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  isAvailable
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {amb.status}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
