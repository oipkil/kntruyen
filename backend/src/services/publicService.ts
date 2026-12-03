import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { normalizeVietnamese } from '../lib/text.js';
import { getVietnamDay } from './rankingService.js';
import { AppError } from '../middlewares/errorHandler.js';
import type {
  BannerDto,
  ChapterDetailDto,
  GenreDto,
  PaginationMeta,
  PublicConfigDto,
  StoryDetailDto,
  StoryStatus,
  StorySummaryDto,
} from '../types/api.js';

export const VIEW_DEDUP_WINDOW_MS = 10 * 60 * 1000; // BR-008: 10 minutes
export const DEFAULT_MAX_VIEW_CACHE_SIZE = 50_000;
const PUBLIC_STORY_STATUSES: StoryStatus[] = ['ONGOING', 'COMPLETED'];

export interface PublicStoriesQuery {
  q?: string;
  genre?: string;
  status?: 'ONGOING' | 'COMPLETED';
  featured?: boolean;
  sort: 'latest' | 'views' | 'newest';
  page: number;
  limit: number;
}

export interface GetChapterOptions {
  slug: string;
  chapterNumber: number;
  isPreload: boolean;
  viewerKey: string;
}

export interface PublicServiceDeps {
  prisma?: PrismaClient;
  viewDedupCache?: Map<string, number>;
  maxViewCacheSize?: number;
  now?: () => number;
}

function parseSponsorUrls(raw: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is string => typeof item === 'string');
}

function toIsoOrNull(date: Date | null | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function createPublicService(deps?: PublicServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;
  const viewDedupCache = deps?.viewDedupCache ?? new Map<string, number>();
  const maxViewCacheSize =
    deps?.maxViewCacheSize !== undefined && deps.maxViewCacheSize > 0
      ? Math.floor(deps.maxViewCacheSize)
      : DEFAULT_MAX_VIEW_CACHE_SIZE;
  const now = deps?.now ?? (() => Date.now());

  function shouldCountView(chapterId: string, viewerKey: string): boolean {
    const currentTime = now();
    const dedupKey = `${chapterId}:${viewerKey}`;
    const lastViewedAt = viewDedupCache.get(dedupKey);

    if (lastViewedAt !== undefined && currentTime - lastViewedAt < VIEW_DEDUP_WINDOW_MS) {
      return false;
    }

    if (lastViewedAt !== undefined) {
      viewDedupCache.delete(dedupKey);
    }

    // Prevent unbounded growth in long-running processes: prune expired entries first, then FIFO evict
    if (viewDedupCache.size >= maxViewCacheSize) {
      for (const [key, timestamp] of viewDedupCache.entries()) {
        if (currentTime - timestamp >= VIEW_DEDUP_WINDOW_MS) {
          viewDedupCache.delete(key);
        }
      }

      while (viewDedupCache.size >= maxViewCacheSize) {
        const oldestKey = viewDedupCache.keys().next().value;
        if (oldestKey === undefined) {
          break;
        }
        viewDedupCache.delete(oldestKey);
      }
    }

    viewDedupCache.set(dedupKey, currentTime);
    return true;
  }

  return {
    /**
     * BR-004, BR-022, BR-023, BR-025: Public site configuration (VietQR, Sponsor, Active Banners).
     */
    async getPublicConfig(): Promise<PublicConfigDto> {
      const [config, banners] = await Promise.all([
        db.siteConfig.findUnique({ where: { id: 1 } }),
        db.banner.findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        }),
      ]);

      const homeTop: BannerDto[] = [];
      const chapterEnd: BannerDto[] = [];

      for (const banner of banners) {
        const dto: BannerDto = {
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
        if (banner.position === 'HOME_TOP') {
          homeTop.push(dto);
        } else {
          chapterEnd.push(dto);
        }
      }

      return {
        vietqr: {
          enabled: config?.vietqrEnabled ?? false,
          bankId: config?.vietqrBankId ?? '',
          accountNo: config?.vietqrAccountNo ?? '',
          accountName: config?.vietqrAccountName ?? '',
          defaultMessage: config?.vietqrDefaultMessage ?? 'Ung ho WedTruyen',
          thankYouText: config?.vietqrThankYouText ?? 'Cảm ơn bạn đã ủng hộ nhóm dịch!',
        },
        sponsor: {
          enabled: config?.sponsorEnabled ?? false,
          urls: parseSponsorUrls(config?.sponsorUrls),
          cooldownMinutes: config?.cooldownMinutes ?? 30,
        },
        banners: {
          homeTop,
          chapterEnd,
        },
      };
    },

    /**
     * BR-004: List all genres sorted alphabetically.
     */
    async listGenres(): Promise<GenreDto[]> {
      const genres = await db.genre.findMany({
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          slug: true,
        },
      });
      return genres;
    },

    /**
     * BR-004, BR-005, BR-006, BR-007: Paginated public story listing & unaccented Vietnamese search.
     */
    async listStories(
      query: PublicStoriesQuery,
    ): Promise<{ data: StorySummaryDto[]; meta: PaginationMeta }> {
      const where: Prisma.StoryWhereInput = {
        status: query.status ? query.status : { in: PUBLIC_STORY_STATUSES },
      };

      if (query.q && query.q.trim().length > 0) {
        const normalizedQ = normalizeVietnamese(query.q);
        if (normalizedQ.length > 0) {
          where.searchText = { contains: normalizedQ };
        }
      }

      if (query.genre && query.genre.trim().length > 0) {
        where.storyGenres = {
          some: {
            genre: {
              slug: query.genre.trim().toLowerCase(),
            },
          },
        };
      }

      if (query.featured !== undefined) {
        where.isFeatured = query.featured;
      }

      let orderBy: Prisma.StoryOrderByWithRelationInput[];
      if (query.sort === 'views') {
        orderBy = [{ totalViews: 'desc' }, { createdAt: 'desc' }];
      } else if (query.sort === 'newest') {
        orderBy = [{ createdAt: 'desc' }];
      } else {
        orderBy = [{ lastChapterAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }];
      }

      const skip = (query.page - 1) * query.limit;

      const [stories, total] = await Promise.all([
        db.story.findMany({
          where,
          orderBy,
          skip,
          take: query.limit,
          include: {
            chapters: {
              where: { isPublished: true },
              orderBy: { chapterNumber: 'desc' },
              take: 3,
              select: {
                id: true,
                chapterNumber: true,
                title: true,
                publishedAt: true,
              },
            },
            storyGenres: {
              include: {
                genre: {
                  select: {
                    id: true,
                    name: true,
                    slug: true,
                  },
                },
              },
            },
          },
        }),
        db.story.count({ where }),
      ]);

      const data: StorySummaryDto[] = stories.map((story) => ({
        id: story.id,
        title: story.title,
        slug: story.slug,
        altTitle: story.altTitle,
        author: story.author,
        coverUrl: story.coverUrl,
        status: story.status,
        isFeatured: story.isFeatured,
        totalViews: story.totalViews,
        ratingAvg: story.ratingAvg ?? 0,
        ratingCount: story.ratingCount ?? 0,
        lastChapterAt: toIsoOrNull(story.lastChapterAt),
        latestChapters: story.chapters.map((chapter) => ({
          id: chapter.id,
          chapterNumber: chapter.chapterNumber,
          title: chapter.title,
          publishedAt: toIsoOrNull(chapter.publishedAt),
        })),
        genres: story.storyGenres.map((sg) => ({
          id: sg.genre.id,
          name: sg.genre.name,
          slug: sg.genre.slug,
        })),
      }));

      return {
        data,
        meta: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
        },
      };
    },

    /**
     * BR-006, EX-003: Public story detail with published chapters sorted chapterNumber DESC.
     */
    async getStoryBySlug(slug: string): Promise<StoryDetailDto> {
      const story = await db.story.findFirst({
        where: {
          slug,
          status: { in: PUBLIC_STORY_STATUSES },
        },
        include: {
          storyGenres: {
            include: {
              genre: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                },
              },
            },
          },
          chapters: {
            where: { isPublished: true },
            orderBy: { chapterNumber: 'desc' },
            select: {
              id: true,
              chapterNumber: true,
              title: true,
              viewCount: true,
              publishedAt: true,
            },
          },
        },
      });

      if (!story) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện yêu cầu.');
      }

      return {
        id: story.id,
        title: story.title,
        slug: story.slug,
        altTitle: story.altTitle,
        author: story.author,
        description: story.description,
        coverUrl: story.coverUrl,
        status: story.status,
        isFeatured: story.isFeatured,
        totalViews: story.totalViews,
        ratingAvg: story.ratingAvg ?? 0,
        ratingCount: story.ratingCount ?? 0,
        lastChapterAt: toIsoOrNull(story.lastChapterAt),
        genres: story.storyGenres.map((sg) => ({
          id: sg.genre.id,
          name: sg.genre.name,
          slug: sg.genre.slug,
        })),
        chapters: story.chapters.map((chapter) => ({
          id: chapter.id,
          chapterNumber: chapter.chapterNumber,
          title: chapter.title,
          viewCount: chapter.viewCount,
          publishedAt: toIsoOrNull(chapter.publishedAt),
        })),
      };
    },

    /**
     * BR-006, BR-008, BR-014, EX-003: Public chapter reader with 10-minute anti-F5 view dedup & ?preload=1 bypass.
     */
    async getChapter(options: GetChapterOptions): Promise<ChapterDetailDto> {
      const story = await db.story.findFirst({
        where: {
          slug: options.slug,
          status: { in: PUBLIC_STORY_STATUSES },
        },
        select: {
          id: true,
          title: true,
          slug: true,
          coverUrl: true,
        },
      });

      if (!story) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện yêu cầu.');
      }

      const chapter = await db.chapter.findFirst({
        where: {
          storyId: story.id,
          chapterNumber: options.chapterNumber,
          isPublished: true,
        },
        include: {
          pages: {
            orderBy: { pageNumber: 'asc' },
            select: {
              id: true,
              pageNumber: true,
              imageUrl: true,
              width: true,
              height: true,
              isLocalUpload: true,
            },
          },
        },
      });

      if (!chapter) {
        throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương yêu cầu.');
      }

      const [prevChapter, nextChapter] = await Promise.all([
        db.chapter.findFirst({
          where: {
            storyId: story.id,
            isPublished: true,
            chapterNumber: { lt: chapter.chapterNumber },
          },
          orderBy: { chapterNumber: 'desc' },
          select: { chapterNumber: true },
        }),
        db.chapter.findFirst({
          where: {
            storyId: story.id,
            isPublished: true,
            chapterNumber: { gt: chapter.chapterNumber },
          },
          orderBy: { chapterNumber: 'asc' },
          select: { chapterNumber: true },
        }),
      ]);

      let viewCount = chapter.viewCount;
      if (!options.isPreload && shouldCountView(chapter.id, options.viewerKey)) {
        try {
          const today = getVietnamDay(now());
          // BR-030: daily views are upserted in the same transaction as the counters.
          await db.$transaction([
            db.chapter.update({
              where: { id: chapter.id },
              data: { viewCount: { increment: 1 } },
            }),
            db.story.update({
              where: { id: story.id },
              data: { totalViews: { increment: 1 } },
            }),
            db.storyDailyView.upsert({
              where: { storyId_day: { storyId: story.id, day: today } },
              create: { storyId: story.id, day: today, views: 1 },
              update: { views: { increment: 1 } },
            }),
          ]);
          viewCount += 1;
        } catch (err) {
          // EX-023: counting failures must never block reading the chapter.
          console.error('[view-count] failed to record chapter view', err);
        }
      }
      return {
        id: chapter.id,
        story: {
          id: story.id,
          title: story.title,
          slug: story.slug,
          coverUrl: story.coverUrl,
        },
        chapterNumber: chapter.chapterNumber,
        title: chapter.title,
        viewCount,
        publishedAt: toIsoOrNull(chapter.publishedAt),
        prevChapterNumber: prevChapter?.chapterNumber ?? null,
        nextChapterNumber: nextChapter?.chapterNumber ?? null,
        pages: chapter.pages.map((page) => ({
          id: page.id,
          pageNumber: page.pageNumber,
          imageUrl: page.imageUrl,
          width: page.width,
          height: page.height,
          isLocalUpload: page.isLocalUpload,
        })),
      };
    },
  };
}

export type PublicService = ReturnType<typeof createPublicService>;
