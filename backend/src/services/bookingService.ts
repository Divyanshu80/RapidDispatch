import crypto from 'node:crypto';
import { Database, Queryable } from '../db/pool';
import { EventQueue } from '../queue/types';
import {
  AmbulanceStatus,
  AmbulanceType,
  Booking,
  BookingDetail,
  BookingPriority,
  BookingStatus,
  BookingStatusHistoryEntry
} from '../types/domain';
import { calculateDistanceKm, estimateEtaMinutes } from '../utils/distance';
import { HttpError } from '../utils/errors';
import {
  assertValidStatusTransition,
  shouldReleaseAmbulanceOnStatus
} from '../utils/stateMachine';

export interface CreateBookingInput {
  readonly patientName: string;
  readonly phone: string;
  readonly pickupLat: number;
  readonly pickupLng: number;
  readonly destinationHospital: string;
  readonly priority: BookingPriority;
}

export interface ListBookingsFilter {
  readonly status?: BookingStatus;
  readonly priority?: BookingPriority;
  readonly page: number;
  readonly limit: number;
}

export interface PaginatedBookingsResult {
  readonly data: readonly Booking[];
  readonly pagination: {
    readonly page: number;
    readonly limit: number;
    readonly total: number;
    readonly totalPages: number;
  };
}

interface BookingJoinRow {
  readonly id: string;
  readonly patient_name: string;
  readonly phone: string;
  readonly pickup_lat: number;
  readonly pickup_lng: number;
  readonly destination_hospital: string;
  readonly priority: BookingPriority;
  readonly status: BookingStatus;
  readonly assigned_ambulance_id: string | null;
  readonly eta_minutes: number | null;
  readonly is_active: boolean;
  readonly created_at: Date | string;
  readonly updated_at: Date | string;
  readonly amb_id: string | null;
  readonly amb_vehicle_number: string | null;
  readonly amb_type: AmbulanceType | null;
  readonly amb_latitude: number | null;
  readonly amb_longitude: number | null;
  readonly amb_status: AmbulanceStatus | null;
}

interface BookingRow {
  readonly id: string;
  readonly patient_name: string;
  readonly phone: string;
  readonly pickup_lat: number;
  readonly pickup_lng: number;
  readonly destination_hospital: string;
  readonly priority: BookingPriority;
  readonly status: BookingStatus;
  readonly assigned_ambulance_id: string | null;
  readonly eta_minutes: number | null;
  readonly is_active: boolean;
  readonly created_at: Date | string;
  readonly updated_at: Date | string;
}

interface CandidateAmbulanceRow {
  readonly id: string;
  readonly vehicle_number: string;
  readonly type: AmbulanceType;
  readonly latitude: number;
  readonly longitude: number;
  readonly status: AmbulanceStatus;
}

interface StatusHistoryRow {
  readonly id: string;
  readonly booking_id: string;
  readonly status: BookingStatus;
  readonly changed_at: Date | string;
  readonly is_active: boolean;
  readonly created_at: Date | string;
  readonly updated_at: Date | string;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapBookingJoinRow(row: BookingJoinRow): Booking {
  return {
    id: row.id,
    patientName: row.patient_name,
    phone: row.phone,
    pickupLat: Number(row.pickup_lat),
    pickupLng: Number(row.pickup_lng),
    destinationHospital: row.destination_hospital,
    priority: row.priority,
    status: row.status,
    assignedAmbulanceId: row.assigned_ambulance_id,
    assignedAmbulance: row.amb_id
      ? {
          id: row.amb_id,
          vehicleNumber: row.amb_vehicle_number ?? '',
          type: row.amb_type ?? 'BLS',
          latitude: Number(row.amb_latitude ?? 0),
          longitude: Number(row.amb_longitude ?? 0),
          status: row.amb_status ?? 'busy'
        }
      : null,
    etaMinutes: row.eta_minutes !== null ? Number(row.eta_minutes) : null,
    isActive: Boolean(row.is_active),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

function mapHistoryRow(row: StatusHistoryRow): BookingStatusHistoryEntry {
  return {
    id: row.id,
    bookingId: row.booking_id,
    status: row.status,
    changedAt: toIsoString(row.changed_at),
    isActive: Boolean(row.is_active),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

async function fetchBookingWithAmbulance(
  queryable: Queryable,
  bookingId: string
): Promise<Booking | null> {
  const result = await queryable.query<BookingJoinRow>(
    `
    SELECT
      b.id,
      b.patient_name,
      b.phone,
      b.pickup_lat,
      b.pickup_lng,
      b.destination_hospital,
      b.priority,
      b.status,
      b.assigned_ambulance_id,
      b.eta_minutes,
      b.is_active,
      b.created_at,
      b.updated_at,
      a.id AS amb_id,
      a.vehicle_number AS amb_vehicle_number,
      a.type AS amb_type,
      a.latitude AS amb_latitude,
      a.longitude AS amb_longitude,
      a.status AS amb_status
    FROM bookings b
    LEFT JOIN ambulances a
      ON a.id = b.assigned_ambulance_id
      AND a.is_active = TRUE
    WHERE b.id = $1 AND b.is_active = TRUE
    `,
    [bookingId]
  );

  const row = result.rows[0];
  return row ? mapBookingJoinRow(row) : null;
}

export class BookingService {
  constructor(
    private readonly db: Database,
    private readonly queue: EventQueue
  ) {}

  async createBooking(input: CreateBookingInput): Promise<BookingDetail> {
    const bookingId = crypto.randomUUID();
    const historyId = crypto.randomUUID();

    return this.db.withTransaction(async (tx) => {
      const insertResult = await tx.query<BookingRow>(
        `
        INSERT INTO bookings (
          id,
          patient_name,
          phone,
          pickup_lat,
          pickup_lng,
          destination_hospital,
          priority,
          status,
          is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'requested', TRUE)
        RETURNING *
        `,
        [
          bookingId,
          input.patientName,
          input.phone,
          input.pickupLat,
          input.pickupLng,
          input.destinationHospital,
          input.priority
        ]
      );

      const created = insertResult.rows[0];
      if (!created) {
        throw new Error('Failed to insert booking');
      }

      const historyResult = await tx.query<StatusHistoryRow>(
        `
        INSERT INTO booking_status_history (
          id,
          booking_id,
          status,
          changed_at,
          is_active
        )
        VALUES ($1, $2, 'requested', $3, TRUE)
        RETURNING *
        `,
        [historyId, bookingId, created.created_at]
      );

      return {
        id: created.id,
        patientName: created.patient_name,
        phone: created.phone,
        pickupLat: Number(created.pickup_lat),
        pickupLng: Number(created.pickup_lng),
        destinationHospital: created.destination_hospital,
        priority: created.priority,
        status: created.status,
        assignedAmbulanceId: null,
        assignedAmbulance: null,
        etaMinutes: null,
        isActive: Boolean(created.is_active),
        createdAt: toIsoString(created.created_at),
        updatedAt: toIsoString(created.updated_at),
        statusHistory: historyResult.rows.map(mapHistoryRow)
      };
    });
  }

  async listBookings(
    filter: ListBookingsFilter
  ): Promise<PaginatedBookingsResult> {
    const activeFilterEntries: ReadonlyArray<readonly [string, unknown]> = [
      ...(filter.status ? ([['b.status', filter.status]] as const) : []),
      ...(filter.priority ? ([['b.priority', filter.priority]] as const) : [])
    ];

    const conditions: readonly string[] = [
      'b.is_active = TRUE',
      ...activeFilterEntries.map(([col], idx) => `${col} = $${idx + 1}`)
    ];
    const params: readonly unknown[] = activeFilterEntries.map(([, val]) => val);
    const whereClause = conditions.join(' AND ');

    const countResult = await this.db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM bookings b WHERE ${whereClause}`,
      [...params]
    );
    const total = Number(countResult.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / filter.limit));
    const offset = (filter.page - 1) * filter.limit;

    const dataParams: readonly unknown[] = [...params, filter.limit, offset];
    const limitParam = `$${dataParams.length - 1}`;
    const offsetParam = `$${dataParams.length}`;

    const rowsResult = await this.db.query<BookingJoinRow>(
      `
      SELECT
        b.id,
        b.patient_name,
        b.phone,
        b.pickup_lat,
        b.pickup_lng,
        b.destination_hospital,
        b.priority,
        b.status,
        b.assigned_ambulance_id,
        b.eta_minutes,
        b.is_active,
        b.created_at,
        b.updated_at,
        a.id AS amb_id,
        a.vehicle_number AS amb_vehicle_number,
        a.type AS amb_type,
        a.latitude AS amb_latitude,
        a.longitude AS amb_longitude,
        a.status AS amb_status
      FROM bookings b
      LEFT JOIN ambulances a
        ON a.id = b.assigned_ambulance_id
        AND a.is_active = TRUE
      WHERE ${whereClause}
      ORDER BY
        CASE b.priority
          WHEN 'critical' THEN 1
          WHEN 'urgent' THEN 2
          ELSE 3
        END ASC,
        b.created_at DESC
      LIMIT ${limitParam}
      OFFSET ${offsetParam}
      `,
      [...dataParams]
    );

    return {
      data: rowsResult.rows.map(mapBookingJoinRow),
      pagination: {
        page: filter.page,
        limit: filter.limit,
        total,
        totalPages
      }
    };
  }

  async getBookingById(bookingId: string): Promise<BookingDetail> {
    const booking = await fetchBookingWithAmbulance(this.db, bookingId);
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    const historyResult = await this.db.query<StatusHistoryRow>(
      `
      SELECT id, booking_id, status, changed_at, is_active, created_at, updated_at
      FROM booking_status_history
      WHERE booking_id = $1 AND is_active = TRUE
      ORDER BY changed_at ASC, created_at ASC
      `,
      [bookingId]
    );

    return {
      ...booking,
      statusHistory: historyResult.rows.map(mapHistoryRow)
    };
  }

  async assignNearestAmbulance(bookingId: string): Promise<BookingDetail> {
    const assigned = await this.db.withTransaction(async (tx) => {
      const bookingResult = await tx.query<BookingRow>(
        `
        SELECT *
        FROM bookings
        WHERE id = $1 AND is_active = TRUE
        FOR UPDATE
        `,
        [bookingId]
      );

      const booking = bookingResult.rows[0];
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }

      if (booking.status !== 'requested') {
        throw new HttpError(
          409,
          'BOOKING_ALREADY_PROCESSED',
          `Booking cannot be assigned while in '${booking.status}' status.`
        );
      }

      const candidateResult = await tx.query<CandidateAmbulanceRow>(
        `
        SELECT id, vehicle_number, type, latitude, longitude, status
        FROM ambulances
        WHERE status = 'available' AND is_active = TRUE
        ORDER BY
          CASE
            WHEN $1 = 'critical' THEN (CASE WHEN type = 'ALS' THEN 0 ELSE 1 END)
            ELSE 0
          END ASC,
          ((latitude - $2) * (latitude - $2) + 0.91 * (longitude - $3) * (longitude - $3)) ASC,
          vehicle_number ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
        `,
        [booking.priority, Number(booking.pickup_lat), Number(booking.pickup_lng)]
      );

      const candidate = candidateResult.rows[0];
      if (!candidate) {
        throw new HttpError(
          409,
          'NO_AMBULANCES_AVAILABLE',
          'No available ambulances to assign right now.'
        );
      }

      const distanceKm = calculateDistanceKm(
        Number(booking.pickup_lat),
        Number(booking.pickup_lng),
        Number(candidate.latitude),
        Number(candidate.longitude)
      );
      const etaMinutes = estimateEtaMinutes(distanceKm);

      const updatedAmbResult = await tx.query(
        `
        UPDATE ambulances
        SET status = 'busy', updated_at = NOW()
        WHERE id = $1 AND status = 'available' AND is_active = TRUE
        `,
        [candidate.id]
      );

      if (updatedAmbResult.rowCount !== 1) {
        throw new HttpError(
          409,
          'AMBULANCE_CONFLICT',
          'Selected ambulance was claimed concurrently. Please retry.'
        );
      }

      await tx.query(
        `
        UPDATE bookings
        SET
          status = 'assigned',
          assigned_ambulance_id = $2,
          eta_minutes = $3,
          updated_at = NOW()
        WHERE id = $1
        `,
        [bookingId, candidate.id, etaMinutes]
      );

      await tx.query(
        `
        INSERT INTO booking_status_history (
          id,
          booking_id,
          status,
          changed_at,
          is_active
        )
        VALUES ($1, $2, 'assigned', NOW(), TRUE)
        `,
        [crypto.randomUUID(), bookingId]
      );

      const fullBooking = await fetchBookingWithAmbulance(tx, bookingId);
      if (!fullBooking) {
        throw new Error('Assigned booking could not be reloaded');
      }

      const historyResult = await tx.query<StatusHistoryRow>(
        `
        SELECT id, booking_id, status, changed_at, is_active, created_at, updated_at
        FROM booking_status_history
        WHERE booking_id = $1 AND is_active = TRUE
        ORDER BY changed_at ASC, created_at ASC
        `,
        [bookingId]
      );

      return {
        detail: {
          ...fullBooking,
          statusHistory: historyResult.rows.map(mapHistoryRow)
        },
        candidate
      };
    });

    await this.queue.publish({
      type: 'booking.assigned',
      eventId: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
      payload: {
        bookingId: assigned.detail.id,
        patientName: assigned.detail.patientName,
        phone: assigned.detail.phone,
        vehicleNumber: assigned.candidate.vehicle_number,
        ambulanceType: assigned.candidate.type,
        etaMinutes: assigned.detail.etaMinutes,
        destinationHospital: assigned.detail.destinationHospital
      }
    });

    return assigned.detail;
  }

  async updateBookingStatus(
    bookingId: string,
    targetStatus: BookingStatus
  ): Promise<BookingDetail> {
    const updatedDetail = await this.db.withTransaction(async (tx) => {
      const bookingResult = await tx.query<BookingRow>(
        `
        SELECT *
        FROM bookings
        WHERE id = $1 AND is_active = TRUE
        FOR UPDATE
        `,
        [bookingId]
      );

      const booking = bookingResult.rows[0];
      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }

      assertValidStatusTransition(booking.status, targetStatus);

      await tx.query(
        `
        UPDATE bookings
        SET status = $2, updated_at = NOW()
        WHERE id = $1
        `,
        [bookingId, targetStatus]
      );

      await tx.query(
        `
        INSERT INTO booking_status_history (
          id,
          booking_id,
          status,
          changed_at,
          is_active
        )
        VALUES ($1, $2, $3, NOW(), TRUE)
        `,
        [crypto.randomUUID(), bookingId, targetStatus]
      );

      if (
        shouldReleaseAmbulanceOnStatus(targetStatus) &&
        booking.assigned_ambulance_id
      ) {
        await tx.query(
          `
          UPDATE ambulances
          SET status = 'available', updated_at = NOW()
          WHERE id = $1 AND is_active = TRUE
          `,
          [booking.assigned_ambulance_id]
        );
      }

      const fullBooking = await fetchBookingWithAmbulance(tx, bookingId);
      if (!fullBooking) {
        throw new Error('Updated booking could not be reloaded');
      }

      const historyResult = await tx.query<StatusHistoryRow>(
        `
        SELECT id, booking_id, status, changed_at, is_active, created_at, updated_at
        FROM booking_status_history
        WHERE booking_id = $1 AND is_active = TRUE
        ORDER BY changed_at ASC, created_at ASC
        `,
        [bookingId]
      );

      return {
        ...fullBooking,
        statusHistory: historyResult.rows.map(mapHistoryRow)
      };
    });

    if (targetStatus === 'completed') {
      await this.queue.publish({
        type: 'booking.completed',
        eventId: crypto.randomUUID(),
        occurredAt: new Date().toISOString(),
        payload: {
          bookingId: updatedDetail.id,
          patientName: updatedDetail.patientName,
          phone: updatedDetail.phone,
          destinationHospital: updatedDetail.destinationHospital
        }
      });
    }

    return updatedDetail;
  }
}
