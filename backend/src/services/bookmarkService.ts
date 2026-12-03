import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type { BookmarkDto, GenreDto, StoryStatus, StorySummaryDto } from '../types/api.js';

export const MAX_BOOKMARK_ITEMS = 200;
const PUBLIC_STORY_STATUSES: StoryStatus[] = ['ONGOING', 'COMPLETED'];

export interface SyncBookmarkItemInput {
  storyId: string;
  createdAt: string;
}

export interface BookmarkServiceDeps {
  prisma?: PrismaClient;
}

export interface StoryRowForSummary {
  id: string;
  title: string;
  slug: string;
  altTitle: string | null;
  author: string | null;
  coverUrl: string | null;
  status: StoryStatus;
  isFeatured: boolean;
  totalViews: number;
  ratingAvg?: number;
  ratingCount?: number;
  lastChapterAt: Date | null;
  chapters: Array<{
    id: string;
    chapterNumber: number;
    title: string | null;
    publishedAt: Date | null;
  }>;
  storyGenres: Array<{
    genre: GenreDto;
  }>;
}

export const SUMMARY_STORY_INCLUDE = {
  chapters: {
    where: { isPublished: true },
    orderBy: { chapterNumber: 'desc' },
    take: 3,
    select: { id: true, chapterNumber: true, title: true, publishedAt: true },
  },
  storyGenres: {
    include: {
      genre: {
        select: { id: true, name: true, slug: true },
      },
    },
  },
} as const;

export function toStorySummaryDto(story: StoryRowForSummary): StorySummaryDto {
  return {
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
    lastChapterAt: story.lastChapterAt ? story.lastChapterAt.toISOString() : null,
    latestChapters: story.chapters.map((chapter) => ({
      id: chapter.id,
      chapterNumber: chapter.chapterNumber,
      title: chapter.title,
      publishedAt: chapter.publishedAt ? chapter.publishedAt.toISOString() : null,
    })),
    genres: story.storyGenres.map((sg) => ({
      id: sg.genre.id,
      name: sg.genre.name,
      slug: sg.genre.slug,
    })),
  };
}

interface BookmarkRow {
  storyId: string;
  createdAt: Date;
  story: StoryRowForSummary;
}

type Db = Pick<PrismaClient, 'bookmark' | 'readingHistory'>;

export function createBookmarkService(deps?: BookmarkServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;

  async function listForUser(client: Db, userId: string): Promise<BookmarkDto[]> {
    // BR-027: bookmarks of hidden stories are not shown but not deleted.
    const rows = (await client.bookmark.findMany({
      where: { userId, story: { status: { in: PUBLIC_STORY_STATUSES } } },
      orderBy: { createdAt: 'desc' },
      take: MAX_BOOKMARK_ITEMS,
      include: { story: { include: SUMMARY_STORY_INCLUDE } },
    })) as unknown as BookmarkRow[];

    if (rows.length === 0) {
      return [];
    }

    const histories = await client.readingHistory.findMany({
      where: { userId, storyId: { in: rows.map((row) => row.storyId) } },
      select: { storyId: true, updatedAt: true },
    });
    const historyByStory = new Map(histories.map((h) => [h.storyId, h.updatedAt]));

    return rows.map((row) => {
      const readAt = historyByStory.get(row.storyId);
      const hasNewChapter =
        readAt !== undefined &&
        row.story.lastChapterAt !== null &&
        row.story.lastChapterAt.getTime() > readAt.getTime();
      return {
        storyId: row.storyId,
        createdAt: row.createdAt.toISOString(),
        hasNewChapter,
        story: toStorySummaryDto(row.story),
      };
    });
  }

  return {
    /** UC-14: list bookmarks, newest first (max 200). */
    async list(userId: string): Promise<BookmarkDto[]> {
      return listForUser(db, userId);
    },

    /** BR-027: idempotent follow of a public story. */
    async add(userId: string, storyId: string): Promise<BookmarkDto> {
      const story = await db.story.findFirst({
        where: { id: storyId, status: { in: PUBLIC_STORY_STATUSES } },
        select: { id: true },
      });
      if (!story) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện yêu cầu.');
      }

      const [row, history] = await Promise.all([
        db.bookmark.upsert({
          where: { userId_storyId: { userId, storyId } },
          create: { userId, storyId },
          update: {},
          include: { story: { include: SUMMARY_STORY_INCLUDE } },
        }) as unknown as Promise<BookmarkRow>,
        db.readingHistory.findFirst({
          where: { userId, storyId },
          select: { updatedAt: true },
        }),
      ]);

      const hasNewChapter =
        history !== null &&
        row.story.lastChapterAt !== null &&
        row.story.lastChapterAt.getTime() > history.updatedAt.getTime();

      return {
        storyId: row.storyId,
        createdAt: row.createdAt.toISOString(),
        hasNewChapter,
        story: toStorySummaryDto(row.story),
      };
    },

    /** Idempotent unfollow. */
    async remove(userId: string, storyId: string): Promise<{ deleted: true }> {
      await db.bookmark.deleteMany({ where: { userId, storyId } });
      return { deleted: true };
    },

    /** BR-029: union by storyId, keep earlier createdAt, skip unknown stories, in a transaction. */
    async sync(userId: string, items: SyncBookmarkItemInput[]): Promise<BookmarkDto[]> {
      if (items.length > MAX_BOOKMARK_ITEMS) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Tối đa đồng bộ 200 truyện mỗi lần.');
      }

      const incoming = new Map<string, Date>();
      for (const item of items) {
        const createdAt = new Date(item.createdAt);
        const prev = incoming.get(item.storyId);
        if (!prev || createdAt.getTime() < prev.getTime()) {
          incoming.set(item.storyId, createdAt);
        }
      }

      return db.$transaction(async (tx) => {
        const storyIds = [...incoming.keys()];
        const stories = await tx.story.findMany({
          where: { id: { in: storyIds }, status: { in: PUBLIC_STORY_STATUSES } },
          select: { id: true },
        });
        const validIds = new Set(stories.map((s) => s.id));

        const existing = await tx.bookmark.findMany({
          where: { userId, storyId: { in: storyIds } },
          select: { storyId: true, createdAt: true },
        });
        const existingByStory = new Map(existing.map((b) => [b.storyId, b.createdAt]));

        for (const [storyId, createdAt] of incoming) {
          if (!validIds.has(storyId)) {
            continue;
          }
          const current = existingByStory.get(storyId);
          if (current === undefined) {
            await tx.bookmark.create({ data: { userId, storyId, createdAt } });
          } else if (createdAt.getTime() < current.getTime()) {
            await tx.bookmark.update({
              where: { userId_storyId: { userId, storyId } },
              data: { createdAt },
            });
          }
        }

        return listForUser(tx, userId);
      });
    },
  };
}

export type BookmarkService = ReturnType<typeof createBookmarkService>;
