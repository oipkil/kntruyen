import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import type { RateLimitRequestHandler } from 'express-rate-limit';
import helmet from 'helmet';
import type { PrismaClient } from '@prisma/client';
import { getUploadRoot } from './lib/imageProcessor.js';
import type { MailerService } from './lib/mailer.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { createSeoMiddleware } from './middlewares/seoMiddleware.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createBookmarkRouter } from './routes/bookmarkRoutes.js';
import { createDonationRouter } from './routes/donationRoutes.js';
import { createRankingRouter } from './routes/rankingRoutes.js';
import { createCommentRouter } from './routes/commentRoutes.js';
import { createHistoryRouter } from './routes/historyRoutes.js';
import { createPublicRouter } from './routes/publicRoutes.js';
import { createReportRouter } from './routes/reportRoutes.js';
import { createAdminChapterService } from './services/adminChapterService.js';
import { createAdminDashboardService } from './services/adminDashboardService.js';
import { createAdminMonetizationService } from './services/adminMonetizationService.js';
import { createAdminStoryService } from './services/adminStoryService.js';
import { createAdminUserService } from './services/adminUserService.js';
import { createAuthService, type GoogleIdTokenVerifier } from './services/authService.js';
import { createBookmarkService } from './services/bookmarkService.js';
import { createDonationService } from './services/donationService.js';
import { createRankingService } from './services/rankingService.js';
import { createCommentService } from './services/commentService.js';
import { createHistoryService } from './services/historyService.js';
import { createPublicService } from './services/publicService.js';
import { createRatingService } from './services/ratingService.js';
import { createReportService } from './services/reportService.js';

export interface CreateAppOptions {
  uploadDir?: string;
  frontendDistDir?: string;
  prismaClient?: PrismaClient;
  authRateLimiter?: RateLimitRequestHandler;
  viewDedupCache?: Map<string, number>;
  maxViewCacheSize?: number;
  trustProxy?: boolean | number | string;
  now?: () => number;
  mailer?: MailerService;
  googleTokenVerifier?: GoogleIdTokenVerifier;
  googleClientId?: string;
  donateWebhookSecret?: string;
}

export function resolveTrustProxy(
  value?: boolean | number | string,
  envValue: string | undefined = process.env.TRUST_PROXY,
): boolean | number | string {
  if (value !== undefined) {
    return value;
  }

  if (envValue === undefined) {
    return false;
  }

  const trimmed = envValue.trim();
  const normalized = trimmed.toLowerCase();

  if (normalized === '' || normalized === 'false' || normalized === '0') {
    return false;
  }
  if (normalized === 'true') {
    return true;
  }
  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10);
  }

  return trimmed;
}

export function createApp(options?: CreateAppOptions): Express {
  const app = express();
  app.set('trust proxy', resolveTrustProxy(options?.trustProxy));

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

  const authService = createAuthService({
    prisma: options?.prismaClient,
    now: options?.now,
    mailer: options?.mailer,
    googleTokenVerifier: options?.googleTokenVerifier,
    googleClientId: options?.googleClientId,
  });
  const donationService = createDonationService({
    prisma: options?.prismaClient,
    webhookSecret: options?.donateWebhookSecret,
    now: options?.now,
  });
  const publicService = createPublicService({
    prisma: options?.prismaClient,
    viewDedupCache: options?.viewDedupCache,
    maxViewCacheSize: options?.maxViewCacheSize,
    now: options?.now,
  });
  const historyService = createHistoryService({ prisma: options?.prismaClient });
  const bookmarkService = createBookmarkService({ prisma: options?.prismaClient });
  const rankingService = createRankingService({
    prisma: options?.prismaClient,
    now: options?.now,
  });
  const commentService = createCommentService({
    prisma: options?.prismaClient,
    now: options?.now,
  });
  const reportService = createReportService({
    prisma: options?.prismaClient,
    now: options?.now,
  });
  const ratingService = createRatingService({
    prisma: options?.prismaClient,
  });
  const adminDashboardService = createAdminDashboardService({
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
  const adminUserService = createAdminUserService({
    prisma: options?.prismaClient,
  });

  app.use(
    '/api/auth',
    createAuthRouter({
      authService,
      rateLimiter: options?.authRateLimiter,
    }),
  );
  app.use('/api', createPublicRouter({ publicService }));
  app.use('/api', createDonationRouter({ donationService }));
  app.use('/api/history', createHistoryRouter({ historyService }));
  app.use('/api/bookmarks', createBookmarkRouter({ bookmarkService }));
  app.use('/api/ranking', createRankingRouter({ rankingService }));
  app.use('/api', createCommentRouter({ commentService }));
  app.use('/api', createReportRouter({ reportService, ratingService, authService }));
  app.use(
    '/api/admin',
    createAdminRouter({
      adminStoryService,
      adminChapterService,
      adminMonetizationService,
      adminDashboardService,
      adminUserService,
      reportService,
      donationService,
    }),
  );

  app.use(
    createSeoMiddleware({
      publicService,
      frontendDistDir: options?.frontendDistDir,
    }),
  );

  app.use(errorHandler);

  return app;
}
