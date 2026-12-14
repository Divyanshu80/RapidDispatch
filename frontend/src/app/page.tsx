'use client';

import { useCallback, useEffect, useState } from 'react';
import { AmbulanceFleetPanel } from '@/components/AmbulanceFleetPanel';
import { BookingDetailModal } from '@/components/BookingDetailModal';
import { BookingsBoard } from '@/components/BookingsBoard';
import { CreateBookingForm } from '@/components/CreateBookingForm';
import { SummaryBar } from '@/components/SummaryBar';
import {
  assignBooking,
  createBooking,
  fetchAmbulances,
  fetchBookingDetail,
  fetchBookings,
  fetchDailySummary,
  updateBookingStatus
} from '@/lib/api';
import {
  Ambulance,
  Booking,
  BookingDetail,
  BookingPriority,
  BookingStatus,
  CreateBookingPayload,
  DailySummary
} from '@/types/dispatch';

const POLL_INTERVAL_MS = 3000;

function togglePollingState(prev: boolean): boolean {
  return !prev;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export default function DispatcherPage() {
  const [bookings, setBookings] = useState<readonly Booking[]>([]);
  const [ambulances, setAmbulances] = useState<readonly Ambulance[]>([]);
  const [dailySummary, setDailySummary] = useState<DailySummary | null>(null);
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<BookingPriority | 'all'>('all');
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPolling, setIsPolling] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);

  const [selectedBooking, setSelectedBooking] = useState<BookingDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadDashboardData = useCallback(async () => {
    try {
      const [bookingsRes, ambulancesRes, summaryRes] = await Promise.all([
        fetchBookings({ limit: 100 }),
        fetchAmbulances(),
        fetchDailySummary()
      ]);
      setBookings(bookingsRes.data);
      setAmbulances(ambulancesRes);
      setDailySummary(summaryRes);
      setLastUpdated(new Date());
    } catch (error) {
      setActionError(
        getErrorMessage(error, 'Unable to reach RapidDispatch API')
      );
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    if (!isPolling) return;
    const timer = setInterval(() => {
      void loadDashboardData();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isPolling, loadDashboardData]);

  const handleTogglePolling = useCallback(() => {
    setIsPolling(togglePollingState);
  }, []);

  const handleRefresh = useCallback(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const handleDismissError = useCallback(() => {
    setActionError(null);
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelectedBooking(null);
    setLoadingDetail(false);
  }, []);

  const handleCreateBooking = useCallback(
    async (payload: CreateBookingPayload) => {
      setActionError(null);
      await createBooking(payload);
      await loadDashboardData();
    },
    [loadDashboardData]
  );

  const handleAssign = useCallback(
    async (bookingId: string) => {
      setActionError(null);
      setBusyBookingId(bookingId);
      try {
        await assignBooking(bookingId);
        await loadDashboardData();
      } catch (error) {
        setActionError(getErrorMessage(error, 'Failed to assign ambulance'));
        await loadDashboardData();
      } finally {
        setBusyBookingId(null);
      }
    },
    [loadDashboardData]
  );

  const handleAdvanceStatus = useCallback(
    async (bookingId: string, nextStatus: BookingStatus) => {
      setActionError(null);
      setBusyBookingId(bookingId);
      try {
        await updateBookingStatus(bookingId, nextStatus);
        await loadDashboardData();
      } catch (error) {
        setActionError(getErrorMessage(error, 'Failed to update status'));
        await loadDashboardData();
      } finally {
        setBusyBookingId(null);
      }
    },
    [loadDashboardData]
  );

  const handleCancel = useCallback(
    async (bookingId: string) => {
      setActionError(null);
      setBusyBookingId(bookingId);
      try {
        await updateBookingStatus(bookingId, 'cancelled');
        await loadDashboardData();
      } catch (error) {
        setActionError(getErrorMessage(error, 'Failed to cancel booking'));
        await loadDashboardData();
      } finally {
        setBusyBookingId(null);
      }
    },
    [loadDashboardData]
  );

  const handleSelectBooking = useCallback((bookingId: string) => {
    setLoadingDetail(true);
    setActionError(null);
    void fetchBookingDetail(bookingId)
      .then((detail) => {
        setSelectedBooking(detail);
      })
      .catch((error: unknown) => {
        setActionError(
          getErrorMessage(error, 'Failed to load booking details')
        );
      })
      .finally(() => {
        setLoadingDetail(false);
      });
  }, []);

  return (
    <div className="min-h-screen bg-rose-50/40">
      <SummaryBar
        ambulances={ambulances}
        bookings={bookings}
        dailySummary={dailySummary}
        lastUpdated={lastUpdated}
        isPolling={isPolling}
        onTogglePolling={handleTogglePolling}
        onRefresh={handleRefresh}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {actionError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <div>
              <span className="font-semibold">Dispatch Error: </span>
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={handleDismissError}
              className="ml-4 rounded px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {loadingInitial ? (
          <div className="rounded-xl border border-red-200 bg-white p-12 text-center text-sm text-slate-500">
            Loading RapidDispatch Hyderabad operations board...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-4">
              <CreateBookingForm onCreate={handleCreateBooking} />
              <AmbulanceFleetPanel ambulances={ambulances} />
            </div>

            <div className="lg:col-span-8">
              <BookingsBoard
                bookings={bookings}
                busyBookingId={busyBookingId}
                statusFilter={statusFilter}
                priorityFilter={priorityFilter}
                onStatusFilterChange={setStatusFilter}
                onPriorityFilterChange={setPriorityFilter}
                onAssign={handleAssign}
                onAdvanceStatus={handleAdvanceStatus}
                onCancel={handleCancel}
                onSelectBooking={handleSelectBooking}
              />
            </div>
          </div>
        )}
      </main>

      <BookingDetailModal
        booking={selectedBooking}
        loading={loadingDetail}
        onClose={handleCloseModal}
      />
    </div>
  );
}
