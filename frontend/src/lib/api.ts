import {
  Ambulance,
  BookingDetail,
  BookingPriority,
  BookingStatus,
  CreateBookingPayload,
  DailySummary,
  PaginatedBookingsResponse
} from '@/types/dispatch';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    },
    cache: 'no-store'
  });

  const body = (await response.json().catch(() => null)) as
    | { error?: { code?: string; message?: string } }
    | T
    | null;

  if (!response.ok) {
    const errObj =
      body && typeof body === 'object' && 'error' in body ? body.error : undefined;
    throw new ApiClientError(
      response.status,
      errObj?.code ?? 'API_ERROR',
      errObj?.message ?? `Request failed with status ${response.status}`
    );
  }

  return body as T;
}

export async function fetchBookings(params?: {
  status?: BookingStatus;
  priority?: BookingPriority;
  page?: number;
  limit?: number;
}): Promise<PaginatedBookingsResponse> {
  const search = new URLSearchParams();
  if (params?.status) search.set('status', params.status);
  if (params?.priority) search.set('priority', params.priority);
  if (params?.page) search.set('page', String(params.page));
  if (params?.limit) search.set('limit', String(params.limit));

  const qs = search.toString();
  return requestJson<PaginatedBookingsResponse>(
    `/bookings${qs ? `?${qs}` : ''}`
  );
}

export async function fetchBookingDetail(id: string): Promise<BookingDetail> {
  return requestJson<BookingDetail>(`/bookings/${id}`);
}

export async function createBooking(
  payload: CreateBookingPayload
): Promise<BookingDetail> {
  return requestJson<BookingDetail>('/bookings', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function assignBooking(id: string): Promise<BookingDetail> {
  return requestJson<BookingDetail>(`/bookings/${id}/assign`, {
    method: 'POST'
  });
}

export async function updateBookingStatus(
  id: string,
  status: BookingStatus
): Promise<BookingDetail> {
  return requestJson<BookingDetail>(`/bookings/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  });
}

export async function fetchAmbulances(): Promise<Ambulance[]> {
  const res = await requestJson<{ data: Ambulance[] }>('/ambulances');
  return res.data;
}

export async function fetchDailySummary(): Promise<DailySummary> {
  return requestJson<DailySummary>('/analytics/daily-summary');
}

