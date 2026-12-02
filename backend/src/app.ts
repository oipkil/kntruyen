import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import type { RateLimitRequestHandler } from 'express-rate-limit';
import helmet from 'helmet';
import type { PrismaClient } from '@prisma/client';
import { getUploadRoot } from './lib/imageProcessor.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createCommentRouter } from './routes/commentRoutes.js';
import { createHistoryRouter } from './routes/historyRoutes.js';
import { createPublicRouter } from './routes/publicRoutes.js';
import { createAdminChapterService } from './services/adminChapterService.js';
import { createAdminMonetizationService } from './services/adminMonetizationService.js';
import { createAdminStoryService } from './services/adminStoryService.js';
import { createAuthService } from './services/authService.js';
import { createCommentService } from './services/commentService.js';
import { createHistoryService } from './services/historyService.js';
import { createPublicService } from './services/publicService.js';

export interface CreateAppOptions {
  uploadDir?: string;
  prismaClient?: PrismaClient;
  authRateLimiter?: RateLimitRequestHandler;
  viewDedupCache?: Map<string, number>;
  now?: () => number;
}

export function createApp(options?: CreateAppOptions): Express {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  const corsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  app.use(
    cors({
      origin: corsOrigin.includes(',')
        ? corsOrigin.split(',').map((origin) => origin.trim())
        : corsOrigin,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '2mb' }));

  const uploadRoot = getUploadRoot(options?.uploadDir);
  app.use(
    '/uploads',
    express.static(uploadRoot, {
      dotfiles: 'deny',
      immutable: true,
      maxAge: '1y',
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  const authService = createAuthService({ prisma: options?.prismaClient });
  const publicService = createPublicService({
    prisma: options?.prismaClient,
    viewDedupCache: options?.viewDedupCache,
    now: options?.now,
  });
  const historyService = createHistoryService({ prisma: options?.prismaClient });
  const commentService = createCommentService({
    prisma: options?.prismaClient,
    now: options?.now,
  });
  const adminStoryService = createAdminStoryService({
    prisma: options?.prismaClient,
    uploadDir: uploadRoot,
  });
  const adminChapterService = createAdminChapterService({
    prisma: options?.prismaClient,
    uploadDir: uploadRoot,
    now: options?.now,
  });
  const adminMonetizationService = createAdminMonetizationService({
    prisma: options?.prismaClient,
    uploadDir: uploadRoot,
  });

  app.use(
    '/api/auth',
    createAuthRouter({
      authService,
      rateLimiter: options?.authRateLimiter,
    }),
  );
  app.use('/api', createPublicRouter({ publicService }));
  app.use('/api/history', createHistoryRouter({ historyService }));
  app.use('/api', createCommentRouter({ commentService }));
  app.use(
    '/api/admin',
    createAdminRouter({
      adminStoryService,
      adminChapterService,
      adminMonetizationService,
    }),
  );

  app.use(errorHandler);

  return app;
}
