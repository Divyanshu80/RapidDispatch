import { describe, expect, it } from 'vitest';
import { calculateDistanceKm, estimateEtaMinutes } from '../src/utils/distance';
import { HttpError } from '../src/utils/errors';
import {
  assertValidStatusTransition,
  canCancelBooking,
  getNextSequentialStatus,
  shouldReleaseAmbulanceOnStatus
} from '../src/utils/stateMachine';

describe('State machine rules', () => {
  it('allows the exact linear progression after assignment', () => {
    expect(() => assertValidStatusTransition('assigned', 'en_route')).not.toThrow();
    expect(() => assertValidStatusTransition('en_route', 'at_pickup')).not.toThrow();
    expect(() => assertValidStatusTransition('at_pickup', 'to_hospital')).not.toThrow();
    expect(() => assertValidStatusTransition('to_hospital', 'completed')).not.toThrow();
  });

  it('rejects skipping states or moving backwards with 409', () => {
    const invalidPairs: ReadonlyArray<
      readonly [
        Parameters<typeof assertValidStatusTransition>[0],
        Parameters<typeof assertValidStatusTransition>[1]
      ]
    > = [
      ['requested', 'assigned'],
      ['requested', 'en_route'],
      ['requested', 'completed'],
      ['assigned', 'at_pickup'],
      ['assigned', 'completed'],
      ['en_route', 'assigned'],
      ['en_route', 'to_hospital'],
      ['at_pickup', 'completed'],
      ['to_hospital', 'at_pickup'],
      ['completed', 'requested'],
      ['cancelled', 'assigned']
    ];

    for (const [from, to] of invalidPairs) {
      const captureError = (): unknown => {
        try {
          assertValidStatusTransition(from, to);
          return null;
        } catch (err) {
          return err;
        }
      };
      const caught = captureError();
      expect(caught).toBeInstanceOf(HttpError);
      expect((caught as HttpError).statusCode).toBe(409);
    }
  });

  it('allows cancellation only before to_hospital and rejects afterwards with 409', () => {
    expect(canCancelBooking('requested')).toBe(true);
    expect(canCancelBooking('assigned')).toBe(true);
    expect(canCancelBooking('en_route')).toBe(true);
    expect(canCancelBooking('at_pickup')).toBe(true);
    expect(canCancelBooking('to_hospital')).toBe(false);
    expect(canCancelBooking('completed')).toBe(false);
    expect(canCancelBooking('cancelled')).toBe(false);

    expect(() => assertValidStatusTransition('requested', 'cancelled')).not.toThrow();
    expect(() => assertValidStatusTransition('assigned', 'cancelled')).not.toThrow();
    expect(() => assertValidStatusTransition('en_route', 'cancelled')).not.toThrow();
    expect(() => assertValidStatusTransition('at_pickup', 'cancelled')).not.toThrow();

    for (const status of ['to_hospital', 'completed', 'cancelled'] as const) {
      const captureError = (): unknown => {
        try {
          assertValidStatusTransition(status, 'cancelled');
          return null;
        } catch (err) {
          return err;
        }
      };
      const caught = captureError();
      expect(caught).toBeInstanceOf(HttpError);
      expect((caught as HttpError).statusCode).toBe(409);
    }
  });

  it('reports next sequential status and ambulance release rules accurately', () => {
    expect(getNextSequentialStatus('requested')).toBe('assigned');
    expect(getNextSequentialStatus('assigned')).toBe('en_route');
    expect(getNextSequentialStatus('en_route')).toBe('at_pickup');
    expect(getNextSequentialStatus('at_pickup')).toBe('to_hospital');
    expect(getNextSequentialStatus('to_hospital')).toBe('completed');
    expect(getNextSequentialStatus('completed')).toBeNull();
    expect(getNextSequentialStatus('cancelled')).toBeNull();

    expect(shouldReleaseAmbulanceOnStatus('completed')).toBe(true);
    expect(shouldReleaseAmbulanceOnStatus('cancelled')).toBe(true);
    expect(shouldReleaseAmbulanceOnStatus('to_hospital')).toBe(false);
  });
});

describe('Distance & ETA calculations', () => {
  it('computes reasonable Hyderabad straight-line distances and ETAs', () => {
    const km = calculateDistanceKm(17.4156, 78.4347, 17.4435, 78.3772);
    expect(km).toBeGreaterThan(5);
    expect(km).toBeLessThan(9);

    const eta = estimateEtaMinutes(km);
    expect(eta).toBeGreaterThanOrEqual(10);
    expect(eta).toBeLessThanOrEqual(20);

    expect(estimateEtaMinutes(0.1)).toBe(2);
  });
});
