'use client';

import { ChangeEvent, MouseEvent, useCallback } from 'react';
import { Booking, BookingPriority, BookingStatus } from '@/types/dispatch';

interface BookingsBoardProps {
  readonly bookings: readonly Booking[];
  readonly busyBookingId: string | null;
  readonly statusFilter: BookingStatus | 'all';
  readonly priorityFilter: BookingPriority | 'all';
  readonly onStatusFilterChange: (value: BookingStatus | 'all') => void;
  readonly onPriorityFilterChange: (value: BookingPriority | 'all') => void;
  readonly onAssign: (bookingId: string) => Promise<void>;
  readonly onAdvanceStatus: (
    bookingId: string,
    nextStatus: BookingStatus
  ) => Promise<void>;
  readonly onCancel: (bookingId: string) => Promise<void>;
  readonly onSelectBooking: (bookingId: string) => void;
}

const NEXT_STATUS_MAP: Readonly<
  Partial<Record<BookingStatus, { readonly next: BookingStatus; readonly label: string }>>
> = {
  assigned: { next: 'en_route', label: 'Start En Route' },
  en_route: { next: 'at_pickup', label: 'Arrived at Pickup' },
  at_pickup: { next: 'to_hospital', label: 'To Hospital' },
  to_hospital: { next: 'completed', label: 'Complete Trip' }
};

const CANCELLABLE: ReadonlySet<BookingStatus> = new Set<BookingStatus>([
  'requested',
  'assigned',
  'en_route',
  'at_pickup'
]);

const STATUS_BADGE: Readonly<Record<BookingStatus, string>> = {
  requested: 'bg-red-100 text-red-800 border-red-200',
  assigned: 'bg-rose-100 text-rose-800 border-rose-200',
  en_route: 'bg-orange-100 text-orange-800 border-orange-200',
  at_pickup: 'bg-amber-100 text-amber-800 border-amber-200',
  to_hospital: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200',
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  cancelled: 'bg-slate-200 text-slate-700 border-slate-300'
};

const PRIORITY_BADGE: Readonly<Record<BookingPriority, string>> = {
  critical: 'bg-red-600 text-white',
  urgent: 'bg-rose-500 text-white',
  normal: 'bg-slate-700 text-white'
};

const PRIORITY_WEIGHT: Readonly<Record<BookingPriority, number>> = {
  critical: 1,
  urgent: 2,
  normal: 3
};

const STATUS_GROUPS: readonly BookingStatus[] = [
  'requested',
  'assigned',
  'en_route',
  'at_pickup',
  'to_hospital',
  'completed',
  'cancelled'
];

function sortAndFilterBookings(
  bookings: readonly Booking[],
  statusFilter: BookingStatus | 'all',
  priorityFilter: BookingPriority | 'all'
): readonly Booking[] {
  return [...bookings]
    .sort((a, b) => {
      const pDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (pDiff !== 0) return pDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    })
    .filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && b.priority !== priorityFilter) return false;
      return true;
    });
}

function countBookingsByStatus(
  bookings: readonly Booking[]
): Readonly<Record<BookingStatus, number>> {
  return Object.fromEntries(
    STATUS_GROUPS.map((status) => [
      status,
      bookings.filter((b) => b.status === status).length
    ])
  ) as Readonly<Record<BookingStatus, number>>;
}

export function BookingsBoard({
  bookings,
  busyBookingId,
  statusFilter,
  priorityFilter,
  onStatusFilterChange,
  onPriorityFilterChange,
  onAssign,
  onAdvanceStatus,
  onCancel,
  onSelectBooking
}: BookingsBoardProps) {
  const filtered = sortAndFilterBookings(bookings, statusFilter, priorityFilter);
  const counts = countBookingsByStatus(bookings);

  const handleStatusSelectChange = useCallback(
    (e: ChangeEvent<HTMLSelectElement>) => {
      onStatusFilterChange(e.currentTarget.value as BookingStatus | 'all');
    },
    [onStatusFilterChange]
  );

  const handlePrioritySelectChange = useCallback(
    (e: ChangeEvent<HTMLSelectElement>) => {
      onPriorityFilterChange(e.currentTarget.value as BookingPriority | 'all');
    },
    [onPriorityFilterChange]
  );

  const handleStatusPillClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const clickedStatus = e.currentTarget.dataset.status as
        | BookingStatus
        | undefined;
      if (!clickedStatus) {
        return;
      }
      onStatusFilterChange(
        statusFilter === clickedStatus ? 'all' : clickedStatus
      );
    },
    [onStatusFilterChange, statusFilter]
  );

  const handleCardSelectClick = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const bookingId = e.currentTarget.dataset.bookingId;
      if (bookingId) {
        onSelectBooking(bookingId);
      }
    },
    [onSelectBooking]
  );

  const handleAssignClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const bookingId = e.currentTarget.dataset.bookingId;
      if (bookingId) {
        void onAssign(bookingId);
      }
    },
    [onAssign]
  );

  const handleAdvanceClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const bookingId = e.currentTarget.dataset.bookingId;
      const nextStatus = e.currentTarget.dataset.nextStatus as
        | BookingStatus
        | undefined;
      if (bookingId && nextStatus) {
        void onAdvanceStatus(bookingId, nextStatus);
      }
    },
    [onAdvanceStatus]
  );

  const handleCancelClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const bookingId = e.currentTarget.dataset.bookingId;
      if (bookingId) {
        void onCancel(bookingId);
      }
    },
    [onCancel]
  );

  return (
    <section className="overflow-hidden rounded-xl border border-red-200 bg-white shadow-xs">
      <div className="flex flex-col gap-3 border-b border-red-100 bg-red-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-red-950">
            Dispatch Board
          </h2>
          <p className="text-xs text-red-800/75">
            Critical bookings pinned at top · Click any card for status history
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={handleStatusSelectChange}
            className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-red-600 focus:outline-none"
          >
            <option value="all">All Statuses ({bookings.length})</option>
            {STATUS_GROUPS.map((st) => (
              <option key={st} value={st}>
                {st.replace('_', ' ')} ({counts[st]})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={handlePrioritySelectChange}
            className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-red-600 focus:outline-none"
          >
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="urgent">Urgent</option>
            <option value="normal">Normal</option>
          </select>
        </div>
      </div>

      <div className="p-4">
        <div className="mb-4 flex flex-wrap gap-1.5">
          {STATUS_GROUPS.map((st) => (
            <button
              key={st}
              type="button"
              data-status={st}
              onClick={handleStatusPillClick}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                STATUS_BADGE[st]
              } ${statusFilter === st ? 'ring-2 ring-red-500 ring-offset-1' : 'opacity-90 hover:opacity-100'}`}
            >
              {st.replace('_', ' ')}: {counts[st]}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-red-200 bg-rose-50/30 py-12 text-center text-sm text-slate-600">
            No bookings match the current filters. Create a booking on the left
            to dispatch an ambulance.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((booking) => {
              const nextAction = NEXT_STATUS_MAP[booking.status];
              const canCancel = CANCELLABLE.has(booking.status);
              const isBusy = busyBookingId === booking.id;
              const isCriticalActive =
                booking.priority === 'critical' &&
                booking.status !== 'completed' &&
                booking.status !== 'cancelled';

              return (
                <article
                  key={booking.id}
                  className={`rounded-xl border p-3.5 transition ${
                    isCriticalActive
                      ? 'border-l-4 border-red-300 border-l-red-600 bg-red-50/70'
                      : 'border-red-100 bg-white hover:border-red-300'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div
                      data-booking-id={booking.id}
                      className="cursor-pointer space-y-1"
                      onClick={handleCardSelectClick}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            PRIORITY_BADGE[booking.priority]
                          }`}
                        >
                          {booking.priority}
                        </span>

                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            STATUS_BADGE[booking.status]
                          }`}
                        >
                          {booking.status.replace('_', ' ')}
                        </span>

                        <h3 className="text-sm font-semibold text-slate-900">
                          {booking.patientName}
                        </h3>

                        <span className="text-xs text-slate-500">
                          {booking.phone}
                        </span>
                      </div>

                      <p className="text-xs text-slate-700">
                        <span className="font-medium text-slate-500">
                          Hospital:
                        </span>{' '}
                        {booking.destinationHospital}{' '}
                        <span className="text-slate-400">
                          ({booking.pickupLat.toFixed(4)},{' '}
                          {booking.pickupLng.toFixed(4)})
                        </span>
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        {booking.assignedAmbulance ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                            <span className="rounded bg-red-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {booking.assignedAmbulance.type}
                            </span>
                            {booking.assignedAmbulance.vehicleNumber}
                            {booking.etaMinutes !== null && (
                              <span className="font-semibold text-red-700">
                                · ~{booking.etaMinutes} min ETA
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="italic text-slate-400">
                            Unassigned
                          </span>
                        )}
                        <span>
                          Created{' '}
                          {new Date(booking.createdAt).toLocaleTimeString()}
                        </span>
                        <span className="font-medium text-red-600 underline-offset-2 hover:underline">
                          View history
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      {booking.status === 'requested' && (
                        <button
                          type="button"
                          data-booking-id={booking.id}
                          disabled={isBusy}
                          onClick={handleAssignClick}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700 disabled:opacity-50"
                        >
                          {isBusy ? 'Assigning...' : 'Assign Ambulance'}
                        </button>
                      )}

                      {nextAction && (
                        <button
                          type="button"
                          data-booking-id={booking.id}
                          data-next-status={nextAction.next}
                          disabled={isBusy}
                          onClick={handleAdvanceClick}
                          className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-800 disabled:opacity-50"
                        >
                          {isBusy ? 'Updating...' : nextAction.label}
                        </button>
                      )}

                      {canCancel && (
                        <button
                          type="button"
                          data-booking-id={booking.id}
                          disabled={isBusy}
                          onClick={handleCancelClick}
                          className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
