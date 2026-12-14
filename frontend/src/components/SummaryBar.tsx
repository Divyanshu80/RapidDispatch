'use client';

import { Ambulance, Booking, DailySummary } from '@/types/dispatch';

interface SummaryBarProps {
  readonly ambulances: readonly Ambulance[];
  readonly bookings: readonly Booking[];
  readonly dailySummary: DailySummary | null;
  readonly lastUpdated: Date | null;
  readonly isPolling: boolean;
  readonly onTogglePolling: () => void;
  readonly onRefresh: () => void;
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return `${mins}m ${rem}s`;
}

function computeHeaderMetrics(
  ambulances: readonly Ambulance[],
  bookings: readonly Booking[]
) {
  const availableAls = ambulances.filter(
    (a) => a.status === 'available' && a.type === 'ALS'
  ).length;
  const availableBls = ambulances.filter(
    (a) => a.status === 'available' && a.type === 'BLS'
  ).length;
  const activeCount = bookings.filter(
    (b) => b.status !== 'completed' && b.status !== 'cancelled'
  ).length;
  const criticalActiveCount = bookings.filter(
    (b) =>
      b.priority === 'critical' &&
      b.status !== 'completed' &&
      b.status !== 'cancelled'
  ).length;

  return {
    availableAls,
    availableBls,
    activeCount,
    criticalActiveCount
  };
}

export function SummaryBar({
  ambulances,
  bookings,
  dailySummary,
  lastUpdated,
  isPolling,
  onTogglePolling,
  onRefresh
}: SummaryBarProps) {
  const {
    availableAls,
    availableBls,
    activeCount,
    criticalActiveCount
  } = computeHeaderMetrics(ambulances, bookings);

  return (
    <header className="border-b border-red-800 bg-gradient-to-r from-red-700 via-red-600 to-rose-700 text-white shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sm font-extrabold text-red-700 shadow-xs">
              R+
            </span>
            <h1 className="text-xl font-bold tracking-tight text-white">
              RapidDispatch
            </h1>
            <span className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-medium text-white">
              RED.Health · Hyderabad
            </span>
          </div>
          <p className="mt-1 text-xs text-red-100">
            Emergency Ambulance Dispatch &amp; Live Trip Tracking
            {lastUpdated
              ? ` · Updated ${lastUpdated.toLocaleTimeString()}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-lg border border-white/20 bg-white/15 px-3 py-1.5 text-xs text-white backdrop-blur-xs">
            <span className="text-red-100">Active Trips: </span>
            <span className="font-semibold text-white">{activeCount}</span>
            {criticalActiveCount > 0 && (
              <span className="ml-1.5 rounded bg-white px-1.5 py-0.5 font-bold text-red-700">
                {criticalActiveCount} critical
              </span>
            )}
          </div>

          <div className="rounded-lg border border-white/20 bg-white/15 px-3 py-1.5 text-xs text-white backdrop-blur-xs">
            <span className="text-red-100">Free Fleet: </span>
            <span className="font-semibold text-white">
              {availableAls} ALS
            </span>
            <span className="mx-1 text-red-200">|</span>
            <span className="font-semibold text-white">
              {availableBls} BLS
            </span>
          </div>

          <div className="rounded-lg border border-white/20 bg-white/15 px-3 py-1.5 text-xs text-white backdrop-blur-xs">
            <span className="text-red-100">Today Avg Pickup: </span>
            <span className="font-semibold text-white">
              {formatDuration(
                dailySummary?.avgSecondsRequestedToAtPickup ?? null
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={onTogglePolling}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              isPolling
                ? 'border-white/30 bg-white/20 text-white hover:bg-white/30'
                : 'border-red-300/40 bg-red-900/40 text-red-100 hover:bg-red-900/60'
            }`}
          >
            {isPolling ? '● Live Poll (3s)' : '○ Poll Paused'}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-red-700 shadow-xs transition hover:bg-red-50"
          >
            Refresh
          </button>
        </div>
      </div>
    </header>
  );
}
