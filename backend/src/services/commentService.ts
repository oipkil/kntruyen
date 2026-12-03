import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type {
  AuthTokenPayload,
  CommentDto,
  CommentLikeToggleDto,
  CommentPaginationMeta,
  StoryStatus,
  UserRole,
} from '../types/api.js';

export const COMMENT_RATE_LIMIT_MS = 15 * 1000; // BR-020 / BR-039: 15 seconds per user
const PUBLIC_STORY_STATUSES: StoryStatus[] = ['ONGOING', 'COMPLETED'];

export interface ListCommentsInput {
  chapterId: string;
  page: number;
  limit: number;
  currentUserId?: string;
}

export interface CreateCommentInput {
  chapterId: string;
  userId: string;
  content: string;
  parentId?: string | null;
}

export interface CommentServiceDeps {
  prisma?: PrismaClient;
  now?: () => number;
}

interface RawCommentRow {
  id: string;
  chapterId: string;
  parentId?: string | null;
  content: string;
  likeCount?: number;
  createdAt: Date;
  user: {
    id: string;
    displayName: string;
    role: UserRole;
  };
  likes?: Array<{ id: string }>;
  replies?: RawCommentRow[];
}

function toCommentDto(row: RawCommentRow, includeReplies = false): CommentDto {
  const dto: CommentDto = {
    id: row.id,
    chapterId: row.chapterId,
    parentId: row.parentId ?? null,
    content: row.content,
    likeCount: row.likeCount ?? 0,
    isLiked: Array.isArray(row.likes) ? row.likes.length > 0 : false,
    createdAt: row.createdAt.toISOString(),
    user: {
      id: row.user.id,
      displayName: row.user.displayName,
      role: row.user.role,
    },
  };

  if (includeReplies) {
    dto.replies = Array.isArray(row.replies)
      ? row.replies.map((reply) => toCommentDto(reply, false))
      : [];
  }

  return dto;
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
     * BR-004, BR-021, BR-039: List root comments (parentId: null) for a chapter, newest first,
     * with 1-level replies sorted createdAt ASC, plus likeCount and isLiked.
     */
    async listComments(
      input: ListCommentsInput,
    ): Promise<{ data: CommentDto[]; meta: CommentPaginationMeta }> {
      await assertPublicChapterExists(input.chapterId);

      const skip = (input.page - 1) * input.limit;
      const likesInclude = input.currentUserId
        ? {
            where: { userId: input.currentUserId },
            select: { id: true },
          }
        : false;

      const [comments, total] = await Promise.all([
        db.comment.findMany({
          where: { chapterId: input.chapterId, parentId: null },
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
            ...(likesInclude ? { likes: likesInclude } : {}),
            replies: {
              orderBy: { createdAt: 'asc' },
              include: {
                user: {
                  select: {
                    id: true,
                    displayName: true,
                    role: true,
                  },
                },
                ...(likesInclude ? { likes: likesInclude } : {}),
              },
            },
          },
        }),
        db.comment.count({ where: { chapterId: input.chapterId, parentId: null } }),
      ]);

      return {
        data: (comments as RawCommentRow[]).map((c) => toCommentDto(c, true)),
        meta: {
          page: input.page,
          limit: input.limit,
          total,
          hasMore: skip + comments.length < total,
        },
      };
    },

    /**
     * BR-019, BR-020, BR-039, EX-010, EX-012: Create a plain-text comment (or 1-level reply)
     * with 15-second per-user rate limit.
     */
    async createComment(input: CreateCommentInput): Promise<CommentDto> {
      await assertPublicChapterExists(input.chapterId);

      const parentId = input.parentId ?? null;
      if (parentId !== null) {
        const parent = await db.comment.findUnique({
          where: { id: parentId },
          select: { id: true, chapterId: true, parentId: true },
        });

        if (!parent || parent.chapterId !== input.chapterId) {
          throw new AppError(404, 'COMMENT_NOT_FOUND', 'Không tìm thấy bình luận cha.');
        }

        if (parent.parentId !== null) {
          throw new AppError(
            400,
            'NESTED_REPLY_NOT_ALLOWED',
            'Chỉ hỗ trợ trả lời tối đa 1 cấp bình luận.',
          );
        }
      }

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
          parentId,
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

      return toCommentDto(created as RawCommentRow, parentId === null);
    },

    /**
     * BR-040: Toggle like on a comment inside a transaction, keeping likeCount accurate and >= 0.
     */
    async toggleLike(commentId: string, userId: string): Promise<CommentLikeToggleDto> {
      const comment = await db.comment.findUnique({
        where: { id: commentId },
        select: { id: true, likeCount: true },
      });

      if (!comment) {
        throw new AppError(404, 'COMMENT_NOT_FOUND', 'Không tìm thấy bình luận yêu cầu.');
      }

      return db.$transaction(async (tx) => {
        const existing = await tx.commentLike.findUnique({
          where: {
            userId_commentId: { userId, commentId },
          },
          select: { id: true },
        });

        if (existing) {
          await tx.commentLike.delete({ where: { id: existing.id } });
          const current = await tx.comment.findUnique({
            where: { id: commentId },
            select: { likeCount: true },
          });
          const nextCount = Math.max(0, (current?.likeCount ?? 0) - 1);
          const updated = await tx.comment.update({
            where: { id: commentId },
            data: { likeCount: nextCount },
            select: { likeCount: true },
          });
          return { liked: false, likeCount: updated.likeCount };
        }

        await tx.commentLike.create({
          data: { userId, commentId },
        });
        const updated = await tx.comment.update({
          where: { id: commentId },
          data: { likeCount: { increment: 1 } },
          select: { likeCount: true },
        });
        return { liked: true, likeCount: updated.likeCount };
      });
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
