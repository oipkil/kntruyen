import type { PrismaClient } from '@prisma/client';
import {
  deleteLocalFiles,
  processChapterImages,
  type UploadFileInput,
} from '../lib/imageProcessor.js';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { isManagedStorageUrl } from '../lib/storage.js';
import { AppError } from '../middlewares/errorHandler.js';
import type { AuthTokenPayload, ChapterDetailDto, ChapterPageDto } from '../types/api.js';

export interface AdminChapterServiceDeps {
  prisma?: PrismaClient;
  uploadDir?: string;
  now?: () => number;
}

export interface CreateChapterInput {
  storyId: string;
  chapterNumber: number;
  title?: string | null;
  isPublished?: boolean;
}

export interface UpdateChapterInput {
  chapterNumber?: number;
  title?: string | null;
  isPublished?: boolean;
}

export type PageWriteMode = 'append' | 'replace';

export type AdminChapterDetailDto = ChapterDetailDto & { isPublished: boolean };

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2002'
  );
}

function toIsoOrNull(date: Date | null | undefined): string | null {
  return date ? date.toISOString() : null;
}

function normalizeOptionalTitle(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function assertChapterStoryOwnership(
  storyOwnerId: string | null | undefined,
  actor?: AuthTokenPayload,
): void {
  if (actor?.role === 'TRANSLATOR' && storyOwnerId !== actor.sub) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ có thể quản lý chương của truyện do mình tạo.');
  }
}

function mapPageDto(page: {
  id: string;
  pageNumber: number;
  imageUrl: string;
  width: number | null;
  height: number | null;
  isLocalUpload: boolean;
}): ChapterPageDto {
  return {
    id: page.id,
    pageNumber: page.pageNumber,
    imageUrl: page.imageUrl,
    width: page.width,
    height: page.height,
    isLocalUpload: page.isLocalUpload,
  };
}

export function createAdminChapterService(deps?: AdminChapterServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;
  const uploadDir = deps?.uploadDir;
  const now = deps?.now ?? (() => Date.now());

  async function getChapterDetailRecord(
    chapterId: string,
    actor?: AuthTokenPayload,
  ): Promise<AdminChapterDetailDto> {
    const chapter = await db.chapter.findUnique({
      where: { id: chapterId },
      include: {
        story: {
          select: {
            id: true,
            title: true,
            slug: true,
            coverUrl: true,
            ownerId: true,
          },
        },
        pages: {
          orderBy: { pageNumber: 'asc' },
        },
      },
    });

    if (!chapter) {
      throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương truyện.');
    }

    assertChapterStoryOwnership(chapter.story.ownerId, actor);

    const siblingChapters = await db.chapter.findMany({
      where: { storyId: chapter.storyId },
      orderBy: { chapterNumber: 'asc' },
      select: { id: true, chapterNumber: true },
    });

    const currentIdx = siblingChapters.findIndex((item) => item.id === chapter.id);
    const prevChapterNumber =
      currentIdx > 0 ? siblingChapters[currentIdx - 1]!.chapterNumber : null;
    const nextChapterNumber =
      currentIdx >= 0 && currentIdx < siblingChapters.length - 1
        ? siblingChapters[currentIdx + 1]!.chapterNumber
        : null;

    return {
      id: chapter.id,
      story: {
        id: chapter.story.id,
        title: chapter.story.title,
        slug: chapter.story.slug,
        coverUrl: chapter.story.coverUrl,
      },
      chapterNumber: chapter.chapterNumber,
      title: chapter.title,
      viewCount: chapter.viewCount,
      isPublished: chapter.isPublished,
      publishedAt: toIsoOrNull(chapter.publishedAt),
      prevChapterNumber,
      nextChapterNumber,
      pages: chapter.pages.map(mapPageDto),
    };
  }

  return {
    async getChapterById(id: string, actor?: AuthTokenPayload): Promise<AdminChapterDetailDto> {
      return getChapterDetailRecord(id, actor);
    },

    async createChapter(
      input: CreateChapterInput,
      actor?: AuthTokenPayload,
    ): Promise<AdminChapterDetailDto> {
      const story = await db.story.findUnique({
        where: { id: input.storyId },
        select: { id: true, ownerId: true },
      });
      if (!story) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện.');
      }
      assertChapterStoryOwnership(story.ownerId, actor);

      // EX-019: Newly created chapter has 0 pages, cannot be published immediately
      if (input.isPublished === true) {
        throw new AppError(
          400,
          'EMPTY_CHAPTER_PUBLISH',
          'Không thể xuất bản chương chưa có trang ảnh nào. Vui lòng thêm ảnh trước khi xuất bản.',
        );
      }

      const duplicate = await db.chapter.findFirst({
        where: {
          storyId: input.storyId,
          chapterNumber: input.chapterNumber,
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError(
          409,
          'DUPLICATE_RESOURCE',
          `Chương số ${input.chapterNumber} đã tồn tại trong truyện này.`,
        );
      }

      try {
        const created = await db.chapter.create({
          data: {
            storyId: input.storyId,
            chapterNumber: input.chapterNumber,
            title: normalizeOptionalTitle(input.title),
            isPublished: false,
            publishedAt: null,
          },
        });
        return getChapterDetailRecord(created.id);
      } catch (err) {
        if (isPrismaUniqueError(err)) {
          throw new AppError(
            409,
            'DUPLICATE_RESOURCE',
            `Chương số ${input.chapterNumber} đã tồn tại trong truyện này.`,
          );
        }
        throw err;
      }
    },

    async updateChapter(
      id: string,
      input: UpdateChapterInput,
      actor?: AuthTokenPayload,
    ): Promise<AdminChapterDetailDto> {
      const existing = await db.chapter.findUnique({
        where: { id },
        include: {
          story: {
            select: { ownerId: true },
          },
          pages: {
            select: { id: true },
          },
        },
      });
      if (!existing) {
        throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương truyện.');
      }
      assertChapterStoryOwnership(existing.story?.ownerId, actor);

      if (
        input.chapterNumber !== undefined &&
        input.chapterNumber !== existing.chapterNumber
      ) {
        const duplicate = await db.chapter.findFirst({
          where: {
            storyId: existing.storyId,
            chapterNumber: input.chapterNumber,
            id: { not: id },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new AppError(
            409,
            'DUPLICATE_RESOURCE',
            `Chương số ${input.chapterNumber} đã tồn tại trong truyện này.`,
          );
        }
      }

      // EX-019: Block publishing a chapter with 0 pages
      if (input.isPublished === true && existing.pages.length === 0) {
        throw new AppError(
          400,
          'EMPTY_CHAPTER_PUBLISH',
          'Không thể xuất bản chương chưa có trang ảnh nào. Vui lòng thêm ảnh trước khi xuất bản.',
        );
      }

      const isPublishingNow = input.isPublished === true && !existing.isPublished;
      const timestamp = new Date(now());

      try {
        await db.$transaction(async (tx) => {
          await tx.chapter.update({
            where: { id },
            data: {
              ...(input.chapterNumber !== undefined
                ? { chapterNumber: input.chapterNumber }
                : {}),
              ...(input.title !== undefined
                ? { title: normalizeOptionalTitle(input.title) }
                : {}),
              ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
              ...(isPublishingNow ? { publishedAt: timestamp } : {}),
            },
          });

          // BR-007 / CR-08: Update story.lastChapterAt when chapter transitions to published
          if (isPublishingNow) {
            await tx.story.update({
              where: { id: existing.storyId },
              data: { lastChapterAt: timestamp },
            });
          }
        });
      } catch (err) {
        if (isPrismaUniqueError(err)) {
          throw new AppError(
            409,
            'DUPLICATE_RESOURCE',
            `Chương số ${input.chapterNumber} đã tồn tại trong truyện này.`,
          );
        }
        throw err;
      }

      return getChapterDetailRecord(id);
    },

    async deleteChapter(id: string, actor?: AuthTokenPayload): Promise<{ deleted: true }> {
      const existing = await db.chapter.findUnique({
        where: { id },
        include: {
          story: {
            select: { ownerId: true },
          },
          pages: {
            select: {
              imageUrl: true,
              isLocalUpload: true,
            },
          },
        },
      });
      if (!existing) {
        throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương truyện.');
      }
      assertChapterStoryOwnership(existing.story?.ownerId, actor);

      const localFilesToDelete = existing.pages
        .filter((page) => page.isLocalUpload || isManagedStorageUrl(page.imageUrl))
        .map((page) => page.imageUrl);

      await db.chapter.delete({ where: { id } });

      if (localFilesToDelete.length > 0) {
        await deleteLocalFiles(localFilesToDelete, uploadDir);
      }

      return { deleted: true };
    },

    async uploadChapterPages(
      chapterId: string,
      files: readonly UploadFileInput[],
      options?: { mode?: PageWriteMode; sortByName?: boolean },
      actor?: AuthTokenPayload,
    ): Promise<ChapterPageDto[]> {
      if (files.length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Vui lòng chọn ít nhất một file ảnh.');
      }

      const existing = await db.chapter.findUnique({
        where: { id: chapterId },
        include: {
          story: {
            select: { ownerId: true },
          },
          pages: {
            orderBy: { pageNumber: 'asc' },
          },
        },
      });
      if (!existing) {
        throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương truyện.');
      }
      assertChapterStoryOwnership(existing.story?.ownerId, actor);

      const mode: PageWriteMode = options?.mode ?? 'replace';

      // BR-009 / BR-010 / BR-011 / EX-016: Validate, natural sort, resize, slice, convert to .webp
      const processed = await processChapterImages(files, {
        uploadDir,
        sortByName: options?.sortByName,
      });

      const oldLocalFilesToDelete =
        mode === 'replace'
          ? existing.pages
              .filter((page) => page.isLocalUpload || isManagedStorageUrl(page.imageUrl))
              .map((page) => page.imageUrl)
          : [];

      try {
        const pages = await db.$transaction(async (tx) => {
          let startPageNumber = 1;

          if (mode === 'replace') {
            await tx.chapterPage.deleteMany({ where: { chapterId } });
          } else {
            const maxPageNumber = existing.pages.reduce(
              (max, page) => (page.pageNumber > max ? page.pageNumber : max),
              0,
            );
            startPageNumber = maxPageNumber + 1;
          }

          await tx.chapterPage.createMany({
            data: processed.map((item, idx) => ({
              chapterId,
              pageNumber: startPageNumber + idx,
              imageUrl: item.imageUrl,
              width: item.width,
              height: item.height,
              isLocalUpload: true,
            })),
          });

          return tx.chapterPage.findMany({
            where: { chapterId },
            orderBy: { pageNumber: 'asc' },
          });
        });

        if (oldLocalFilesToDelete.length > 0) {
          await deleteLocalFiles(oldLocalFilesToDelete, uploadDir);
        }

        return pages.map(mapPageDto);
      } catch (err) {
        // Roll back newly written .webp files if DB transaction fails
        await deleteLocalFiles(
          processed.map((item) => item.imageUrl),
          uploadDir,
        );
        throw err;
      }
    },

    async setChapterPageUrls(
      chapterId: string,
      urls: string[],
      mode: PageWriteMode = 'replace',
      actor?: AuthTokenPayload,
    ): Promise<ChapterPageDto[]> {
      const existing = await db.chapter.findUnique({
        where: { id: chapterId },
        include: {
          story: {
            select: { ownerId: true },
          },
          pages: {
            orderBy: { pageNumber: 'asc' },
          },
        },
      });
      if (!existing) {
        throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương truyện.');
      }
      assertChapterStoryOwnership(existing.story?.ownerId, actor);

      const oldLocalFilesToDelete =
        mode === 'replace'
          ? existing.pages
              .filter((page) => page.isLocalUpload || isManagedStorageUrl(page.imageUrl))
              .map((page) => page.imageUrl)
          : [];

      const pages = await db.$transaction(async (tx) => {
        let startPageNumber = 1;

        if (mode === 'replace') {
          await tx.chapterPage.deleteMany({ where: { chapterId } });
        } else {
          const maxPageNumber = existing.pages.reduce(
            (max, page) => (page.pageNumber > max ? page.pageNumber : max),
            0,
          );
          startPageNumber = maxPageNumber + 1;
        }

        await tx.chapterPage.createMany({
          data: urls.map((url, idx) => ({
            chapterId,
            pageNumber: startPageNumber + idx,
            imageUrl: url,
            width: null,
            height: null,
            isLocalUpload: false,
          })),
        });

        return tx.chapterPage.findMany({
          where: { chapterId },
          orderBy: { pageNumber: 'asc' },
        });
      });

      if (oldLocalFilesToDelete.length > 0) {
        await deleteLocalFiles(oldLocalFilesToDelete, uploadDir);
      }

      return pages.map(mapPageDto);
    },

    async reorderChapterPages(
      chapterId: string,
      pageIds: string[],
      actor?: AuthTokenPayload,
    ): Promise<ChapterPageDto[]> {
      const existing = await db.chapter.findUnique({
        where: { id: chapterId },
        include: {
          story: {
            select: { ownerId: true },
          },
          pages: {
            orderBy: { pageNumber: 'asc' },
          },
        },
      });
      if (!existing) {
        throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương truyện.');
      }
      assertChapterStoryOwnership(existing.story?.ownerId, actor);

      if (existing.isPublished && pageIds.length === 0) {
        throw new AppError(
          400,
          'EMPTY_CHAPTER_PUBLISH',
          'Không thể xoá toàn bộ trang ảnh của chương đang xuất bản.',
        );
      }

      const uniqueIds = new Set(pageIds);
      if (uniqueIds.size !== pageIds.length) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Danh sách pageIds chứa phần tử trùng lặp.');
      }

      const existingMap = new Map(existing.pages.map((page) => [page.id, page]));
      for (const pageId of pageIds) {
        if (!existingMap.has(pageId)) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            `Trang ảnh ${pageId} không thuộc chương này.`,
          );
        }
      }

      const removedPages = existing.pages.filter((page) => !uniqueIds.has(page.id));
      const removedLocalFiles = removedPages
        .filter((page) => page.isLocalUpload || isManagedStorageUrl(page.imageUrl))
        .map((page) => page.imageUrl);

      const pages = await db.$transaction(async (tx) => {
        if (removedPages.length > 0) {
          await tx.chapterPage.deleteMany({
            where: {
              id: { in: removedPages.map((p) => p.id) },
            },
          });
        }

        // Two-pass renumbering avoids UNIQUE(chapter_id, page_number) collisions in PostgreSQL
        for (let idx = 0; idx < pageIds.length; idx += 1) {
          await tx.chapterPage.update({
            where: { id: pageIds[idx]! },
            data: { pageNumber: -(idx + 1) },
          });
        }

        for (let idx = 0; idx < pageIds.length; idx += 1) {
          await tx.chapterPage.update({
            where: { id: pageIds[idx]! },
            data: { pageNumber: idx + 1 },
          });
        }

        return tx.chapterPage.findMany({
          where: { chapterId },
          orderBy: { pageNumber: 'asc' },
        });
      });

      if (removedLocalFiles.length > 0) {
        await deleteLocalFiles(removedLocalFiles, uploadDir);
      }

      return pages.map(mapPageDto);
    },
  };
}

export type AdminChapterService = ReturnType<typeof createAdminChapterService>;
