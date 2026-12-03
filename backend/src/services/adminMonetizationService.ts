import type { Prisma, PrismaClient } from '@prisma/client';
import { deleteLocalFiles, processBannerImage } from '../lib/imageProcessor.js';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { isManagedStorageUrl } from '../lib/storage.js';
import { AppError } from '../middlewares/errorHandler.js';
import type {
  BannerDto,
  BannerPosition,
  CommentDto,
  PaginationMeta,
  SiteConfigDto,
} from '../types/api.js';

export interface AdminMonetizationServiceDeps {
  prisma?: PrismaClient;
  uploadDir?: string;
}

export interface UpdateSiteConfigInput {
  vietqrEnabled: boolean;
  vietqrBankId: string;
  vietqrAccountNo: string;
  vietqrAccountName: string;
  vietqrDefaultMessage: string;
  vietqrThankYouText: string;
  sponsorEnabled: boolean;
  sponsorUrls: string[];
  cooldownMinutes: number;
}

export interface CreateBannerInput {
  title: string;
  position: BannerPosition;
  targetUrl: string;
  sortOrder: number;
  isActive: boolean;
  fileBuffer: Buffer;
}

export interface UpdateBannerInput {
  title?: string;
  position?: BannerPosition;
  targetUrl?: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface AdminListCommentsInput {
  page: number;
  limit: number;
  q?: string;
}

export type AdminCommentDto = CommentDto & {
  storySlug: string;
  chapterNumber: number;
};

function parseSponsorUrls(raw: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is string => typeof item === 'string');
}

function mapBannerDto(banner: {
  id: string;
  title: string;
  position: BannerPosition;
  imageUrl: string;
  targetUrl: string;
  width: number;
  height: number;
  sortOrder: number;
  isActive: boolean;
}): BannerDto {
  return {
    id: banner.id,
    title: banner.title,
    position: banner.position,
    imageUrl: banner.imageUrl,
    targetUrl: banner.targetUrl,
    width: banner.width,
    height: banner.height,
    sortOrder: banner.sortOrder,
    isActive: banner.isActive,
  };
}

export function createAdminMonetizationService(deps?: AdminMonetizationServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;
  const uploadDir = deps?.uploadDir;

  return {
    // -------------------------------------------------------------------------
    // SiteConfig (Monetization)
    // -------------------------------------------------------------------------

    async getSiteConfig(): Promise<SiteConfigDto> {
      const config = await db.siteConfig.findUnique({ where: { id: 1 } });

      return {
        vietqrEnabled: config?.vietqrEnabled ?? false,
        vietqrBankId: config?.vietqrBankId ?? '',
        vietqrAccountNo: config?.vietqrAccountNo ?? '',
        vietqrAccountName: config?.vietqrAccountName ?? '',
        vietqrDefaultMessage: config?.vietqrDefaultMessage ?? 'Ung ho WedTruyen',
        vietqrThankYouText: config?.vietqrThankYouText ?? 'Cảm ơn bạn đã ủng hộ nhóm dịch!',
        sponsorEnabled: config?.sponsorEnabled ?? false,
        sponsorUrls: parseSponsorUrls(config?.sponsorUrls),
        cooldownMinutes: config?.cooldownMinutes ?? 30,
        updatedAt: (config?.updatedAt ?? new Date(0)).toISOString(),
      };
    },

    async updateSiteConfig(input: UpdateSiteConfigInput): Promise<SiteConfigDto> {
      const updated = await db.siteConfig.upsert({
        where: { id: 1 },
        create: {
          id: 1,
          vietqrEnabled: input.vietqrEnabled,
          vietqrBankId: input.vietqrBankId.trim(),
          vietqrAccountNo: input.vietqrAccountNo.trim(),
          vietqrAccountName: input.vietqrAccountName.trim(),
          vietqrDefaultMessage: input.vietqrDefaultMessage.trim(),
          vietqrThankYouText: input.vietqrThankYouText.trim(),
          sponsorEnabled: input.sponsorEnabled,
          sponsorUrls: input.sponsorUrls,
          cooldownMinutes: input.cooldownMinutes,
        },
        update: {
          vietqrEnabled: input.vietqrEnabled,
          vietqrBankId: input.vietqrBankId.trim(),
          vietqrAccountNo: input.vietqrAccountNo.trim(),
          vietqrAccountName: input.vietqrAccountName.trim(),
          vietqrDefaultMessage: input.vietqrDefaultMessage.trim(),
          vietqrThankYouText: input.vietqrThankYouText.trim(),
          sponsorEnabled: input.sponsorEnabled,
          sponsorUrls: input.sponsorUrls,
          cooldownMinutes: input.cooldownMinutes,
        },
      });

      return {
        vietqrEnabled: updated.vietqrEnabled,
        vietqrBankId: updated.vietqrBankId,
        vietqrAccountNo: updated.vietqrAccountNo,
        vietqrAccountName: updated.vietqrAccountName,
        vietqrDefaultMessage: updated.vietqrDefaultMessage,
        vietqrThankYouText: updated.vietqrThankYouText,
        sponsorEnabled: updated.sponsorEnabled,
        sponsorUrls: parseSponsorUrls(updated.sponsorUrls),
        cooldownMinutes: updated.cooldownMinutes,
        updatedAt: updated.updatedAt.toISOString(),
      };
    },

    // -------------------------------------------------------------------------
    // Banners CRUD
    // -------------------------------------------------------------------------

    async listBanners(): Promise<BannerDto[]> {
      const banners = await db.banner.findMany({
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      });
      return banners.map(mapBannerDto);
    },

    async createBanner(input: CreateBannerInput): Promise<BannerDto> {
      const processed = await processBannerImage(input.fileBuffer, { uploadDir });

      try {
        const created = await db.banner.create({
          data: {
            title: input.title.trim(),
            position: input.position,
            imageUrl: processed.imageUrl,
            targetUrl: input.targetUrl.trim(),
            width: processed.width,
            height: processed.height,
            sortOrder: input.sortOrder,
            isActive: input.isActive,
          },
        });
        return mapBannerDto(created);
      } catch (err) {
        await deleteLocalFiles([processed.imageUrl], uploadDir);
        throw err;
      }
    },

    async updateBanner(id: string, input: UpdateBannerInput): Promise<BannerDto> {
      const existing = await db.banner.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'BANNER_NOT_FOUND', 'Không tìm thấy banner.');
      }

      const updated = await db.banner.update({
        where: { id },
        data: {
          ...(input.title !== undefined ? { title: input.title.trim() } : {}),
          ...(input.position !== undefined ? { position: input.position } : {}),
          ...(input.targetUrl !== undefined ? { targetUrl: input.targetUrl.trim() } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      return mapBannerDto(updated);
    },

    async deleteBanner(id: string): Promise<{ deleted: true }> {
      const existing = await db.banner.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'BANNER_NOT_FOUND', 'Không tìm thấy banner.');
      }

      await db.banner.delete({ where: { id } });

      if (isManagedStorageUrl(existing.imageUrl)) {
        await deleteLocalFiles([existing.imageUrl], uploadDir);
      }

      return { deleted: true };
    },

    // -------------------------------------------------------------------------
    // Comment Moderation
    // -------------------------------------------------------------------------

    async listComments(
      input: AdminListCommentsInput,
    ): Promise<{ data: AdminCommentDto[]; meta: PaginationMeta }> {
      const trimmedQ = input.q?.trim();
      const where: Prisma.CommentWhereInput =
        trimmedQ && trimmedQ.length > 0
          ? {
              OR: [
                { content: { contains: trimmedQ, mode: 'insensitive' } },
                { user: { displayName: { contains: trimmedQ, mode: 'insensitive' } } },
                { chapter: { story: { title: { contains: trimmedQ, mode: 'insensitive' } } } },
              ],
            }
          : {};

      const skip = (input.page - 1) * input.limit;

      const [total, comments] = await Promise.all([
        db.comment.count({ where }),
        db.comment.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: input.limit,
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                role: true,
              },
            },
            chapter: {
              select: {
                chapterNumber: true,
                story: {
                  select: {
                    slug: true,
                  },
                },
              },
            },
          },
        }),
      ]);

      const data: AdminCommentDto[] = comments.map((comment) => ({
        id: comment.id,
        chapterId: comment.chapterId,
        parentId: comment.parentId ?? null,
        content: comment.content,
        likeCount: comment.likeCount ?? 0,
        isLiked: false,
        createdAt: comment.createdAt.toISOString(),
        user: {
          id: comment.user.id,
          displayName: comment.user.displayName,
          role: comment.user.role,
        },
        storySlug: comment.chapter.story.slug,
        chapterNumber: comment.chapter.chapterNumber,
      }));

      return {
        data,
        meta: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / input.limit),
        },
      };
    },
  };
}

export type AdminMonetizationService = ReturnType<typeof createAdminMonetizationService>;
