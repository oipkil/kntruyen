import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../middlewares/auth.js';
import type { CommentService } from '../services/commentService.js';

const chapterIdParamSchema = z.object({
  chapterId: z.string().uuid('chapterId không hợp lệ.'),
});

const commentIdParamSchema = z.object({
  commentId: z.string().uuid('commentId không hợp lệ.'),
});

const listCommentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1, 'Trang phải lớn hơn hoặc bằng 1.').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'Giới hạn phải từ 1 đến 50.')
    .max(50, 'Giới hạn phải từ 1 đến 50.')
    .default(20),
});

const createCommentBodySchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Nội dung bình luận không được để trống.')
    .max(500, 'Bình luận tối đa 500 ký tự.'),
  parentId: z.string().uuid('parentId không hợp lệ.').nullable().optional(),
});

export interface CreateCommentRouterOptions {
  commentService: CommentService;
}

export function createCommentRouter({ commentService }: CreateCommentRouterOptions): Router {
  const router = Router();

  router.get(
    '/chapters/:chapterId/comments',
    optionalAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { chapterId } = chapterIdParamSchema.parse(req.params);
        const { page, limit } = listCommentsQuerySchema.parse(req.query);
        const result = await commentService.listComments({
          chapterId,
          page,
          limit,
          currentUserId: req.user?.sub,
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/chapters/:chapterId/comments',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { chapterId } = chapterIdParamSchema.parse(req.params);
        const { content, parentId } = createCommentBodySchema.parse(req.body);
        const data = await commentService.createComment({
          chapterId,
          userId: req.user!.sub,
          content,
          parentId: parentId ?? null,
        });
        res.status(201).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/comments/:commentId/like',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { commentId } = commentIdParamSchema.parse(req.params);
        const data = await commentService.toggleLike(commentId, req.user!.sub);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/comments/:commentId',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { commentId } = commentIdParamSchema.parse(req.params);
        const data = await commentService.deleteComment(commentId, req.user!);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
