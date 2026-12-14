import { NextFunction, Request, Response, Router } from 'express';
import { Database } from '../db/pool';
import { getDailySummary } from '../services/analyticsService';

export function createAnalyticsRouter(db: Database): Router {
  const router = Router();

  router.get(
    '/daily-summary',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const dateParam =
          typeof req.query.date === 'string' ? req.query.date : undefined;
        const summary = await getDailySummary(db, dateParam);
        res.json(summary);
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
