import { AmbulanceType } from '../types/domain';

export type DispatchEventType = 'booking.assigned' | 'booking.completed';

export interface BookingAssignedEvent {
  type: 'booking.assigned';
  eventId: string;
  occurredAt: string;
  payload: {
    bookingId: string;
    patientName: string;
    phone: string;
    vehicleNumber: string;
    ambulanceType: AmbulanceType;
    etaMinutes: number | null;
    destinationHospital: string;
  };
}

export interface BookingCompletedEvent {
  type: 'booking.completed';
  eventId: string;
  occurredAt: string;
  payload: {
    bookingId: string;
    patientName: string;
    phone: string;
    destinationHospital: string;
  };
}

export type DispatchEvent = BookingAssignedEvent | BookingCompletedEvent;

export type DispatchEventHandler = (event: DispatchEvent) => Promise<void>;

export interface EventQueue {
  publish(event: DispatchEvent): Promise<void>;
  subscribe(handler: DispatchEventHandler): void;
  start(): void;
  close(): Promise<void>;
}
