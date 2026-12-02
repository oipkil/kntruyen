import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type { ReadingHistoryItemDto } from '../types/api.js';

const MAX_HISTORY_ITEMS = 100;

export interface UpsertHistoryInput {
  userId: string;
  storyId: string;
  lastChapterId: string;
  pageIndex: number;
  scrollPercent: number;
  readChapterIds?: string[];
  updatedAt?: string;
}

export interface SyncHistoryItemInput {
  storyId: string;
  lastChapterId: string;
  pageIndex: number;
  scrollPercent: number;
  readChapterIds: string[];
  updatedAt: string;
}

export interface HistoryServiceDeps {
  prisma?: PrismaClient;
}

interface HistoryRowWithRelations {
  storyId: string;
  lastChapterId: string;
  pageIndex: number;
  scrollPercent: number;
  readChapterIds: Prisma.JsonValue;
  updatedAt: Date;
  story: {
    title: string;
    slug: string;
    coverUrl: string | null;
  };
  lastChapter: {
    chapterNumber: number;
  };
}

function parseReadChapterIds(raw: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((id): id is string => typeof id === 'string');
}

function toReadingHistoryDto(row: HistoryRowWithRelations): ReadingHistoryItemDto {
  return {
    storyId: row.storyId,
    story: {
      title: row.story.title,
      slug: row.story.slug,
      coverUrl: row.story.coverUrl,
    },
    lastChapterId: row.lastChapterId,
    lastChapterNumber: row.lastChapter.chapterNumber,
    pageIndex: row.pageIndex,
    scrollPercent: row.scrollPercent,
    readChapterIds: parseReadChapterIds(row.readChapterIds),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function createHistoryService(deps?: HistoryServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;

  async function listForUser(
    client: Pick<PrismaClient, 'readingHistory'>,
    userId: string,
  ): Promise<ReadingHistoryItemDto[]> {
    const rows = await client.readingHistory.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: MAX_HISTORY_ITEMS,
      include: {
        story: {
          select: {
            title: true,
            slug: true,
            coverUrl: true,
          },
        },
        lastChapter: {
          select: {
            chapterNumber: true,
          },
        },
      },
    });

    return rows.map(toReadingHistoryDto);
  }

  return {
    /**
     * BR-015, BR-016: List up to 100 reading history items ordered by updatedAt DESC.
     */
    async getHistory(userId: string): Promise<ReadingHistoryItemDto[]> {
      return listForUser(db, userId);
    },

    /**
     * BR-015: Upsert reading progress for a single story, unioning readChapterIds.
     */
    async upsertHistory(input: UpsertHistoryInput): Promise<ReadingHistoryItemDto> {
      const story = await db.story.findUnique({
        where: { id: input.storyId },
        select: { id: true },
      });
      if (!story) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện yêu cầu.');
      }

      const lastChapter = await db.chapter.findFirst({
        where: { id: input.lastChapterId, storyId: input.storyId },
        select: { id: true },
      });
      if (!lastChapter) {
        throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương yêu cầu.');
      }

      const candidateReadIds = Array.from(
        new Set([input.lastChapterId, ...(input.readChapterIds ?? [])]),
      );

      const validChapters = await db.chapter.findMany({
        where: {
          storyId: input.storyId,
          id: { in: candidateReadIds },
        },
        select: { id: true },
      });
      const validReadIds = validChapters.map((c) => c.id);

      const existing = await db.readingHistory.findUnique({
        where: {
          userId_storyId: {
            userId: input.userId,
            storyId: input.storyId,
          },
        },
        select: { readChapterIds: true },
      });

      const mergedReadIds = Array.from(
        new Set([...parseReadChapterIds(existing?.readChapterIds), ...validReadIds]),
      );

      const updatedAt = input.updatedAt ? new Date(input.updatedAt) : new Date();

      const saved = await db.readingHistory.upsert({
        where: {
          userId_storyId: {
            userId: input.userId,
            storyId: input.storyId,
          },
        },
        create: {
          userId: input.userId,
          storyId: input.storyId,
          lastChapterId: input.lastChapterId,
          pageIndex: input.pageIndex,
          scrollPercent: input.scrollPercent,
          readChapterIds: mergedReadIds,
          updatedAt,
        },
        update: {
          lastChapterId: input.lastChapterId,
          pageIndex: input.pageIndex,
          scrollPercent: input.scrollPercent,
          readChapterIds: mergedReadIds,
          updatedAt,
        },
        include: {
          story: {
            select: {
              title: true,
              slug: true,
              coverUrl: true,
            },
          },
          lastChapter: {
            select: {
              chapterNumber: true,
            },
          },
        },
      });

      return toReadingHistoryDto(saved);
    },

    /**
     * BR-018, EX-020, CR-08: Merge localStorage reading history with DB inside a transaction,
     * keeping the newer updatedAt's position, unioning valid readChapterIds, and ignoring orphan records.
     */
    async syncHistory(
      userId: string,
      items: SyncHistoryItemInput[],
    ): Promise<ReadingHistoryItemDto[]> {
      if (items.length === 0) {
        return listForUser(db, userId);
      }

      // Deduplicate incoming items by storyId (keep newest updatedAt + union readChapterIds)
      const dedupedMap = new Map<string, SyncHistoryItemInput>();
      for (const item of items) {
        const existing = dedupedMap.get(item.storyId);
        if (!existing) {
          dedupedMap.set(item.storyId, {
            ...item,
            readChapterIds: Array.from(new Set(item.readChapterIds)),
          });
          continue;
        }
        const unionReadIds = Array.from(
          new Set([...existing.readChapterIds, ...item.readChapterIds]),
        );
        const itemTime = new Date(item.updatedAt).getTime();
        const existingTime = new Date(existing.updatedAt).getTime();
        if (itemTime > existingTime) {
          dedupedMap.set(item.storyId, { ...item, readChapterIds: unionReadIds });
        } else {
          dedupedMap.set(item.storyId, { ...existing, readChapterIds: unionReadIds });
        }
      }

      const incomingItems = Array.from(dedupedMap.values());

      return db.$transaction(async (tx) => {
        const requestedStoryIds = incomingItems.map((item) => item.storyId);
        const existingStories = await tx.story.findMany({
          where: { id: { in: requestedStoryIds } },
          select: { id: true },
        });
        const validStoryIds = new Set(existingStories.map((s) => s.id));

        const validItems = incomingItems.filter((item) => validStoryIds.has(item.storyId));
        if (validItems.length === 0) {
          return listForUser(tx, userId);
        }

        const candidateChapterIds = Array.from(
          new Set(
            validItems.flatMap((item) => [item.lastChapterId, ...item.readChapterIds]),
          ),
        );

        const existingChapters = await tx.chapter.findMany({
          where: { id: { in: candidateChapterIds } },
          select: { id: true, storyId: true },
        });
        const chapterStoryMap = new Map<string, string>(
          existingChapters.map((chapter) => [chapter.id, chapter.storyId]),
        );

        const existingHistories = await tx.readingHistory.findMany({
          where: {
            userId,
            storyId: { in: validItems.map((item) => item.storyId) },
          },
        });
        const dbHistoryMap = new Map(existingHistories.map((h) => [h.storyId, h]));

        for (const item of validItems) {
          const isLocalLastChapterValid =
            chapterStoryMap.get(item.lastChapterId) === item.storyId;

          const localValidReadIds = Array.from(
            new Set(
              [...item.readChapterIds, item.lastChapterId].filter(
                (chapterId) => chapterStoryMap.get(chapterId) === item.storyId,
              ),
            ),
          );

          const localUpdatedAt = new Date(item.updatedAt);
          const dbRecord = dbHistoryMap.get(item.storyId);

          if (!dbRecord) {
            if (!isLocalLastChapterValid) {
              // EX-020: Skip orphan chapter safely
              continue;
            }
            await tx.readingHistory.create({
              data: {
                userId,
                storyId: item.storyId,
                lastChapterId: item.lastChapterId,
                pageIndex: item.pageIndex,
                scrollPercent: item.scrollPercent,
                readChapterIds: localValidReadIds,
                updatedAt: localUpdatedAt,
              },
            });
            continue;
          }

          const dbReadIds = parseReadChapterIds(dbRecord.readChapterIds);
          const mergedReadIds = Array.from(new Set([...dbReadIds, ...localValidReadIds]));
          const useLocalPosition =
            localUpdatedAt.getTime() > dbRecord.updatedAt.getTime() && isLocalLastChapterValid;

          await tx.readingHistory.update({
            where: { id: dbRecord.id },
            data: {
              lastChapterId: useLocalPosition ? item.lastChapterId : dbRecord.lastChapterId,
              pageIndex: useLocalPosition ? item.pageIndex : dbRecord.pageIndex,
              scrollPercent: useLocalPosition ? item.scrollPercent : dbRecord.scrollPercent,
              readChapterIds: mergedReadIds,
              updatedAt: useLocalPosition ? localUpdatedAt : dbRecord.updatedAt,
            },
          });
        }

        return listForUser(tx, userId);
      });
    },
  };
}

export type HistoryService = ReturnType<typeof createHistoryService>;
