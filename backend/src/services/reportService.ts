import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type {
  AdminChapterReportDto,
  ChapterReportDto,
  PaginationMeta,
  ReportReason,
  ReportStatus,
  StoryStatus,
} from '../types/api.js';

export const REPORT_RATE_LIMIT_MS = 60 * 1000; // BR-033: 60 seconds per user
const PUBLIC_STORY_STATUSES: StoryStatus[] = ['ONGOING', 'COMPLETED'];

export interface CreateReportInput {
  chapterId: string;
  userId: string;
  reason: ReportReason;
  description?: string | null;
}

export interface ListAdminReportsInput {
  status?: ReportStatus;
  page: number;
  limit: number;
}

export interface ReportServiceDeps {
  prisma?: PrismaClient;
  now?: () => number;
}

interface ReportRow {
  id: string;
  chapterId: string;
  userId: string;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface AdminReportRow extends ReportRow {
  user: {
    id: string;
    displayName: string;
    email: string;
  };
  chapter: {
    id: string;
    chapterNumber: number;
    title: string | null;
    story: {
      id: string;
      title: string;
      slug: string;
    };
  };
}

const ADMIN_REPORT_INCLUDE = {
  user: {
    select: {
      id: true,
      displayName: true,
      email: true,
    },
  },
  chapter: {
    select: {
      id: true,
      chapterNumber: true,
      title: true,
      story: {
        select: {
          id: true,
          title: true,
          slug: true,
        },
      },
    },
  },
} as const;

function toChapterReportDto(row: ReportRow): ChapterReportDto {
  return {
    id: row.id,
    chapterId: row.chapterId,
    userId: row.userId,
    reason: row.reason,
    description: row.description,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAdminChapterReportDto(row: AdminReportRow): AdminChapterReportDto {
  return {
    ...toChapterReportDto(row),
    user: {
      id: row.user.id,
      displayName: row.user.displayName,
      email: row.user.email,
    },
    chapter: {
      id: row.chapter.id,
      chapterNumber: row.chapter.chapterNumber,
      title: row.chapter.title,
      story: {
        id: row.chapter.story.id,
        title: row.chapter.story.title,
        slug: row.chapter.story.slug,
      },
    },
  };
}

export function createReportService(deps?: ReportServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;
  const now = deps?.now ?? (() => Date.now());

  return {
    /**
     * BR-033, EX-026, EX-028: Create a chapter error report (1 per 60s per user, public chapters only).
     */
    async createReport(input: CreateReportInput): Promise<ChapterReportDto> {
      const chapter = await db.chapter.findFirst({
        where: {
          id: input.chapterId,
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

      const latestByUser = await db.chapterReport.findFirst({
        where: { userId: input.userId },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });

      const currentMs = now();
      if (latestByUser) {
        const elapsedMs = currentMs - latestByUser.createdAt.getTime();
        if (elapsedMs < REPORT_RATE_LIMIT_MS) {
          const retryAfterSeconds = Math.max(
            1,
            Math.ceil((REPORT_RATE_LIMIT_MS - elapsedMs) / 1000),
          );
          throw new AppError(
            429,
            'REPORT_RATE_LIMITED',
            `Bạn thao tác quá nhanh, vui lòng thử lại sau ${retryAfterSeconds} giây.`,
            { retryAfterSeconds },
          );
        }
      }

      const trimmedDescription = input.description?.trim() ?? '';
      const description = trimmedDescription.length > 0 ? trimmedDescription : null;
      const timestamp = new Date(currentMs);

      const created = await db.chapterReport.create({
        data: {
          chapterId: input.chapterId,
          userId: input.userId,
          reason: input.reason,
          description,
          status: 'PENDING',
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      });

      return toChapterReportDto(created);
    },

    /**
     * BR-034: Admin list of chapter reports with optional status filter and pagination.
     */
    async listAdminReports(
      input: ListAdminReportsInput,
    ): Promise<{ data: AdminChapterReportDto[]; meta: PaginationMeta }> {
      const where: Prisma.ChapterReportWhereInput = input.status ? { status: input.status } : {};
      const skip = (input.page - 1) * input.limit;

      const [rows, total] = await Promise.all([
        db.chapterReport.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: input.limit,
          include: ADMIN_REPORT_INCLUDE,
        }) as unknown as Promise<AdminReportRow[]>,
        db.chapterReport.count({ where }),
      ]);

      return {
        data: rows.map(toAdminChapterReportDto),
        meta: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / input.limit),
        },
      };
    },

    /**
     * BR-034: Admin update report status (PENDING / RESOLVED / DISMISSED).
     */
    async updateReportStatus(id: string, status: ReportStatus): Promise<AdminChapterReportDto> {
      const existing = await db.chapterReport.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!existing) {
        throw new AppError(404, 'REPORT_NOT_FOUND', 'Không tìm thấy báo lỗi yêu cầu.');
      }

      const updated = (await db.chapterReport.update({
        where: { id },
        data: { status },
        include: ADMIN_REPORT_INCLUDE,
      })) as unknown as AdminReportRow;

      return toAdminChapterReportDto(updated);
    },
  };
}

export type ReportService = ReturnType<typeof createReportService>;
