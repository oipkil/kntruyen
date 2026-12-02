import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middlewares/auth.js';
import type { BookmarkService } from '../services/bookmarkService.js';

const storyIdParamSchema = z.object({
  storyId: z.string().uuid('storyId không hợp lệ.'),
});

const syncBodySchema = z.object({
  items: z
    .array(
      z.object({
        storyId: z.string().uuid('storyId không hợp lệ.'),
        createdAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), {
          message: 'createdAt phải là chuỗi thời gian ISO hợp lệ.',
        }),
      }),
    )
    .max(200, 'Tối đa đồng bộ 200 truyện mỗi lần.'),
});

export interface CreateBookmarkRouterOptions {
  bookmarkService: BookmarkService;
}

export function createBookmarkRouter({ bookmarkService }: CreateBookmarkRouterOptions): Router {
  const router = Router();

  router.use(requireAuth);

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await bookmarkService.list(req.user!.sub);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sync', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { items } = syncBodySchema.parse(req.body);
      const data = await bookmarkService.sync(req.user!.sub, items);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:storyId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { storyId } = storyIdParamSchema.parse(req.params);
      const data = await bookmarkService.add(req.user!.sub, storyId);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:storyId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { storyId } = storyIdParamSchema.parse(req.params);
      const data = await bookmarkService.remove(req.user!.sub, storyId);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
