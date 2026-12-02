import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import type { RankingItemDto, RankingPeriod, StoryStatus } from '../types/api.js';
import {
  SUMMARY_STORY_INCLUDE,
  toStorySummaryDto,
  type StoryRowForSummary,
} from './bookmarkService.js';

const PUBLIC_STORY_STATUSES: StoryStatus[] = ['ONGOING', 'COMPLETED'];
const VN_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Ho_Chi_Minh (UTC+7, no DST)
const DAY_MS = 24 * 60 * 60 * 1000;

export const RANKING_PERIOD_DAYS: Record<RankingPeriod, number> = {
  day: 1,
  week: 7,
  month: 30,
};

/** BR-030: current day in Asia/Ho_Chi_Minh as a UTC-midnight Date (for DATE column). */
export function getVietnamDay(nowMs: number): Date {
  const shifted = nowMs + VN_OFFSET_MS;
  return new Date(Math.floor(shifted / DAY_MS) * DAY_MS);
}

/** BR-031: first day (inclusive) of the ranking window, counting today. */
export function getRankingStartDay(period: RankingPeriod, nowMs: number): Date {
  const today = getVietnamDay(nowMs);
  return new Date(today.getTime() - (RANKING_PERIOD_DAYS[period] - 1) * DAY_MS);
}

export interface RankingServiceDeps {
  prisma?: PrismaClient;
  now?: () => number;
}

export function createRankingService(deps?: RankingServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;
  const now = deps?.now ?? (() => Date.now());

  return {
    /** BR-031, EX-024: ranking by summed daily views; empty array when no data. */
    async getRanking(period: RankingPeriod, limit: number): Promise<RankingItemDto[]> {
      const nowMs = now();
      const today = getVietnamDay(nowMs);
      const startDay = getRankingStartDay(period, nowMs);

      const groups = await db.storyDailyView.groupBy({
        by: ['storyId'],
        where: {
          day: { gte: startDay, lte: today },
          story: { status: { in: PUBLIC_STORY_STATUSES } },
        },
        _sum: { views: true },
      });

      const scored = groups
        .map((g) => ({ storyId: g.storyId, rankViews: g._sum.views ?? 0 }))
        .filter((g) => g.rankViews > 0);

      if (scored.length === 0) {
        return [];
      }

      const stories = (await db.story.findMany({
        where: {
          id: { in: scored.map((s) => s.storyId) },
          status: { in: PUBLIC_STORY_STATUSES },
        },
        include: SUMMARY_STORY_INCLUDE,
      })) as unknown as StoryRowForSummary[];
      const storyById = new Map(stories.map((s) => [s.id, s]));

      return scored
        .filter((s) => storyById.has(s.storyId))
        .map((s) => ({ story: storyById.get(s.storyId)!, rankViews: s.rankViews }))
        .sort(
          (a, b) =>
            b.rankViews - a.rankViews ||
            b.story.totalViews - a.story.totalViews ||
            a.story.title.localeCompare(b.story.title),
        )
        .slice(0, limit)
        .map(({ story, rankViews }) => ({ ...toStorySummaryDto(story), rankViews }));
    },
  };
}

export type RankingService = ReturnType<typeof createRankingService>;
