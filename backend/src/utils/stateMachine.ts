import { BookingStatus } from '../types/domain';
import { HttpError } from './errors';

const NEXT_LINEAR_STATUS: Readonly<Record<BookingStatus, BookingStatus | null>> = {
  requested: 'assigned',
  assigned: 'en_route',
  en_route: 'at_pickup',
  at_pickup: 'to_hospital',
  to_hospital: 'completed',
  completed: null,
  cancelled: null
};

const CANCELLABLE_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>([
  'requested',
  'assigned',
  'en_route',
  'at_pickup'
]);

export function getNextSequentialStatus(
  current: BookingStatus
): BookingStatus | null {
  return NEXT_LINEAR_STATUS[current];
}

export function canCancelBooking(current: BookingStatus): boolean {
  return CANCELLABLE_STATUSES.has(current);
}

export function assertValidStatusTransition(
  current: BookingStatus,
  target: BookingStatus
): void {
  if (target === 'cancelled') {
    if (!canCancelBooking(current)) {
      throw new HttpError(
        409,
        'INVALID_STATUS_TRANSITION',
        `Cannot cancel a booking in '${current}' status. Cancellation is only allowed before 'to_hospital'.`
      );
    }
    return;
  }

  if (current === 'requested' && target === 'assigned') {
    throw new HttpError(
      409,
      'ASSIGNMENT_REQUIRED',
      "Use POST /bookings/:id/assign to move a booking from 'requested' to 'assigned'."
    );
  }

  const expectedNext = NEXT_LINEAR_STATUS[current];
  if (expectedNext !== target) {
    throw new HttpError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Invalid status transition from '${current}' to '${target}'.${
        expectedNext
          ? ` Expected '${expectedNext}'${canCancelBooking(current) ? " or 'cancelled'" : ''}.`
          : ' Booking is already in a terminal state.'
      }`
    );
  }
}

export function shouldReleaseAmbulanceOnStatus(status: BookingStatus): boolean {
  return status === 'completed' || status === 'cancelled';
}
