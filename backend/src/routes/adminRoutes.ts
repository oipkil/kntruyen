import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  createChapterPagesUpload,
  createSingleImageUpload,
  MAX_CHAPTER_UPLOAD_FILES,
} from '../lib/imageProcessor.js';
import { requireAdmin, requireAuth, requireStaff } from '../middlewares/auth.js';
import { AppError } from '../middlewares/errorHandler.js';
import type { AdminChapterService } from '../services/adminChapterService.js';
import type { AdminDashboardService } from '../services/adminDashboardService.js';
import type { AdminMonetizationService } from '../services/adminMonetizationService.js';
import type { AdminStoryService } from '../services/adminStoryService.js';
import type { AdminUserService } from '../services/adminUserService.js';
import type { DonationService } from '../services/donationService.js';
import type { ReportService } from '../services/reportService.js';

const uuidParamSchema = z.object({
  id: z.string().uuid('ID không hợp lệ.'),
});

const storyIdParamSchema = z.object({
  storyId: z.string().uuid('storyId không hợp lệ.'),
});

const httpUrlSchema = z
  .string()
  .trim()
  .url('URL không hợp lệ.')
  .refine(
    (value) => value.startsWith('http://') || value.startsWith('https://'),
    'URL phải bắt đầu bằng http:// hoặc https://.',
  );

const coverUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) =>
      value === '' ||
      value.startsWith('/uploads/') ||
      value.startsWith('http://') ||
      value.startsWith('https://'),
    'coverUrl phải là đường dẫn /uploads/ hoặc URL http(s):// hợp lệ.',
  );

// -----------------------------------------------------------------------------
// Genre schemas
// -----------------------------------------------------------------------------

const genreBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên thể loại không được để trống.')
    .max(100, 'Tên thể loại tối đa 100 ký tự.'),
});

// -----------------------------------------------------------------------------
// Story schemas
// -----------------------------------------------------------------------------

const adminStoriesQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.enum(['ONGOING', 'COMPLETED', 'HIDDEN']).optional(),
  page: z.coerce.number().int().min(1, 'Trang phải lớn hơn hoặc bằng 1.').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'Giới hạn phải từ 1 đến 50.')
    .max(50, 'Giới hạn phải từ 1 đến 50.')
    .default(20),
});

const createStoryBodySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Tên truyện không được để trống.')
    .max(255, 'Tên truyện tối đa 255 ký tự.'),
  altTitle: z.string().trim().max(255).nullable().optional(),
  author: z.string().trim().max(255).nullable().optional(),
  description: z.string().trim().max(10_000).nullable().optional(),
  status: z.enum(['ONGOING', 'COMPLETED', 'HIDDEN']).optional(),
  isFeatured: z.boolean().optional(),
  coverUrl: coverUrlSchema.nullable().optional(),
  genreIds: z.array(z.string().uuid('genreId không hợp lệ.')).max(50).optional(),
});

const updateStoryBodySchema = createStoryBodySchema.partial();

// -----------------------------------------------------------------------------
// Chapter & Page schemas
// -----------------------------------------------------------------------------

const createChapterBodySchema = z.object({
  chapterNumber: z.coerce.number().finite('Số chương không hợp lệ.').min(0, 'Số chương phải >= 0.'),
  title: z.string().trim().max(255).nullable().optional(),
  isPublished: z.boolean().optional(),
});

const updateChapterBodySchema = z.object({
  chapterNumber: z.coerce
    .number()
    .finite('Số chương không hợp lệ.')
    .min(0, 'Số chương phải >= 0.')
    .optional(),
  title: z.string().trim().max(255).nullable().optional(),
  isPublished: z.boolean().optional(),
});

const uploadPagesModeSchema = z.object({
  mode: z.enum(['append', 'replace']).default('replace'),
  sortByName: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((val) => val === true || val === 'true')
    .optional(),
});

const setPageUrlsBodySchema = z.object({
  urls: z
    .array(httpUrlSchema)
    .min(1, 'Danh sách URL ảnh phải có ít nhất 1 đường dẫn.')
    .max(500, 'Tối đa 500 URL ảnh trong một lần lưu.'),
  mode: z.enum(['append', 'replace']).default('replace'),
});

const reorderPagesBodySchema = z.object({
  pageIds: z.array(z.string().uuid('pageId không hợp lệ.')).max(1000),
});

// -----------------------------------------------------------------------------
// Monetization, Banner & Comment Moderation schemas
// -----------------------------------------------------------------------------

const updateSiteConfigBodySchema = z
  .object({
    vietqrEnabled: z.boolean(),
    vietqrBankId: z.string().trim().max(50).default(''),
    vietqrAccountNo: z.string().trim().max(100).default(''),
    vietqrAccountName: z.string().trim().max(150).default(''),
    vietqrDefaultMessage: z.string().trim().max(100).default('Ung ho WedTruyen'),
    vietqrThankYouText: z.string().trim().max(255).default('Cảm ơn bạn đã ủng hộ nhóm dịch!'),
    sponsorEnabled: z.boolean(),
    sponsorUrls: z.array(httpUrlSchema).max(50).default([]),
    cooldownMinutes: z
      .number()
      .int('cooldownMinutes phải là số nguyên.')
      .min(1, 'cooldownMinutes phải nằm trong khoảng 1 đến 1440 phút.')
      .max(1440, 'cooldownMinutes phải nằm trong khoảng 1 đến 1440 phút.'),
  })
  .superRefine((data, ctx) => {
    // EX-018: Validate required VietQR fields when vietqrEnabled = true
    if (data.vietqrEnabled) {
      if (data.vietqrBankId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['vietqrBankId'],
          message: 'Vui lòng nhập mã ngân hàng khi bật VietQR.',
        });
      }
      if (data.vietqrAccountNo.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['vietqrAccountNo'],
          message: 'Vui lòng nhập số tài khoản khi bật VietQR.',
        });
      }
      if (data.vietqrAccountName.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['vietqrAccountName'],
          message: 'Vui lòng nhập tên chủ tài khoản khi bật VietQR.',
        });
      }
    }

    // EX-018: Validate sponsorUrls non-empty when sponsorEnabled = true
    if (data.sponsorEnabled && data.sponsorUrls.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sponsorUrls'],
        message: 'Cần ít nhất 1 URL quảng cáo hợp lệ khi bật quảng cáo nút bấm.',
      });
    }
  });

const multipartBooleanSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((val) => val === true || val === 'true' || val === '1');

const createBannerBodySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Tiêu đề banner không được để trống.')
    .max(255, 'Tiêu đề banner tối đa 255 ký tự.'),
  position: z.enum(['HOME_TOP', 'CHAPTER_END']),
  targetUrl: httpUrlSchema,
  sortOrder: z.coerce.number().int().default(0),
  isActive: multipartBooleanSchema.default(true),
});

const updateBannerBodySchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  position: z.enum(['HOME_TOP', 'CHAPTER_END']).optional(),
  targetUrl: httpUrlSchema.optional(),
  sortOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

const adminCommentsQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1, 'Trang phải lớn hơn hoặc bằng 1.').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'Giới hạn phải từ 1 đến 50.')
    .max(50, 'Giới hạn phải từ 1 đến 50.')
    .default(20),
});

const adminReportsQuerySchema = z.object({
  status: z.enum(['PENDING', 'RESOLVED', 'DISMISSED']).optional(),
  page: z.coerce.number().int().min(1, 'Trang phải lớn hơn hoặc bằng 1.').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'Giới hạn phải từ 1 đến 50.')
    .max(50, 'Giới hạn phải từ 1 đến 50.')
    .default(20),
});

const updateReportStatusBodySchema = z.object({
  status: z.enum(['PENDING', 'RESOLVED', 'DISMISSED'], {
    message: 'Trạng thái báo lỗi không hợp lệ.',
  }),
});

const adminUsersQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  role: z.enum(['USER', 'TRANSLATOR', 'ADMIN']).optional(),
  page: z.coerce.number().int().min(1, 'Trang phải lớn hơn hoặc bằng 1.').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'Giới hạn phải từ 1 đến 50.')
    .max(50, 'Giới hạn phải từ 1 đến 50.')
    .default(20),
});

const updateUserRoleBodySchema = z.object({
  role: z.enum(['USER', 'TRANSLATOR'], {
    message: 'Chỉ cho phép chuyển đổi giữa USER và TRANSLATOR.',
  }),
});

const adminDonationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1, 'Trang phải lớn hơn hoặc bằng 1.').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'Giới hạn phải từ 1 đến 50.')
    .max(50, 'Giới hạn phải từ 1 đến 50.')
    .default(20),
});

const createManualDonationBodySchema = z.object({
  donorName: z
    .string()
    .trim()
    .min(1, 'Tên người ủng hộ không được để trống.')
    .max(120, 'Tên người ủng hộ tối đa 120 ký tự.'),
  amount: z.coerce
    .number()
    .int('Số tiền phải là số nguyên.')
    .min(1, 'Số tiền ủng hộ phải lớn hơn 0.')
    .max(1_000_000_000, 'Số tiền ủng hộ vượt quá giới hạn cho phép.'),
  message: z.string().trim().max(255).nullable().optional(),
  externalTxId: z.string().trim().min(1).max(150).optional(),
  userId: z.string().uuid('userId không hợp lệ.').nullable().optional(),
});

export interface CreateAdminRouterOptions {
  adminStoryService: AdminStoryService;
  adminChapterService: AdminChapterService;
  adminMonetizationService: AdminMonetizationService;
  adminDashboardService: AdminDashboardService;
  adminUserService: AdminUserService;
  reportService: ReportService;
  donationService: DonationService;
}

export function createAdminRouter({
  adminStoryService,
  adminChapterService,
  adminMonetizationService,
  adminDashboardService,
  adminUserService,
  reportService,
  donationService,
}: CreateAdminRouterOptions): Router {
  const router = Router();
  const singleImageUpload = createSingleImageUpload();
  const chapterPagesUpload = createChapterPagesUpload();

  // BR-003 / BR-041: Require JWT for every /api/admin/* endpoint; per-route requireAdmin or requireStaff
  router.use(requireAuth);

  // ===========================================================================
  // 1. Genres (ADMIN only)
  // ===========================================================================

  router.post('/genres', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { name } = genreBodySchema.parse(req.body);
      const data = await adminStoryService.createGenre(name);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/genres/:id',
    requireAdmin,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const { name } = genreBodySchema.parse(req.body);
        const data = await adminStoryService.updateGenre(id, name);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/genres/:id',
    requireAdmin,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const data = await adminStoryService.deleteGenre(id);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // ===========================================================================
  // 2. Stories (ADMIN + TRANSLATOR with ownership check)
  // ===========================================================================

  router.get('/stories', requireStaff, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = adminStoriesQuerySchema.parse(req.query);
      const result = await adminStoryService.listStories(query, req.user);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/stories/:id',
    requireStaff,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const data = await adminStoryService.getStoryById(id, req.user);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/stories', requireStaff, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = createStoryBodySchema.parse(req.body);
      const data = await adminStoryService.createStory(body, req.user);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/stories/:id',
    requireStaff,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const body = updateStoryBodySchema.parse(req.body);
        const data = await adminStoryService.updateStory(id, body, req.user);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/stories/:id/cover',
    requireStaff,
    singleImageUpload.single('file'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        if (!req.file) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Vui lòng tải lên file ảnh bìa.');
        }
        const data = await adminStoryService.uploadStoryCover(id, req.file.buffer, req.user);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/stories/:id',
    requireStaff,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const data = await adminStoryService.deleteStory(id, req.user);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // ===========================================================================
  // 3. Chapters & Pages (ADMIN + TRANSLATOR with story ownership check)
  // ===========================================================================

  router.get(
    '/chapters/:id',
    requireStaff,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const data = await adminChapterService.getChapterById(id, req.user);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/stories/:storyId/chapters',
    requireStaff,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { storyId } = storyIdParamSchema.parse(req.params);
        const body = createChapterBodySchema.parse(req.body);
        const data = await adminChapterService.createChapter(
          {
            storyId,
            chapterNumber: body.chapterNumber,
            title: body.title,
            isPublished: body.isPublished,
          },
          req.user,
        );
        res.status(201).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/chapters/:id',
    requireStaff,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const body = updateChapterBodySchema.parse(req.body);
        const data = await adminChapterService.updateChapter(id, body, req.user);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/chapters/:id',
    requireStaff,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const data = await adminChapterService.deleteChapter(id, req.user);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/chapters/:id/pages/upload',
    requireStaff,
    chapterPagesUpload.array('files', MAX_CHAPTER_UPLOAD_FILES),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const rawMode =
          (typeof req.query.mode === 'string' ? req.query.mode : undefined) ??
          (typeof req.body?.mode === 'string' ? req.body.mode : undefined);
        const rawSortByName =
          (typeof req.query.sortByName === 'string' ? req.query.sortByName : undefined) ??
          (req.body?.sortByName !== undefined ? req.body.sortByName : undefined);

        const options = uploadPagesModeSchema.parse({
          ...(rawMode !== undefined ? { mode: rawMode } : {}),
          ...(rawSortByName !== undefined ? { sortByName: rawSortByName } : {}),
        });

        const files = Array.isArray(req.files) ? req.files : [];
        if (files.length === 0) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Vui lòng tải lên ít nhất một file ảnh.');
        }

        const data = await adminChapterService.uploadChapterPages(
          id,
          files.map((file) => ({
            buffer: file.buffer,
            originalname: file.originalname,
          })),
          options,
          req.user,
        );
        res.status(201).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/chapters/:id/pages/urls',
    requireStaff,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const { urls, mode } = setPageUrlsBodySchema.parse(req.body);
        const data = await adminChapterService.setChapterPageUrls(id, urls, mode, req.user);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/chapters/:id/pages/reorder',
    requireStaff,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const { pageIds } = reorderPagesBodySchema.parse(req.body);
        const data = await adminChapterService.reorderChapterPages(id, pageIds, req.user);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // ===========================================================================
  // 4. Monetization & Moderation (ADMIN only)
  // ===========================================================================

  router.get('/config', requireAdmin, async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await adminMonetizationService.getSiteConfig();
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.put('/config', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = updateSiteConfigBodySchema.parse(req.body);
      const data = await adminMonetizationService.updateSiteConfig(body);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/banners', requireAdmin, async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await adminMonetizationService.listBanners();
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/banners',
    requireAdmin,
    singleImageUpload.single('file'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = createBannerBodySchema.parse(req.body);
        if (!req.file) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Vui lòng tải lên file ảnh banner.');
        }

        const data = await adminMonetizationService.createBanner({
          title: body.title,
          position: body.position,
          targetUrl: body.targetUrl,
          sortOrder: body.sortOrder,
          isActive: body.isActive,
          fileBuffer: req.file.buffer,
        });
        res.status(201).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/banners/:id',
    requireAdmin,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const body = updateBannerBodySchema.parse(req.body);
        const data = await adminMonetizationService.updateBanner(id, body);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/banners/:id',
    requireAdmin,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const data = await adminMonetizationService.deleteBanner(id);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/comments', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = adminCommentsQuerySchema.parse(req.query);
      const result = await adminMonetizationService.listComments(query);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  // ===========================================================================
  // 5. Dashboard & Chapter Reports (V3, ADMIN only)
  // ===========================================================================

  router.get(
    '/dashboard',
    requireAdmin,
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const data = await adminDashboardService.getDashboard();
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/reports', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = adminReportsQuerySchema.parse(req.query);
      const result = await reportService.listAdminReports(query);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/reports/:id',
    requireAdmin,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const { status } = updateReportStatusBodySchema.parse(req.body);
        const data = await reportService.updateReportStatus(id, status);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // ===========================================================================
  // 6. User Management (V4A, ADMIN only)
  // ===========================================================================

  router.get('/users', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = adminUsersQuerySchema.parse(req.query);
      const result = await adminUserService.listUsers(query);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/users/:id/role',
    requireAdmin,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { id } = uuidParamSchema.parse(req.params);
        const { role } = updateUserRoleBodySchema.parse(req.body);
        const data = await adminUserService.updateUserRole(id, role, req.user!);
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // ===========================================================================
  // 7. Donations Management (V4B, ADMIN only)
  // ===========================================================================

  router.get(
    '/donations',
    requireAdmin,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const query = adminDonationsQuerySchema.parse(req.query);
        const result = await donationService.listAdminDonations(query);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/donations',
    requireAdmin,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = createManualDonationBodySchema.parse(req.body);
        const data = await donationService.createManualDonation(body);
        res.status(201).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
