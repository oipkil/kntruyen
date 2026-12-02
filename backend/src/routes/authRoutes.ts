import { Router, type NextFunction, type Request, type Response } from 'express';
import type { RateLimitRequestHandler } from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth } from '../middlewares/auth.js';
import { authRateLimiter as defaultAuthRateLimiter } from '../middlewares/rateLimiters.js';
import type { AuthService } from '../services/authService.js';

const optionalDisplayNameSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(2, 'Tên hiển thị phải từ 2 đến 50 ký tự.').max(50, 'Tên hiển thị phải từ 2 đến 50 ký tự.').optional(),
);

const registerBodySchema = z.object({
  email: z.string().trim().email('Email không đúng định dạng.').max(255),
  password: z
    .string()
    .min(6, 'Mật khẩu phải có từ 6 đến 72 ký tự.')
    .max(72, 'Mật khẩu phải có từ 6 đến 72 ký tự.'),
  displayName: optionalDisplayNameSchema,
});

const loginBodySchema = z.object({
  email: z.string().trim().email('Email không đúng định dạng.').max(255),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.').max(72),
});

export interface CreateAuthRouterOptions {
  authService: AuthService;
  rateLimiter?: RateLimitRequestHandler;
}

export function createAuthRouter({
  authService,
  rateLimiter = defaultAuthRateLimiter,
}: CreateAuthRouterOptions): Router {
  const router = Router();

  router.post(
    '/register',
    rateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = registerBodySchema.parse(req.body);
        const result = await authService.register(body);
        res.status(201).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/login',
    rateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = loginBodySchema.parse(req.body);
        const result = await authService.login(body);
        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await authService.getMe(req.user!.sub);
      res.status(200).json({ data: user });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
