import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import type { AdminDashboardDto, StoryStatus } from '../types/api.js';
import {
  SUMMARY_STORY_INCLUDE,
  toStorySummaryDto,
  type StoryRowForSummary,
} from './bookmarkService.js';
import { getVietnamDay } from './rankingService.js';

export const DASHBOARD_DAILY_VIEWS_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const PUBLIC_STORY_STATUSES: StoryStatus[] = ['ONGOING', 'COMPLETED'];

export interface AdminDashboardServiceDeps {
  prisma?: PrismaClient;
  now?: () => number;
}

export function createAdminDashboardService(deps?: AdminDashboardServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;
  const now = deps?.now ?? (() => Date.now());

  return {
    /**
     * UC-20, BR-037: Aggregate KPI counts, 14-day UTC+7 daily views, and top 5 stories.
     */
    async getDashboard(): Promise<AdminDashboardDto> {
      const today = getVietnamDay(now());
      const startDay = new Date(today.getTime() - (DASHBOARD_DAILY_VIEWS_DAYS - 1) * DAY_MS);

      const [
        totalStories,
        hiddenStories,
        totalChapters,
        totalComments,
        pendingReports,
        viewsAggregate,
        dailyViewGroups,
        topStoryRows,
      ] = await Promise.all([
        db.story.count(),
        db.story.count({ where: { status: 'HIDDEN' } }),
        db.chapter.count(),
        db.comment.count(),
        db.chapterReport.count({ where: { status: 'PENDING' } }),
        db.story.aggregate({ _sum: { totalViews: true } }),
        db.storyDailyView.groupBy({
          by: ['day'],
          where: {
            day: { gte: startDay, lte: today },
          },
          _sum: { views: true },
        }),
        db.story.findMany({
          where: { status: { in: PUBLIC_STORY_STATUSES } },
          orderBy: [{ totalViews: 'desc' }, { createdAt: 'desc' }],
          take: 5,
          include: SUMMARY_STORY_INCLUDE,
        }) as unknown as Promise<StoryRowForSummary[]>,
      ]);

      const viewsByDay = new Map<string, number>();
      for (const group of dailyViewGroups) {
        const key = group.day.toISOString().slice(0, 10);
        viewsByDay.set(key, group._sum.views ?? 0);
      }

      const dailyViews: Array<{ day: string; views: number }> = [];
      for (let i = 0; i < DASHBOARD_DAILY_VIEWS_DAYS; i += 1) {
        const dayDate = new Date(startDay.getTime() + i * DAY_MS);
        const dayKey = dayDate.toISOString().slice(0, 10);
        dailyViews.push({
          day: dayKey,
          views: viewsByDay.get(dayKey) ?? 0,
        });
      }

      return {
        counts: {
          stories: totalStories,
          publicStories: Math.max(0, totalStories - hiddenStories),
          hiddenStories,
          chapters: totalChapters,
          comments: totalComments,
          pendingReports,
          totalViews: viewsAggregate._sum.totalViews ?? 0,
        },
        dailyViews,
        topStories: topStoryRows.map(toStorySummaryDto),
      };
    },
  };
}

export type AdminDashboardService = ReturnType<typeof createAdminDashboardService>;
