import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middlewares/auth.js';
import type { HistoryService } from '../services/historyService.js';

const storyIdParamSchema = z.object({
  storyId: z.string().uuid('storyId không hợp lệ.'),
});

const isoDateStringSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'updatedAt phải là chuỗi thời gian ISO hợp lệ.',
  });

const upsertHistoryBodySchema = z.object({
  lastChapterId: z.string().uuid('lastChapterId không hợp lệ.'),
  pageIndex: z.number().int().min(0, 'pageIndex phải lớn hơn hoặc bằng 0.'),
  scrollPercent: z.number().min(0).max(100),
  readChapterIds: z.array(z.string().uuid()).max(5000).optional(),
  updatedAt: isoDateStringSchema.optional(),
});

const syncHistoryItemSchema = z.object({
  storyId: z.string().uuid('storyId không hợp lệ.'),
  lastChapterId: z.string().uuid('lastChapterId không hợp lệ.'),
  pageIndex: z.number().int().min(0),
  scrollPercent: z.number().min(0).max(100),
  readChapterIds: z.array(z.string().uuid()).max(5000),
  updatedAt: isoDateStringSchema,
});

const syncHistoryBodySchema = z.object({
  items: z.array(syncHistoryItemSchema).max(100, 'Tối đa đồng bộ 100 truyện mỗi lần.'),
});

export interface CreateHistoryRouterOptions {
  historyService: HistoryService;
}

export function createHistoryRouter({ historyService }: CreateHistoryRouterOptions): Router {
  const router = Router();

  router.use(requireAuth);

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await historyService.getHistory(req.user!.sub);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sync', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { items } = syncHistoryBodySchema.parse(req.body);
      const data = await historyService.syncHistory(req.user!.sub, items);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:storyId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { storyId } = storyIdParamSchema.parse(req.params);
      const body = upsertHistoryBodySchema.parse(req.body);
      const data = await historyService.upsertHistory({
        userId: req.user!.sub,
        storyId,
        ...body,
      });
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
