import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type {
  AuthTokenPayload,
  CommentDto,
  CommentPaginationMeta,
  StoryStatus,
  UserRole,
} from '../types/api.js';

export const COMMENT_RATE_LIMIT_MS = 15 * 1000; // BR-020: 15 seconds per user
const PUBLIC_STORY_STATUSES: StoryStatus[] = ['ONGOING', 'COMPLETED'];

export interface ListCommentsInput {
  chapterId: string;
  page: number;
  limit: number;
}

export interface CreateCommentInput {
  chapterId: string;
  userId: string;
  content: string;
}

export interface CommentServiceDeps {
  prisma?: PrismaClient;
  now?: () => number;
}

function toCommentDto(row: {
  id: string;
  chapterId: string;
  content: string;
  createdAt: Date;
  user: {
    id: string;
    displayName: string;
    role: UserRole;
  };
}): CommentDto {
  return {
    id: row.id,
    chapterId: row.chapterId,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    user: {
      id: row.user.id,
      displayName: row.user.displayName,
      role: row.user.role,
    },
  };
}

export function createCommentService(deps?: CommentServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;
  const now = deps?.now ?? (() => Date.now());

  async function assertPublicChapterExists(chapterId: string): Promise<void> {
    const chapter = await db.chapter.findFirst({
      where: {
        id: chapterId,
        isPublished: true,
        story: {
          status: { in: PUBLIC_STORY_STATUSES },
        },
      },
      select: { id: true },
    });

    if (!chapter) {
      throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương yêu cầu.');
    }
  }

  return {
    /**
     * BR-004, BR-021: List comments for a chapter, newest first (createdAt DESC), paginated.
     */
    async listComments(
      input: ListCommentsInput,
    ): Promise<{ data: CommentDto[]; meta: CommentPaginationMeta }> {
      await assertPublicChapterExists(input.chapterId);

      const skip = (input.page - 1) * input.limit;

      const [comments, total] = await Promise.all([
        db.comment.findMany({
          where: { chapterId: input.chapterId },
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
          },
        }),
        db.comment.count({ where: { chapterId: input.chapterId } }),
      ]);

      return {
        data: comments.map(toCommentDto),
        meta: {
          page: input.page,
          limit: input.limit,
          total,
          hasMore: skip + comments.length < total,
        },
      };
    },

    /**
     * BR-019, BR-020, EX-010, EX-012: Create a plain-text comment with 15-second per-user rate limit.
     */
    async createComment(input: CreateCommentInput): Promise<CommentDto> {
      await assertPublicChapterExists(input.chapterId);

      const latestByUser = await db.comment.findFirst({
        where: { userId: input.userId },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });

      const currentMs = now();
      if (latestByUser) {
        const elapsedMs = currentMs - latestByUser.createdAt.getTime();
        if (elapsedMs < COMMENT_RATE_LIMIT_MS) {
          const retryAfterSeconds = Math.max(
            1,
            Math.ceil((COMMENT_RATE_LIMIT_MS - elapsedMs) / 1000),
          );
          throw new AppError(
            429,
            'COMMENT_RATE_LIMITED',
            `Bạn thao tác quá nhanh, vui lòng thử lại sau ${retryAfterSeconds} giây.`,
            { retryAfterSeconds },
          );
        }
      }

      const created = await db.comment.create({
        data: {
          chapterId: input.chapterId,
          userId: input.userId,
          content: input.content,
          createdAt: new Date(currentMs),
        },
        include: {
          user: {
            select: {
              id: true,
              displayName: true,
              role: true,
            },
          },
        },
      });

      return toCommentDto(created);
    },

    /**
     * BR-021, EX-011: Delete a comment if requester is the author or an ADMIN.
     */
    async deleteComment(
      commentId: string,
      currentUser: AuthTokenPayload,
    ): Promise<{ deleted: true }> {
      const comment = await db.comment.findUnique({
        where: { id: commentId },
        select: { id: true, userId: true },
      });

      if (!comment) {
        throw new AppError(404, 'COMMENT_NOT_FOUND', 'Không tìm thấy bình luận yêu cầu.');
      }

      if (comment.userId !== currentUser.sub && currentUser.role !== 'ADMIN') {
        throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xoá bình luận này.');
      }

      await db.comment.delete({ where: { id: commentId } });
      return { deleted: true };
    },
  };
}

export type CommentService = ReturnType<typeof createCommentService>;
