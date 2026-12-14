import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { BookingService } from '../services/bookingService';
import { HttpError } from '../utils/errors';

const uuidSchema = z.string().uuid('Invalid booking id format');

const prioritySchema = z.enum(['critical', 'urgent', 'normal']);

const bookingStatusSchema = z.enum([
  'requested',
  'assigned',
  'en_route',
  'at_pickup',
  'to_hospital',
  'completed',
  'cancelled'
]);

const createBookingSchema = z.object({
  patientName: z.string().trim().min(2, 'Patient name must be at least 2 characters').max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s-]{7,20}$/, 'Phone number must be 7-20 valid phone characters'),
  pickupLat: z.coerce
    .number()
    .finite()
    .min(-90, 'pickupLat must be >= -90')
    .max(90, 'pickupLat must be <= 90'),
  pickupLng: z.coerce
    .number()
    .finite()
    .min(-180, 'pickupLng must be >= -180')
    .max(180, 'pickupLng must be <= 180'),
  destinationHospital: z
    .string()
    .trim()
    .min(2, 'Destination hospital is required')
    .max(150),
  priority: prioritySchema
});

const listBookingsQuerySchema = z.object({
  status: bookingStatusSchema.optional(),
  priority: prioritySchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50)
});

const updateStatusSchema = z.object({
  status: bookingStatusSchema
});

function parseOrThrow<TOutput>(
  schema: z.ZodType<TOutput, z.ZodTypeDef, unknown>,
  input: unknown
): TOutput {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      result.error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`).join('; '),
      result.error.flatten()
    );
  }
  return result.data;
}

export function createBookingsRouter(bookingService: BookingService): Router {
  const router = Router();

  router.post(
    '/',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const input = parseOrThrow(createBookingSchema, req.body);
        const created = await bookingService.createBooking(input);
        res.status(201).json(created);
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = parseOrThrow(listBookingsQuerySchema, req.query);
        const result = await bookingService.listBookings(query);
        res.json(result);
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/:id',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = parseOrThrow(uuidSchema, req.params.id);
        const booking = await bookingService.getBookingById(id);
        res.json(booking);
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/:id/assign',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = parseOrThrow(uuidSchema, req.params.id);
        const assigned = await bookingService.assignNearestAmbulance(id);
        res.json(assigned);
      } catch (error) {
        next(error);
      }
    }
  );

  router.patch(
    '/:id/status',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = parseOrThrow(uuidSchema, req.params.id);
        const { status } = parseOrThrow(updateStatusSchema, req.body);
        const updated = await bookingService.updateBookingStatus(id, status);
        res.json(updated);
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
