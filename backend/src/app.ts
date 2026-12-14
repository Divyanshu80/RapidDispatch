import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import { Database } from './db/pool';
import { EventQueue } from './queue/types';
import { createAmbulancesRouter } from './routes/ambulances';
import { createAnalyticsRouter } from './routes/analytics';
import { createBookingsRouter } from './routes/bookings';
import { BookingService } from './services/bookingService';
import { HttpError } from './utils/errors';

export interface CreateAppOptions {
  db: Database;
  queue: EventQueue;
  corsOrigin?: string;
}

export function createApp({
  db,
  queue,
  corsOrigin = '*'
}: CreateAppOptions): Express {
  const app = express();
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json());

  const bookingService = new BookingService(db, queue);

  app.get('/health', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', service: 'rapiddispatch-backend' });
    } catch (error) {
      next(error);
    }
  });

  app.use('/bookings', createBookingsRouter(bookingService));
  app.use('/ambulances', createAmbulancesRouter(db));
  app.use('/analytics', createAnalyticsRouter(db));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found'
      }
    });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {})
        }
      });
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body'
        }
      });
      return;
    }

    console.error('[UnhandledError]', err);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred'
      }
    });
  });

  return app;
}
