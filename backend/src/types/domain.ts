export type AmbulanceType = 'BLS' | 'ALS';
export type AmbulanceStatus = 'available' | 'busy';

export type BookingPriority = 'critical' | 'urgent' | 'normal';

export type BookingStatus =
  | 'requested'
  | 'assigned'
  | 'en_route'
  | 'at_pickup'
  | 'to_hospital'
  | 'completed'
  | 'cancelled';

export interface BaseModelFields {
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Ambulance extends BaseModelFields {
  readonly id: string;
  readonly vehicleNumber: string;
  readonly type: AmbulanceType;
  readonly latitude: number;
  readonly longitude: number;
  readonly status: AmbulanceStatus;
  readonly activeBookingId: string | null;
}

export interface BookingStatusHistoryEntry extends BaseModelFields {
  readonly id: string;
  readonly bookingId: string;
  readonly status: BookingStatus;
  readonly changedAt: string;
}

export interface AssignedAmbulanceSummary {
  readonly id: string;
  readonly vehicleNumber: string;
  readonly type: AmbulanceType;
  readonly latitude: number;
  readonly longitude: number;
  readonly status: AmbulanceStatus;
}

export interface Booking extends BaseModelFields {
  readonly id: string;
  readonly patientName: string;
  readonly phone: string;
  readonly pickupLat: number;
  readonly pickupLng: number;
  readonly destinationHospital: string;
  readonly priority: BookingPriority;
  readonly status: BookingStatus;
  readonly assignedAmbulanceId: string | null;
  readonly assignedAmbulance: AssignedAmbulanceSummary | null;
  readonly etaMinutes: number | null;
}

export interface BookingDetail extends Booking {
  readonly statusHistory: readonly BookingStatusHistoryEntry[];
}

export interface DailySummary {
  readonly date: string;
  readonly countsByStatus: Readonly<Record<BookingStatus, number>>;
  readonly totalBookings: number;
  readonly avgSecondsRequestedToAtPickup: number | null;
}
