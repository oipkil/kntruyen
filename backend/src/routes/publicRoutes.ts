import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../middlewares/auth.js';
import type { PublicService } from '../services/publicService.js';

const storiesQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  genre: z.string().trim().max(500).optional(),
  genres: z.string().trim().max(500).optional(),
  status: z.enum(['ONGOING', 'COMPLETED']).optional(),
  featured: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  sort: z.enum(['latest', 'views', 'newest']).default('latest'),
  page: z.coerce.number().int().min(1, 'Trang phải lớn hơn hoặc bằng 1.').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'Giới hạn phải từ 1 đến 50.')
    .max(50, 'Giới hạn phải từ 1 đến 50.')
    .default(20),
});

const storySlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(255),
});

const chapterParamsSchema = z.object({
  slug: z.string().trim().min(1).max(255),
  chapterNumber: z.coerce.number().finite(),
});

const chapterQuerySchema = z.object({
  preload: z.enum(['0', '1']).optional(),
});

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export interface CreatePublicRouterOptions {
  publicService: PublicService;
}

export function createPublicRouter({ publicService }: CreatePublicRouterOptions): Router {
  const router = Router();

  router.get('/config/public', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await publicService.getPublicConfig();
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/genres', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await publicService.listGenres();
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/stories', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = storiesQuerySchema.parse(req.query);
      const result = await publicService.listStories(query);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/stories/:slug/related', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { slug } = storySlugParamSchema.parse(req.params);
      const data = await publicService.getRelatedStories(slug);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/stories/:slug/meta', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { slug } = storySlugParamSchema.parse(req.params);
      const host = req.get('host');
      const baseUrl = host ? `${req.protocol}://${host}` : undefined;
      const data = await publicService.getStoryMeta(slug, baseUrl);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/stories/:slug', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { slug } = storySlugParamSchema.parse(req.params);
      const data = await publicService.getStoryBySlug(slug);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/stories/:slug/chapters/:chapterNumber',
    optionalAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { slug, chapterNumber } = chapterParamsSchema.parse(req.params);
        const { preload } = chapterQuerySchema.parse(req.query);
        const viewerKey = req.user?.sub ?? getClientIp(req);

        const data = await publicService.getChapter({
          slug,
          chapterNumber,
          isPreload: preload === '1',
          viewerKey,
        });
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
