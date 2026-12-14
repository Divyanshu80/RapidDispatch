import { Database } from '../db/pool';
import { BookingStatus, DailySummary } from '../types/domain';

const ALL_STATUSES: readonly BookingStatus[] = [
  'requested',
  'assigned',
  'en_route',
  'at_pickup',
  'to_hospital',
  'completed',
  'cancelled'
];

export async function getDailySummary(
  db: Database,
  dateInput?: string
): Promise<DailySummary> {
  const targetDate =
    dateInput && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ? dateInput
      : new Date().toISOString().slice(0, 10);

  const dayStart = new Date(`${targetDate}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const countsResult = await db.query<{ status: BookingStatus; count: string }>(
    `
    SELECT status, COUNT(*)::text AS count
    FROM bookings
    WHERE is_active = TRUE
      AND created_at >= $1
      AND created_at < $2
    GROUP BY status
    `,
    [dayStart.toISOString(), dayEnd.toISOString()]
  );

  const rowCountsMap = new Map<BookingStatus, number>(
    countsResult.rows
      .filter((row) => ALL_STATUSES.includes(row.status))
      .map((row) => [row.status, Number(row.count)] as const)
  );

  const countsByStatus = Object.fromEntries(
    ALL_STATUSES.map((status) => [status, rowCountsMap.get(status) ?? 0])
  ) as Readonly<Record<BookingStatus, number>>;

  const totalBookings = ALL_STATUSES.reduce(
    (sum, status) => sum + countsByStatus[status],
    0
  );

  const avgResult = await db.query<{ avg_seconds: number | null }>(
    `
    SELECT
      AVG(EXTRACT(EPOCH FROM (h_pickup.changed_at - h_req.changed_at)))::double precision AS avg_seconds
    FROM bookings b
    INNER JOIN booking_status_history h_req
      ON h_req.booking_id = b.id
      AND h_req.status = 'requested'
      AND h_req.is_active = TRUE
    INNER JOIN booking_status_history h_pickup
      ON h_pickup.booking_id = b.id
      AND h_pickup.status = 'at_pickup'
      AND h_pickup.is_active = TRUE
    WHERE b.is_active = TRUE
      AND b.created_at >= $1
      AND b.created_at < $2
    `,
    [dayStart.toISOString(), dayEnd.toISOString()]
  );

  const rawAvg = avgResult.rows[0]?.avg_seconds ?? null;

  return {
    date: targetDate,
    countsByStatus,
    totalBookings,
    avgSecondsRequestedToAtPickup:
      rawAvg !== null ? Math.round(Number(rawAvg)) : null
  };
}
