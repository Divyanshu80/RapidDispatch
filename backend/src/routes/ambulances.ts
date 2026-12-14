import { NextFunction, Request, Response, Router } from 'express';
import { Database } from '../db/pool';
import { listAmbulances } from '../services/ambulanceService';

export function createAmbulancesRouter(db: Database): Router {
  const router = Router();

  router.get(
    '/',
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const ambulances = await listAmbulances(db);
        res.json({ data: ambulances });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
