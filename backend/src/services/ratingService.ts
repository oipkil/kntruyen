import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type { StoryRatingSummaryDto, StoryStatus } from '../types/api.js';

const PUBLIC_STORY_STATUSES: StoryStatus[] = ['ONGOING', 'COMPLETED'];

export interface RatingServiceDeps {
  prisma?: PrismaClient;
}

export function createRatingService(deps?: RatingServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;

  return {
    /**
     * UC-19, BR-035, EX-028: Get public story rating summary and current user's score if authenticated.
     */
    async getStoryRating(storyId: string, userId?: string): Promise<StoryRatingSummaryDto> {
      const story = await db.story.findFirst({
        where: {
          id: storyId,
          status: { in: PUBLIC_STORY_STATUSES },
        },
        select: {
          id: true,
          ratingAvg: true,
          ratingCount: true,
        },
      });

      if (!story) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện yêu cầu.');
      }

      let userScore: number | null = null;
      if (userId) {
        const existing = await db.storyRating.findUnique({
          where: {
            userId_storyId: {
              userId,
              storyId,
            },
          },
          select: { score: true },
        });
        userScore = existing?.score ?? null;
      }

      return {
        ratingAvg: story.ratingAvg ?? 0,
        ratingCount: story.ratingCount ?? 0,
        userScore,
      };
    },

    /**
     * BR-035, EX-028, CR-08: Upsert a 1..5 star rating and recompute ratingAvg / ratingCount in a transaction.
     */
    async upsertStoryRating(
      storyId: string,
      userId: string,
      score: number,
    ): Promise<{ ratingAvg: number; ratingCount: number; userScore: number }> {
      const story = await db.story.findFirst({
        where: {
          id: storyId,
          status: { in: PUBLIC_STORY_STATUSES },
        },
        select: { id: true },
      });

      if (!story) {
        throw new AppError(404, 'STORY_NOT_FOUND', 'Không tìm thấy truyện yêu cầu.');
      }

      return db.$transaction(async (tx) => {
        await tx.storyRating.upsert({
          where: {
            userId_storyId: {
              userId,
              storyId,
            },
          },
          create: {
            userId,
            storyId,
            score,
          },
          update: {
            score,
          },
        });

        const aggregate = await tx.storyRating.aggregate({
          where: { storyId },
          _avg: { score: true },
          _count: { _all: true },
        });

        const ratingCount = aggregate._count._all;
        const rawAvg = aggregate._avg.score ?? 0;
        const ratingAvg = ratingCount > 0 ? Math.round(rawAvg * 100) / 100 : 0;

        await tx.story.update({
          where: { id: storyId },
          data: {
            ratingAvg,
            ratingCount,
          },
        });

        return {
          ratingAvg,
          ratingCount,
          userScore: score,
        };
      });
    },
  };
}

export type RatingService = ReturnType<typeof createRatingService>;
