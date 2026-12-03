import type { Prisma, PrismaClient } from '@prisma/client';
import { deleteLocalFiles, processCoverImage } from '../lib/imageProcessor.js';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { isManagedStorageUrl } from '../lib/storage.js';
import { buildSearchText, normalizeVietnamese, slugify } from '../lib/text.js';
import { AppError } from '../middlewares/errorHandler.js';
import type {
  AuthTokenPayload,
  GenreDto,
  PaginationMeta,
  StoryDetailDto,
  StoryStatus,
  StorySummaryDto,
} from '../types/api.js';

export interface AdminStoryServiceDeps {
  prisma?: PrismaClient;
  uploadDir?: string;
}

export interface AdminListStoriesInput {
  q?: string;
  status?: StoryStatus;
  page: number;
  limit: number;
}

export interface CreateStoryInput {
  title: string;
  altTitle?: string | null;
  author?: string | null;
  description?: string | null;
  status?: StoryStatus;
  isFeatured?: boolean;
  coverUrl?: string | null;
  genreIds?: string[];
}

export interface UpdateStoryInput {
  title?: string;
  altTitle?: string | null;
  author?: string | null;
  description?: string | null;
  status?: StoryStatus;
  isFeatured?: boolean;
  coverUrl?: string | null;
  genreIds?: string[];
}

export type AdminStoryDetailDto = StoryDetailDto & { genreIds: string[] };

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

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function assertStoryOwnership(
  storyOwnerId: string | null | undefined,
  actor?: AuthTokenPayload,
): void {
  if (actor?.role === 'TRANSLATOR' && storyOwnerId !== actor.sub) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ có thể quản lý truyện do mình tạo.');
  }
}

export function createAdminStoryService(deps?: AdminStoryServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;
  const uploadDir = deps?.uploadDir;

  async function generateUniqueStorySlug(title: string): Promise<string> {
    const base = slugify(title) || 'story';
    let candidate = base;
    let suffix = 2;

    for (;;) {
      const existing = await db.story.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!existing) {
        return candidate;
      }
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
  }

  async function assertValidGenreIds(genreIds: string[]): Promise<string[]> {
    const uniqueIds = Array.from(new Set(genreIds));
    if (uniqueIds.length === 0) {
      return [];
    }

    const found = await db.genre.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true },
    });

    if (found.length !== uniqueIds.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Một hoặc nhiều thể loại không tồn tại.');
    }

    return uniqueIds;
  }

  async function getStoryDetailRecord(storyId: string): Promise<AdminStoryDetailDto> {
    const story = await db.story.findUnique({
      where: { id: storyId },
      include: {
        storyGenres: {
          include: {
            genre: true,
          },
        },
        chapters: {
          orderBy: { chapterNumber: 'desc' },
          select: {
            id: true,
            chapterNumber: true,
            title: true,
            viewCount: true,
            isPublished: true,
            publishedAt: true,
          },
        },
      },
    });

    if (!story) {
      throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện.');
    }

    const genres: GenreDto[] = story.storyGenres
      .map((sg) => ({
        id: sg.genre.id,
        name: sg.genre.name,
        slug: sg.genre.slug,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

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
      ownerId: story.ownerId ?? null,
      lastChapterAt: toIsoOrNull(story.lastChapterAt),
      genres,
      genreIds: genres.map((g) => g.id),
      chapters: story.chapters.map((ch) => ({
        id: ch.id,
        chapterNumber: ch.chapterNumber,
        title: ch.title,
        viewCount: ch.viewCount,
        isPublished: ch.isPublished,
        publishedAt: toIsoOrNull(ch.publishedAt),
      })),
    };
  }

  return {
    // -------------------------------------------------------------------------
    // Genres CRUD
    // -------------------------------------------------------------------------

    async createGenre(name: string): Promise<GenreDto> {
      const trimmedName = name.trim();
      const slug = slugify(trimmedName);
      if (!slug) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Tên thể loại không hợp lệ.');
      }

      const duplicate = await db.genre.findFirst({
        where: {
          OR: [{ name: trimmedName }, { slug }],
        },
      });
      if (duplicate) {
        throw new AppError(
          409,
          'DUPLICATE_RESOURCE',
          `Thể loại "${trimmedName}" đã tồn tại.`,
        );
      }

      try {
        const created = await db.genre.create({
          data: {
            name: trimmedName,
            slug,
          },
        });
        return {
          id: created.id,
          name: created.name,
          slug: created.slug,
        };
      } catch (err) {
        if (isPrismaUniqueError(err)) {
          throw new AppError(
            409,
            'DUPLICATE_RESOURCE',
            `Thể loại "${trimmedName}" đã tồn tại.`,
          );
        }
        throw err;
      }
    },

    async updateGenre(id: string, name: string): Promise<GenreDto> {
      const existing = await db.genre.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'GENRE_NOT_FOUND', 'Không tìm thấy thể loại.');
      }

      const trimmedName = name.trim();
      const slug = slugify(trimmedName);
      if (!slug) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Tên thể loại không hợp lệ.');
      }

      const duplicate = await db.genre.findFirst({
        where: {
          AND: [
            { id: { not: id } },
            { OR: [{ name: trimmedName }, { slug }] },
          ],
        },
      });
      if (duplicate) {
        throw new AppError(
          409,
          'DUPLICATE_RESOURCE',
          `Thể loại "${trimmedName}" đã tồn tại.`,
        );
      }

      try {
        const updated = await db.genre.update({
          where: { id },
          data: {
            name: trimmedName,
            slug,
          },
        });
        return {
          id: updated.id,
          name: updated.name,
          slug: updated.slug,
        };
      } catch (err) {
        if (isPrismaUniqueError(err)) {
          throw new AppError(
            409,
            'DUPLICATE_RESOURCE',
            `Thể loại "${trimmedName}" đã tồn tại.`,
          );
        }
        throw err;
      }
    },

    async deleteGenre(id: string): Promise<{ deleted: true }> {
      const existing = await db.genre.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'GENRE_NOT_FOUND', 'Không tìm thấy thể loại.');
      }

      await db.genre.delete({ where: { id } });
      return { deleted: true };
    },

    // -------------------------------------------------------------------------
    // Stories CRUD & Cover Upload
    // -------------------------------------------------------------------------

    async listStories(
      input: AdminListStoriesInput,
      actor?: AuthTokenPayload,
    ): Promise<{ data: StorySummaryDto[]; meta: PaginationMeta }> {
      const where: Prisma.StoryWhereInput = {};

      if (actor?.role === 'TRANSLATOR') {
        where.ownerId = actor.sub;
      }

      if (input.status) {
        where.status = input.status;
      }

      if (input.q && input.q.trim().length > 0) {
        const normalizedQ = normalizeVietnamese(input.q);
        if (normalizedQ.length > 0) {
          where.searchText = { contains: normalizedQ };
        }
      }

      const skip = (input.page - 1) * input.limit;

      const [total, stories] = await Promise.all([
        db.story.count({ where }),
        db.story.findMany({
          where,
          orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
          skip,
          take: input.limit,
          include: {
            storyGenres: {
              include: { genre: true },
            },
            chapters: {
              orderBy: { chapterNumber: 'desc' },
              take: 3,
              select: {
                id: true,
                chapterNumber: true,
                title: true,
                publishedAt: true,
              },
            },
          },
        }),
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
        ownerId: story.ownerId ?? null,
        lastChapterAt: toIsoOrNull(story.lastChapterAt),
        latestChapters: story.chapters.map((ch) => ({
          id: ch.id,
          chapterNumber: ch.chapterNumber,
          title: ch.title,
          publishedAt: toIsoOrNull(ch.publishedAt),
        })),
        genres: story.storyGenres
          .map((sg) => ({
            id: sg.genre.id,
            name: sg.genre.name,
            slug: sg.genre.slug,
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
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

    async getStoryById(id: string, actor?: AuthTokenPayload): Promise<AdminStoryDetailDto> {
      const detail = await getStoryDetailRecord(id);
      assertStoryOwnership(detail.ownerId, actor);
      return detail;
    },

    async createStory(
      input: CreateStoryInput,
      actor?: AuthTokenPayload,
    ): Promise<StoryDetailDto> {
      const title = input.title.trim();
      const altTitle = normalizeOptionalText(input.altTitle);
      const author = normalizeOptionalText(input.author);
      const description = normalizeOptionalText(input.description);
      const coverUrl = normalizeOptionalText(input.coverUrl);

      const validGenreIds = await assertValidGenreIds(input.genreIds ?? []);
      const slug = await generateUniqueStorySlug(title);
      const searchText = buildSearchText(title, altTitle, author);
      const ownerId = actor?.role === 'TRANSLATOR' ? actor.sub : null;

      const created = await db.$transaction(async (tx) => {
        const story = await tx.story.create({
          data: {
            title,
            slug,
            altTitle,
            author,
            description,
            coverUrl,
            searchText,
            ownerId,
            status: input.status ?? 'ONGOING',
            isFeatured: input.isFeatured ?? false,
          },
        });

        if (validGenreIds.length > 0) {
          await tx.storyGenre.createMany({
            data: validGenreIds.map((genreId) => ({
              storyId: story.id,
              genreId,
            })),
          });
        }

        return story;
      });

      const detail = await getStoryDetailRecord(created.id);
      return {
        id: detail.id,
        title: detail.title,
        slug: detail.slug,
        altTitle: detail.altTitle,
        author: detail.author,
        description: detail.description,
        coverUrl: detail.coverUrl,
        status: detail.status,
        isFeatured: detail.isFeatured,
        totalViews: detail.totalViews,
        ratingAvg: detail.ratingAvg,
        ratingCount: detail.ratingCount,
        ownerId: detail.ownerId,
        lastChapterAt: detail.lastChapterAt,
        genres: detail.genres,
        chapters: detail.chapters,
      };
    },

    async updateStory(
      id: string,
      input: UpdateStoryInput,
      actor?: AuthTokenPayload,
    ): Promise<StoryDetailDto> {
      const existing = await db.story.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện.');
      }
      assertStoryOwnership(existing.ownerId, actor);

      const validGenreIds =
        input.genreIds !== undefined ? await assertValidGenreIds(input.genreIds) : undefined;

      const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
      const nextAltTitle =
        input.altTitle !== undefined ? normalizeOptionalText(input.altTitle) : existing.altTitle;
      const nextAuthor =
        input.author !== undefined ? normalizeOptionalText(input.author) : existing.author;
      const nextDescription =
        input.description !== undefined
          ? normalizeOptionalText(input.description)
          : existing.description;
      const nextCoverUrl =
        input.coverUrl !== undefined ? normalizeOptionalText(input.coverUrl) : existing.coverUrl;

      const nextSearchText = buildSearchText(nextTitle, nextAltTitle, nextAuthor);

      const oldLocalCoverToDelete =
        input.coverUrl !== undefined &&
        existing.coverUrl &&
        isManagedStorageUrl(existing.coverUrl) &&
        existing.coverUrl !== nextCoverUrl
          ? existing.coverUrl
          : null;

      await db.$transaction(async (tx) => {
        await tx.story.update({
          where: { id },
          data: {
            title: nextTitle,
            altTitle: nextAltTitle,
            author: nextAuthor,
            description: nextDescription,
            coverUrl: nextCoverUrl,
            searchText: nextSearchText,
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
          },
        });

        if (validGenreIds !== undefined) {
          await tx.storyGenre.deleteMany({ where: { storyId: id } });
          if (validGenreIds.length > 0) {
            await tx.storyGenre.createMany({
              data: validGenreIds.map((genreId) => ({
                storyId: id,
                genreId,
              })),
            });
          }
        }
      });

      if (oldLocalCoverToDelete) {
        await deleteLocalFiles([oldLocalCoverToDelete], uploadDir);
      }

      const detail = await getStoryDetailRecord(id);
      return {
        id: detail.id,
        title: detail.title,
        slug: detail.slug,
        altTitle: detail.altTitle,
        author: detail.author,
        description: detail.description,
        coverUrl: detail.coverUrl,
        status: detail.status,
        isFeatured: detail.isFeatured,
        totalViews: detail.totalViews,
        ratingAvg: detail.ratingAvg,
        ratingCount: detail.ratingCount,
        ownerId: detail.ownerId,
        lastChapterAt: detail.lastChapterAt,
        genres: detail.genres,
        chapters: detail.chapters,
      };
    },

    async uploadStoryCover(
      id: string,
      buffer: Buffer,
      actor?: AuthTokenPayload,
    ): Promise<{ coverUrl: string }> {
      const existing = await db.story.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện.');
      }
      assertStoryOwnership(existing.ownerId, actor);

      const processed = await processCoverImage(buffer, { uploadDir });

      try {
        await db.story.update({
          where: { id },
          data: { coverUrl: processed.imageUrl },
        });
      } catch (err) {
        await deleteLocalFiles([processed.imageUrl], uploadDir);
        throw err;
      }

      if (existing.coverUrl && isManagedStorageUrl(existing.coverUrl)) {
        await deleteLocalFiles([existing.coverUrl], uploadDir);
      }

      return { coverUrl: processed.imageUrl };
    },

    async deleteStory(id: string, actor?: AuthTokenPayload): Promise<{ deleted: true }> {
      const existing = await db.story.findUnique({
        where: { id },
        include: {
          chapters: {
            include: {
              pages: {
                select: {
                  imageUrl: true,
                  isLocalUpload: true,
                },
              },
            },
          },
        },
      });

      if (!existing) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện.');
      }
      assertStoryOwnership(existing.ownerId, actor);

      const filesToDelete: string[] = [];
      if (existing.coverUrl && isManagedStorageUrl(existing.coverUrl)) {
        filesToDelete.push(existing.coverUrl);
      }

      for (const chapter of existing.chapters) {
        for (const page of chapter.pages) {
          if (page.isLocalUpload || isManagedStorageUrl(page.imageUrl)) {
            filesToDelete.push(page.imageUrl);
          }
        }
      }

      await db.story.delete({ where: { id } });

      if (filesToDelete.length > 0) {
        await deleteLocalFiles(filesToDelete, uploadDir);
      }

      return { deleted: true };
    },
  };
}

export type AdminStoryService = ReturnType<typeof createAdminStoryService>;
