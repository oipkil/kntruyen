import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import type { RankingService } from '../services/rankingService.js';

const rankingQuerySchema = z.object({
  period: z.enum(['day', 'week', 'month']).default('week'),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export interface CreateRankingRouterOptions {
  rankingService: RankingService;
}

export function createRankingRouter({ rankingService }: CreateRankingRouterOptions): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { period, limit } = rankingQuerySchema.parse(req.query);
      const data = await rankingService.getRanking(period, limit);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
