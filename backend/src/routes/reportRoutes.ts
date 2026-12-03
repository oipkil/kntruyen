import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../middlewares/auth.js';
import type { AuthService } from '../services/authService.js';
import type { RatingService } from '../services/ratingService.js';
import type { ReportService } from '../services/reportService.js';

const chapterIdParamSchema = z.object({
  chapterId: z.string().uuid('chapterId không hợp lệ.'),
});

const storyIdParamSchema = z.object({
  storyId: z.string().uuid('storyId không hợp lệ.'),
});

const createReportBodySchema = z.object({
  reason: z.enum(['BROKEN_IMAGE', 'WRONG_ORDER', 'MISSING_PAGES', 'OTHER'], {
    message: 'Lý do báo lỗi không hợp lệ.',
  }),
  description: z
    .string()
    .trim()
    .max(500, 'Ghi chú báo lỗi tối đa 500 ký tự.')
    .nullable()
    .optional(),
});

const upsertRatingBodySchema = z.object({
  score: z
    .number({
      message: 'Điểm đánh giá phải là số nguyên từ 1 đến 5.',
    })
    .int('Điểm đánh giá phải là số nguyên từ 1 đến 5.')
    .min(1, 'Điểm đánh giá phải từ 1 đến 5 sao.')
    .max(5, 'Điểm đánh giá phải từ 1 đến 5 sao.'),
});

export interface CreateReportRouterOptions {
  reportService: ReportService;
  ratingService: RatingService;
  authService: AuthService;
}

export function createReportRouter({
  reportService,
  ratingService,
  authService,
}: CreateReportRouterOptions): Router {
  const router = Router();

  // UC-17, BR-033, EX-025, EX-026, EX-027, EX-028
  router.post(
    '/chapters/:chapterId/reports',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { chapterId } = chapterIdParamSchema.parse(req.params);
        const body = createReportBodySchema.parse(req.body);
        const data = await reportService.createReport({
          chapterId,
          userId: req.user!.sub,
          reason: body.reason,
          description: body.description,
        });
        res.status(201).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // UC-19, BR-035
  router.get(
    '/stories/:storyId/rating',
    optionalAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { storyId } = storyIdParamSchema.parse(req.params);
        const data = await ratingService.getStoryRating(storyId, req.user?.sub);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // UC-19, BR-035, EX-025, EX-027, EX-028
  router.put(
    '/stories/:storyId/rating',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { storyId } = storyIdParamSchema.parse(req.params);
        const { score } = upsertRatingBodySchema.parse(req.body);
        const data = await ratingService.upsertStoryRating(storyId, req.user!.sub, score);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // UC-18, BR-036
  router.post(
    '/notifications/seen',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const data = await authService.markNotificationsSeen(req.user!.sub);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
