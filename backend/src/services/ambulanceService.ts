import { Database, Queryable } from '../db/pool';
import { Ambulance, AmbulanceStatus, AmbulanceType } from '../types/domain';

interface AmbulanceRow {
  id: string;
  vehicle_number: string;
  type: AmbulanceType;
  latitude: number;
  longitude: number;
  status: AmbulanceStatus;
  is_active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
  active_booking_id: string | null;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function mapAmbulanceRow(row: AmbulanceRow): Ambulance {
  return {
    id: row.id,
    vehicleNumber: row.vehicle_number,
    type: row.type,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    status: row.status,
    activeBookingId: row.active_booking_id ?? null,
    isActive: Boolean(row.is_active),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

export async function listAmbulances(
  db: Database | Queryable
): Promise<Ambulance[]> {
  const result = await db.query<AmbulanceRow>(
    `
    SELECT
      a.id,
      a.vehicle_number,
      a.type,
      a.latitude,
      a.longitude,
      a.status,
      a.is_active,
      a.created_at,
      a.updated_at,
      b.id AS active_booking_id
    FROM ambulances a
    LEFT JOIN bookings b
      ON b.assigned_ambulance_id = a.id
      AND b.is_active = TRUE
      AND b.status IN ('assigned', 'en_route', 'at_pickup', 'to_hospital')
    WHERE a.is_active = TRUE
    ORDER BY a.vehicle_number ASC
    `
  );

  return result.rows.map(mapAmbulanceRow);
}
