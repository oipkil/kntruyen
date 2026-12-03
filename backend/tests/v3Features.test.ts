import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { signToken } from '../src/lib/jwt.js';
import { getVietnamDay } from '../src/services/rankingService.js';
import type { ReportReason, ReportStatus, StoryStatus, UserRole } from '../src/types/api.js';

interface MockUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  notificationsSeenAt: Date | null;
}

interface MockGenre {
  id: string;
  name: string;
  slug: string;
}

interface MockStory {
  id: string;
  title: string;
  slug: string;
  altTitle: string | null;
  author: string | null;
  description: string | null;
  coverUrl: string | null;
  status: StoryStatus;
  isFeatured: boolean;
  totalViews: number;
  ratingAvg: number;
  ratingCount: number;
  lastChapterAt: Date | null;
  createdAt: Date;
}

interface MockChapter {
  id: string;
  storyId: string;
  chapterNumber: number;
  title: string | null;
  isPublished: boolean;
  viewCount: number;
  publishedAt: Date | null;
}

interface MockComment {
  id: string;
  chapterId: string;
  userId: string;
  content: string;
}

interface MockDailyView {
  id: string;
  storyId: string;
  day: Date;
  views: number;
}

interface MockChapterReport {
  id: string;
  chapterId: string;
  userId: string;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface MockStoryRating {
  id: string;
  storyId: string;
  userId: string;
  score: number;
  createdAt: Date;
  updatedAt: Date;
}

interface MockStore {
  users: MockUser[];
  genres: MockGenre[];
  stories: MockStory[];
  storyGenres: Array<{ storyId: string; genreId: string }>;
  chapters: MockChapter[];
  comments: MockComment[];
  dailyViews: MockDailyView[];
  chapterReports: MockChapterReport[];
  storyRatings: MockStoryRating[];
}

const IDS = {
  userA: '11111111-1111-4111-8111-111111111101',
  userB: '11111111-1111-4111-8111-111111111102',
  admin: '11111111-1111-4111-8111-111111111199',
  genreAction: '22222222-2222-4222-8222-222222222201',
  story1: '33333333-3333-4333-8333-333333333301',
  story2: '33333333-3333-4333-8333-333333333302',
  story3: '33333333-3333-4333-8333-333333333303',
  story4: '33333333-3333-4333-8333-333333333304',
  story5: '33333333-3333-4333-8333-333333333305',
  story6: '33333333-3333-4333-8333-333333333306',
  storyHidden: '33333333-3333-4333-8333-333333333399',
  chPub: '44444444-4444-4444-8444-444444444401',
  chDraft: '44444444-4444-4444-8444-444444444402',
  chHiddenStory: '44444444-4444-4444-8444-444444444499',
  missingReport: '55555555-5555-4555-8555-555555555599',
};

function matchesStatus(story: MockStory, statusFilter: unknown): boolean {
  if (!statusFilter) return true;
  if (typeof statusFilter === 'string') return story.status === statusFilter;
  if (typeof statusFilter === 'object' && 'in' in statusFilter) {
    return (statusFilter as { in: StoryStatus[] }).in.includes(story.status);
  }
  return true;
}

function createMockPrisma(store: MockStore): PrismaClient {
  function hydrateStory(story: MockStory) {
    const chapters = store.chapters
      .filter((c) => c.storyId === story.id && c.isPublished)
      .sort((a, b) => b.chapterNumber - a.chapterNumber);
    const storyGenres = store.storyGenres
      .filter((sg) => sg.storyId === story.id)
      .map((sg) => ({
        genre: store.genres.find((g) => g.id === sg.genreId)!,
      }));
    return { ...story, chapters, storyGenres };
  }

  function hydrateReport(report: MockChapterReport) {
    const user = store.users.find((u) => u.id === report.userId)!;
    const chapter = store.chapters.find((c) => c.id === report.chapterId)!;
    const story = store.stories.find((s) => s.id === chapter.storyId)!;
    return {
      ...report,
      user: {
        id: user.id,
        displayName: user.displayName,
        email: user.email,
      },
      chapter: {
        id: chapter.id,
        chapterNumber: chapter.chapterNumber,
        title: chapter.title,
        story: {
          id: story.id,
          title: story.title,
          slug: story.slug,
        },
      },
    };
  }

  const client = {
    user: {
      findUnique: async ({ where }: { where: { id?: string; email?: string } }) => {
        return (
          store.users.find(
            (u) =>
              (where.id !== undefined && u.id === where.id) ||
              (where.email !== undefined && u.email === where.email),
          ) ?? null
        );
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { notificationsSeenAt?: Date | null };
      }) => {
        const user = store.users.find((u) => u.id === where.id)!;
        if (data.notificationsSeenAt !== undefined) {
          user.notificationsSeenAt = data.notificationsSeenAt;
        }
        return user;
      },
    },

    story: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const found = store.stories.find((s) => {
          if (where.id && s.id !== where.id) return false;
          if (where.slug && s.slug !== where.slug) return false;
          if (!matchesStatus(s, where.status)) return false;
          return true;
        });
        return found ? hydrateStory(found) : null;
      },
      findMany: async ({
        where,
        take,
        skip,
      }: {
        where?: Record<string, unknown>;
        take?: number;
        skip?: number;
      }) => {
        let rows = store.stories.filter((s) => matchesStatus(s, where?.status));
        rows = [...rows].sort(
          (a, b) => b.totalViews - a.totalViews || b.createdAt.getTime() - a.createdAt.getTime(),
        );
        if (skip !== undefined) rows = rows.slice(skip);
        if (take !== undefined) rows = rows.slice(0, take);
        return rows.map(hydrateStory);
      },
      count: async ({ where }: { where?: Record<string, unknown> } = {}) => {
        return store.stories.filter((s) => matchesStatus(s, where?.status)).length;
      },
      aggregate: async () => {
        const totalViews = store.stories.reduce((sum, s) => sum + s.totalViews, 0);
        return { _sum: { totalViews } };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { ratingAvg?: number; ratingCount?: number };
      }) => {
        const story = store.stories.find((s) => s.id === where.id)!;
        if (data.ratingAvg !== undefined) story.ratingAvg = data.ratingAvg;
        if (data.ratingCount !== undefined) story.ratingCount = data.ratingCount;
        return story;
      },
    },

    chapter: {
      findFirst: async ({
        where,
      }: {
        where: {
          id?: string;
          isPublished?: boolean;
          story?: { status?: { in: StoryStatus[] } };
        };
      }) => {
        return (
          store.chapters.find((c) => {
            if (where.id !== undefined && c.id !== where.id) return false;
            if (where.isPublished !== undefined && c.isPublished !== where.isPublished) {
              return false;
            }
            if (where.story?.status) {
              const story = store.stories.find((s) => s.id === c.storyId);
              if (!story || !matchesStatus(story, where.story.status)) return false;
            }
            return true;
          }) ?? null
        );
      },
      count: async () => store.chapters.length,
    },

    comment: {
      count: async () => store.comments.length,
    },

    storyDailyView: {
      groupBy: async ({
        where,
      }: {
        by: string[];
        where?: { day?: { gte?: Date; lte?: Date } };
        _sum: { views: true };
      }) => {
        const sums = new Map<string, { day: Date; views: number }>();
        for (const row of store.dailyViews) {
          if (where?.day?.gte && row.day.getTime() < where.day.gte.getTime()) continue;
          if (where?.day?.lte && row.day.getTime() > where.day.lte.getTime()) continue;
          const key = row.day.toISOString().slice(0, 10);
          const prev = sums.get(key);
          if (prev) {
            prev.views += row.views;
          } else {
            sums.set(key, { day: row.day, views: row.views });
          }
        }
        return [...sums.values()].map((item) => ({
          day: item.day,
          _sum: { views: item.views },
        }));
      },
    },

    chapterReport: {
      findFirst: async ({ where }: { where: { userId?: string } }) => {
        const matched = store.chapterReports
          .filter((r) => (where.userId ? r.userId === where.userId : true))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return matched[0] ?? null;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        return store.chapterReports.find((r) => r.id === where.id) ?? null;
      },
      findMany: async ({
        where,
        skip,
        take,
      }: {
        where?: { status?: ReportStatus };
        skip?: number;
        take?: number;
      }) => {
        let rows = store.chapterReports.filter((r) =>
          where?.status ? r.status === where.status : true,
        );
        rows = [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        if (skip !== undefined) rows = rows.slice(skip);
        if (take !== undefined) rows = rows.slice(0, take);
        return rows.map(hydrateReport);
      },
      count: async ({ where }: { where?: { status?: ReportStatus } } = {}) => {
        return store.chapterReports.filter((r) =>
          where?.status ? r.status === where.status : true,
        ).length;
      },
      create: async ({
        data,
      }: {
        data: {
          chapterId: string;
          userId: string;
          reason: ReportReason;
          description: string | null;
          status: ReportStatus;
          createdAt: Date;
          updatedAt: Date;
        };
      }) => {
        const record: MockChapterReport = {
          id: crypto.randomUUID(),
          chapterId: data.chapterId,
          userId: data.userId,
          reason: data.reason,
          description: data.description,
          status: data.status,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
        store.chapterReports.push(record);
        return record;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { status: ReportStatus };
      }) => {
        const record = store.chapterReports.find((r) => r.id === where.id)!;
        record.status = data.status;
        record.updatedAt = new Date();
        return hydrateReport(record);
      },
    },

    storyRating: {
      findUnique: async ({
        where,
      }: {
        where: { userId_storyId: { userId: string; storyId: string } };
      }) => {
        return (
          store.storyRatings.find(
            (r) =>
              r.userId === where.userId_storyId.userId &&
              r.storyId === where.userId_storyId.storyId,
          ) ?? null
        );
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_storyId: { userId: string; storyId: string } };
        create: { userId: string; storyId: string; score: number };
        update: { score: number };
      }) => {
        const existing = store.storyRatings.find(
          (r) =>
            r.userId === where.userId_storyId.userId &&
            r.storyId === where.userId_storyId.storyId,
        );
        if (existing) {
          existing.score = update.score;
          existing.updatedAt = new Date();
          return existing;
        }
        const nowDate = new Date();
        const created: MockStoryRating = {
          id: crypto.randomUUID(),
          storyId: create.storyId,
          userId: create.userId,
          score: create.score,
          createdAt: nowDate,
          updatedAt: nowDate,
        };
        store.storyRatings.push(created);
        return created;
      },
      aggregate: async ({ where }: { where: { storyId: string } }) => {
        const matching = store.storyRatings.filter((r) => r.storyId === where.storyId);
        const count = matching.length;
        const avg = count > 0 ? matching.reduce((sum, r) => sum + r.score, 0) / count : null;
        return {
          _avg: { score: avg },
          _count: { _all: count },
        };
      },
    },

    $transaction: async <T>(arg: ((tx: unknown) => Promise<T>) | Array<Promise<unknown>>) => {
      if (typeof arg === 'function') {
        return arg(client);
      }
      return Promise.all(arg);
    },
  };

  return client as unknown as PrismaClient;
}

function createSeededStore(): MockStore {
  const baseDate = new Date('2026-05-01T10:00:00.000Z');
  return {
    users: [
      {
        id: IDS.userA,
        email: 'user-a@example.com',
        displayName: 'Độc giả A',
        role: 'USER',
        notificationsSeenAt: null,
      },
      {
        id: IDS.userB,
        email: 'user-b@example.com',
        displayName: 'Độc giả B',
        role: 'USER',
        notificationsSeenAt: null,
      },
      {
        id: IDS.admin,
        email: 'admin@example.com',
        displayName: 'Quản trị viên',
        role: 'ADMIN',
        notificationsSeenAt: null,
      },
    ],
    genres: [{ id: IDS.genreAction, name: 'Hành động', slug: 'hanh-dong' }],
    stories: [
      {
        id: IDS.story1,
        title: 'Truyện Số 1',
        slug: 'truyen-so-1',
        altTitle: null,
        author: 'Tác giả 1',
        description: 'Mô tả 1',
        coverUrl: '/uploads/covers/1.webp',
        status: 'ONGOING',
        isFeatured: true,
        totalViews: 1200,
        ratingAvg: 0,
        ratingCount: 0,
        lastChapterAt: baseDate,
        createdAt: baseDate,
      },
      {
        id: IDS.story2,
        title: 'Truyện Số 2',
        slug: 'truyen-so-2',
        altTitle: null,
        author: 'Tác giả 2',
        description: null,
        coverUrl: null,
        status: 'COMPLETED',
        isFeatured: false,
        totalViews: 900,
        ratingAvg: 4.5,
        ratingCount: 10,
        lastChapterAt: baseDate,
        createdAt: baseDate,
      },
      {
        id: IDS.story3,
        title: 'Truyện Số 3',
        slug: 'truyen-so-3',
        altTitle: null,
        author: null,
        description: null,
        coverUrl: null,
        status: 'ONGOING',
        isFeatured: false,
        totalViews: 800,
        ratingAvg: 0,
        ratingCount: 0,
        lastChapterAt: baseDate,
        createdAt: baseDate,
      },
      {
        id: IDS.story4,
        title: 'Truyện Số 4',
        slug: 'truyen-so-4',
        altTitle: null,
        author: null,
        description: null,
        coverUrl: null,
        status: 'ONGOING',
        isFeatured: false,
        totalViews: 700,
        ratingAvg: 0,
        ratingCount: 0,
        lastChapterAt: baseDate,
        createdAt: baseDate,
      },
      {
        id: IDS.story5,
        title: 'Truyện Số 5',
        slug: 'truyen-so-5',
        altTitle: null,
        author: null,
        description: null,
        coverUrl: null,
        status: 'ONGOING',
        isFeatured: false,
        totalViews: 600,
        ratingAvg: 0,
        ratingCount: 0,
        lastChapterAt: baseDate,
        createdAt: baseDate,
      },
      {
        id: IDS.story6,
        title: 'Truyện Số 6',
        slug: 'truyen-so-6',
        altTitle: null,
        author: null,
        description: null,
        coverUrl: null,
        status: 'ONGOING',
        isFeatured: false,
        totalViews: 100,
        ratingAvg: 0,
        ratingCount: 0,
        lastChapterAt: baseDate,
        createdAt: baseDate,
      },
      {
        id: IDS.storyHidden,
        title: 'Truyện Ẩn',
        slug: 'truyen-an',
        altTitle: null,
        author: null,
        description: null,
        coverUrl: null,
        status: 'HIDDEN',
        isFeatured: false,
        totalViews: 9999,
        ratingAvg: 0,
        ratingCount: 0,
        lastChapterAt: baseDate,
        createdAt: baseDate,
      },
    ],
    storyGenres: [{ storyId: IDS.story1, genreId: IDS.genreAction }],
    chapters: [
      {
        id: IDS.chPub,
        storyId: IDS.story1,
        chapterNumber: 1,
        title: 'Mở đầu',
        isPublished: true,
        viewCount: 50,
        publishedAt: baseDate,
      },
      {
        id: IDS.chDraft,
        storyId: IDS.story1,
        chapterNumber: 2,
        title: 'Chương nháp',
        isPublished: false,
        viewCount: 0,
        publishedAt: null,
      },
      {
        id: IDS.chHiddenStory,
        storyId: IDS.storyHidden,
        chapterNumber: 1,
        title: 'Chương truyện ẩn',
        isPublished: true,
        viewCount: 0,
        publishedAt: baseDate,
      },
    ],
    comments: [
      { id: crypto.randomUUID(), chapterId: IDS.chPub, userId: IDS.userA, content: 'Hay quá!' },
      { id: crypto.randomUUID(), chapterId: IDS.chPub, userId: IDS.userB, content: 'Hóng chap mới' },
    ],
    dailyViews: [],
    chapterReports: [],
    storyRatings: [],
  };
}

describe('V3 Features: Chapter Reports, Story Ratings, Notifications Seen & Admin Dashboard (T12)', () => {
  const userAToken = signToken({
    sub: IDS.userA,
    email: 'user-a@example.com',
    role: 'USER',
  });
  const userBToken = signToken({
    sub: IDS.userB,
    email: 'user-b@example.com',
    role: 'USER',
  });
  const adminToken = signToken({
    sub: IDS.admin,
    email: 'admin@example.com',
    role: 'ADMIN',
  });

  it('TC-045 (UC-17, BR-033, EX-025, EX-026, EX-027, EX-028): chapter error report creation, 60s rate limit, guest 401, validation 400, and hidden/draft 404', async () => {
    const store = createSeededStore();
    let currentTime = Date.parse('2026-05-10T10:00:00.000Z');
    const app = createApp({
      prismaClient: createMockPrisma(store),
      now: () => currentTime,
    });

    // EX-025: Guest cannot report -> 401
    const guestRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/reports`)
      .send({ reason: 'BROKEN_IMAGE' });
    expect(guestRes.status).toBe(401);
    expect(guestRes.body.error.code).toBe('UNAUTHORIZED');

    // EX-027: Invalid reason -> 400 VALIDATION_ERROR
    const invalidReasonRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/reports`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ reason: 'SPAM_REASON' });
    expect(invalidReasonRes.status).toBe(400);
    expect(invalidReasonRes.body.error.code).toBe('VALIDATION_ERROR');

    // EX-028: Draft chapter or chapter of HIDDEN story -> 404 CHAPTER_NOT_FOUND
    const draftRes = await request(app)
      .post(`/api/chapters/${IDS.chDraft}/reports`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ reason: 'MISSING_PAGES' });
    expect(draftRes.status).toBe(404);
    expect(draftRes.body.error.code).toBe('CHAPTER_NOT_FOUND');

    const hiddenStoryRes = await request(app)
      .post(`/api/chapters/${IDS.chHiddenStory}/reports`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ reason: 'BROKEN_IMAGE' });
    expect(hiddenStoryRes.status).toBe(404);
    expect(hiddenStoryRes.body.error.code).toBe('CHAPTER_NOT_FOUND');

    // Valid report -> 201 PENDING
    const createRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/reports`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ reason: 'BROKEN_IMAGE', description: '  Ảnh trang 3 bị lỗi không tải được  ' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('PENDING');
    expect(createRes.body.data.reason).toBe('BROKEN_IMAGE');
    expect(createRes.body.data.description).toBe('Ảnh trang 3 bị lỗi không tải được');
    expect(createRes.body.data.chapterId).toBe(IDS.chPub);
    expect(createRes.body.data.userId).toBe(IDS.userA);

    // EX-026: 2nd report from same user after 10 seconds -> 429 REPORT_RATE_LIMITED
    currentTime += 10 * 1000;
    const rateLimitedRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/reports`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ reason: 'WRONG_ORDER' });
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.body.error.code).toBe('REPORT_RATE_LIMITED');

    // Different user is not rate limited by User A
    const userBRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/reports`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ reason: 'OTHER', description: '   ' });
    expect(userBRes.status).toBe(201);
    expect(userBRes.body.data.description).toBeNull();

    // After 60 seconds total from User A's first report -> allowed again
    currentTime += 50 * 1000;
    const afterCooldownRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/reports`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ reason: 'MISSING_PAGES' });
    expect(afterCooldownRes.status).toBe(201);
  });

  it('TC-046 (UC-17, BR-034): admin lists/filters PENDING reports and updates status to RESOLVED/DISMISSED; non-admin gets 403', async () => {
    const store = createSeededStore();
    const t1 = new Date('2026-05-10T08:00:00.000Z');
    const t2 = new Date('2026-05-10T09:00:00.000Z');
    const reportPendingId = crypto.randomUUID();
    const reportDismissedId = crypto.randomUUID();

    store.chapterReports.push(
      {
        id: reportPendingId,
        chapterId: IDS.chPub,
        userId: IDS.userA,
        reason: 'BROKEN_IMAGE',
        description: 'Ảnh lỗi',
        status: 'PENDING',
        createdAt: t2,
        updatedAt: t2,
      },
      {
        id: reportDismissedId,
        chapterId: IDS.chPub,
        userId: IDS.userB,
        reason: 'OTHER',
        description: null,
        status: 'DISMISSED',
        createdAt: t1,
        updatedAt: t1,
      },
    );

    const app = createApp({ prismaClient: createMockPrisma(store) });

    // Non-admin USER blocked with 403
    const userListRes = await request(app)
      .get('/api/admin/reports')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(userListRes.status).toBe(403);

    const userPatchRes = await request(app)
      .patch(`/api/admin/reports/${reportPendingId}`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ status: 'RESOLVED' });
    expect(userPatchRes.status).toBe(403);

    // Admin filters PENDING
    const pendingRes = await request(app)
      .get('/api/admin/reports?status=PENDING')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.data).toHaveLength(1);
    expect(pendingRes.body.data[0].id).toBe(reportPendingId);
    expect(pendingRes.body.data[0].user.displayName).toBe('Độc giả A');
    expect(pendingRes.body.data[0].chapter.story.slug).toBe('truyen-so-1');
    expect(pendingRes.body.meta.total).toBe(1);

    // Admin resolves report
    const resolveRes = await request(app)
      .patch(`/api/admin/reports/${reportPendingId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'RESOLVED' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.status).toBe('RESOLVED');

    // Missing report -> 404
    const notFoundRes = await request(app)
      .patch(`/api/admin/reports/${IDS.missingReport}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DISMISSED' });
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error.code).toBe('REPORT_NOT_FOUND');
  });

  it('TC-047 (UC-19, BR-035, EX-025, EX-027, EX-028): star rating upsert recomputes ratingAvg/ratingCount accurately, validates 1..5 integers, and exposes ratings on story DTOs', async () => {
    const store = createSeededStore();
    const app = createApp({ prismaClient: createMockPrisma(store) });

    // EX-025: Guest cannot PUT rating -> 401
    const guestPutRes = await request(app)
      .put(`/api/stories/${IDS.story1}/rating`)
      .send({ score: 5 });
    expect(guestPutRes.status).toBe(401);

    // Guest GET rating -> userScore: null
    const guestGetRes = await request(app).get(`/api/stories/${IDS.story1}/rating`);
    expect(guestGetRes.status).toBe(200);
    expect(guestGetRes.body.data).toEqual({
      ratingAvg: 0,
      ratingCount: 0,
      userScore: null,
    });

    // EX-027: score 0, 6, 3.5 -> 400 VALIDATION_ERROR
    for (const invalidScore of [0, 6, 3.5]) {
      const badRes = await request(app)
        .put(`/api/stories/${IDS.story1}/rating`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ score: invalidScore });
      expect(badRes.status).toBe(400);
      expect(badRes.body.error.code).toBe('VALIDATION_ERROR');
    }

    // EX-028: HIDDEN story -> 404 STORY_NOT_FOUND
    const hiddenRes = await request(app)
      .put(`/api/stories/${IDS.storyHidden}/rating`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ score: 5 });
    expect(hiddenRes.status).toBe(404);
    expect(hiddenRes.body.error.code).toBe('STORY_NOT_FOUND');

    // User A rates 5
    const rateA1 = await request(app)
      .put(`/api/stories/${IDS.story1}/rating`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ score: 5 });
    expect(rateA1.status).toBe(200);
    expect(rateA1.body.data).toEqual({ ratingAvg: 5, ratingCount: 1, userScore: 5 });

    // User B rates 3 -> avg = 4, count = 2
    const rateB = await request(app)
      .put(`/api/stories/${IDS.story1}/rating`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ score: 3 });
    expect(rateB.status).toBe(200);
    expect(rateB.body.data).toEqual({ ratingAvg: 4, ratingCount: 2, userScore: 3 });

    // User A updates to 4 -> avg = 3.5, count = 2 (no duplicate count)
    const rateA2 = await request(app)
      .put(`/api/stories/${IDS.story1}/rating`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ score: 4 });
    expect(rateA2.status).toBe(200);
    expect(rateA2.body.data).toEqual({ ratingAvg: 3.5, ratingCount: 2, userScore: 4 });

    // Authenticated GET returns userScore
    const authGetRes = await request(app)
      .get(`/api/stories/${IDS.story1}/rating`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(authGetRes.status).toBe(200);
    expect(authGetRes.body.data).toEqual({ ratingAvg: 3.5, ratingCount: 2, userScore: 4 });

    // StorySummaryDto & StoryDetailDto expose ratingAvg and ratingCount
    const detailRes = await request(app).get('/api/stories/truyen-so-1');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.ratingAvg).toBe(3.5);
    expect(detailRes.body.data.ratingCount).toBe(2);

    const listRes = await request(app).get('/api/stories');
    expect(listRes.status).toBe(200);
    const listedStory1 = listRes.body.data.find((s: { id: string }) => s.id === IDS.story1);
    expect(listedStory1.ratingAvg).toBe(3.5);
    expect(listedStory1.ratingCount).toBe(2);
  });

  it('TC-048 (UC-20, BR-037) & UC-18 (BR-036): admin dashboard returns KPI counts, 14-day UTC+7 dailyViews, top 5 stories, and notifications/seen updates user', async () => {
    const store = createSeededStore();
    // 2026-05-10 12:00 UTC+7 (2026-05-10T05:00:00Z)
    const nowMs = Date.parse('2026-05-10T05:00:00.000Z');
    const today = getVietnamDay(nowMs);
    const dayOffset = (daysAgo: number) => new Date(today.getTime() - daysAgo * 86_400_000);

    store.chapterReports.push(
      {
        id: crypto.randomUUID(),
        chapterId: IDS.chPub,
        userId: IDS.userA,
        reason: 'BROKEN_IMAGE',
        description: null,
        status: 'PENDING',
        createdAt: new Date(nowMs),
        updatedAt: new Date(nowMs),
      },
      {
        id: crypto.randomUUID(),
        chapterId: IDS.chPub,
        userId: IDS.userB,
        reason: 'OTHER',
        description: null,
        status: 'RESOLVED',
        createdAt: new Date(nowMs),
        updatedAt: new Date(nowMs),
      },
    );

    store.dailyViews.push(
      { id: crypto.randomUUID(), storyId: IDS.story1, day: dayOffset(0), views: 30 },
      { id: crypto.randomUUID(), storyId: IDS.story2, day: dayOffset(0), views: 20 },
      { id: crypto.randomUUID(), storyId: IDS.story1, day: dayOffset(13), views: 15 },
      { id: crypto.randomUUID(), storyId: IDS.story1, day: dayOffset(20), views: 999 }, // outside 14-day window
    );

    const app = createApp({
      prismaClient: createMockPrisma(store),
      now: () => nowMs,
    });

    // Regular user gets 403 on /api/admin/dashboard
    const userDashRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(userDashRes.status).toBe(403);

    // Admin gets full dashboard
    const adminDashRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDashRes.status).toBe(200);

    const { counts, dailyViews, topStories } = adminDashRes.body.data;
    expect(counts).toEqual({
      stories: 7,
      publicStories: 6,
      hiddenStories: 1,
      chapters: 3,
      comments: 2,
      pendingReports: 1,
      totalViews: 1200 + 900 + 800 + 700 + 600 + 100 + 9999,
    });

    expect(dailyViews).toHaveLength(14);
    expect(dailyViews[0]).toEqual({ day: '2026-04-27', views: 15 });
    expect(dailyViews[13]).toEqual({ day: '2026-05-10', views: 50 });
    expect(dailyViews[1].views).toBe(0);

    // Top 5 public stories sorted by totalViews DESC (HIDDEN excluded)
    expect(topStories).toHaveLength(5);
    expect(topStories.map((s: { id: string }) => s.id)).toEqual([
      IDS.story1,
      IDS.story2,
      IDS.story3,
      IDS.story4,
      IDS.story5,
    ]);
    expect(topStories[1].ratingAvg).toBe(4.5);
    expect(topStories[1].ratingCount).toBe(10);

    // UC-18, BR-036: POST /api/notifications/seen requires JWT and updates users.notificationsSeenAt
    const guestSeenRes = await request(app).post('/api/notifications/seen');
    expect(guestSeenRes.status).toBe(401);

    const seenRes = await request(app)
      .post('/api/notifications/seen')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(seenRes.status).toBe(200);
    expect(seenRes.body.data.seenAt).toBe(new Date(nowMs).toISOString());

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.notificationsSeenAt).toBe(new Date(nowMs).toISOString());
  });
});
