import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { signToken } from '../src/lib/jwt.js';
import { getVietnamDay } from '../src/services/rankingService.js';
import type { StoryStatus } from '../src/types/api.js';

interface MockStory {
  id: string;
  title: string;
  slug: string;
  altTitle: string | null;
  author: string | null;
  coverUrl: string | null;
  status: StoryStatus;
  isFeatured: boolean;
  totalViews: number;
  lastChapterAt: Date | null;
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

interface MockGenre {
  id: string;
  name: string;
  slug: string;
}

interface MockBookmark {
  id: string;
  userId: string;
  storyId: string;
  createdAt: Date;
}

interface MockDailyView {
  id: string;
  storyId: string;
  day: Date;
  views: number;
}

interface MockReadingHistory {
  userId: string;
  storyId: string;
  updatedAt: Date;
}

interface MockStore {
  stories: MockStory[];
  chapters: MockChapter[];
  genres: MockGenre[];
  storyGenres: Array<{ storyId: string; genreId: string }>;
  bookmarks: MockBookmark[];
  dailyViews: MockDailyView[];
  readingHistories: MockReadingHistory[];
  failDailyViewUpsert?: boolean;
}

const IDS = {
  userA: '11111111-1111-4111-8111-111111111111',
  genreAction: '44444444-4444-4444-8444-444444444441',
  storyA: '55555555-5555-4555-8555-555555555501',
  storyB: '55555555-5555-4555-8555-555555555502',
  storyC: '55555555-5555-4555-8555-555555555503',
  storyTie: '55555555-5555-4555-8555-555555555504',
  storyZero: '55555555-5555-4555-8555-555555555505',
  storyHidden: '55555555-5555-4555-8555-555555555599',
  storyOrphan: '55555555-5555-4555-8555-555555555888',
  chA1: '66666666-6666-4666-8666-666666666601',
  chB1: '66666666-6666-4666-8666-666666666602',
};

function createMockPrisma(store: MockStore): PrismaClient {
  function hydrateStory(story: MockStory) {
    const chapters = store.chapters
      .filter((c) => c.storyId === story.id && c.isPublished)
      .sort((a, b) => b.chapterNumber - a.chapterNumber)
      .slice(0, 3);
    const storyGenres = store.storyGenres
      .filter((sg) => sg.storyId === story.id)
      .map((sg) => ({
        genre: store.genres.find((g) => g.id === sg.genreId)!,
      }));
    return { ...story, chapters, storyGenres };
  }

  function matchesStatus(story: MockStory, statusFilter: unknown): boolean {
    if (!statusFilter) return true;
    if (typeof statusFilter === 'string') return story.status === statusFilter;
    if (typeof statusFilter === 'object' && 'in' in statusFilter) {
      return (statusFilter as { in: StoryStatus[] }).in.includes(story.status);
    }
    return true;
  }

  const client = {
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
      findMany: async ({ where }: { where?: Record<string, unknown> }) => {
        return store.stories
          .filter((s) => {
            if (where?.id && typeof where.id === 'object' && 'in' in where.id) {
              if (!(where.id as { in: string[] }).in.includes(s.id)) return false;
            }
            if (!matchesStatus(s, where?.status)) return false;
            return true;
          })
          .map(hydrateStory);
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { totalViews?: { increment: number } };
      }) => {
        await Promise.resolve();
        const story = store.stories.find((s) => s.id === where.id)!;
        if (data.totalViews?.increment) {
          story.totalViews += data.totalViews.increment;
        }
        return story;
      },
    },

    chapter: {
      findFirst: async ({
        where,
      }: {
        where: {
          storyId: string;
          isPublished?: boolean;
          chapterNumber?: number | { lt?: number; gt?: number };
        };
      }) => {
        const matched = store.chapters.filter((c) => {
          if (c.storyId !== where.storyId) return false;
          if (where.isPublished !== undefined && c.isPublished !== where.isPublished) return false;
          if (typeof where.chapterNumber === 'number' && c.chapterNumber !== where.chapterNumber) {
            return false;
          }
          if (typeof where.chapterNumber === 'object') {
            if (where.chapterNumber.lt !== undefined && !(c.chapterNumber < where.chapterNumber.lt)) {
              return false;
            }
            if (where.chapterNumber.gt !== undefined && !(c.chapterNumber > where.chapterNumber.gt)) {
              return false;
            }
          }
          return true;
        });
        if (matched.length === 0) return null;
        return { ...matched[0], pages: [] };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { viewCount?: { increment: number } };
      }) => {
        await Promise.resolve();
        const ch = store.chapters.find((c) => c.id === where.id)!;
        if (data.viewCount?.increment) {
          ch.viewCount += data.viewCount.increment;
        }
        return ch;
      },
    },

    readingHistory: {
      findMany: async ({
        where,
      }: {
        where: { userId: string; storyId?: { in: string[] } };
      }) => {
        return store.readingHistories.filter(
          (h) =>
            h.userId === where.userId &&
            (!where.storyId || where.storyId.in.includes(h.storyId)),
        );
      },
      findFirst: async ({ where }: { where: { userId: string; storyId: string } }) => {
        return (
          store.readingHistories.find(
            (h) => h.userId === where.userId && h.storyId === where.storyId,
          ) ?? null
        );
      },
    },

    bookmark: {
      findMany: async ({
        where,
        take,
      }: {
        where: {
          userId: string;
          storyId?: { in: string[] };
          story?: { status: { in: StoryStatus[] } };
        };
        take?: number;
      }) => {
        let rows = store.bookmarks.filter((b) => {
          if (b.userId !== where.userId) return false;
          if (where.storyId && !where.storyId.in.includes(b.storyId)) return false;
          const story = store.stories.find((s) => s.id === b.storyId);
          if (!story) return false;
          if (where.story && !matchesStatus(story, where.story.status)) return false;
          return true;
        });
        rows = rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        if (take !== undefined) {
          rows = rows.slice(0, take);
        }
        return rows.map((b) => ({
          ...b,
          story: hydrateStory(store.stories.find((s) => s.id === b.storyId)!),
        }));
      },
      upsert: async ({
        where,
        create,
      }: {
        where: { userId_storyId: { userId: string; storyId: string } };
        create: { userId: string; storyId: string; createdAt?: Date };
      }) => {
        let record = store.bookmarks.find(
          (b) =>
            b.userId === where.userId_storyId.userId &&
            b.storyId === where.userId_storyId.storyId,
        );
        if (!record) {
          record = {
            id: crypto.randomUUID(),
            userId: create.userId,
            storyId: create.storyId,
            createdAt: create.createdAt ?? new Date(),
          };
          store.bookmarks.push(record);
        }
        return {
          ...record,
          story: hydrateStory(store.stories.find((s) => s.id === record.storyId)!),
        };
      },
      create: async ({ data }: { data: { userId: string; storyId: string; createdAt?: Date } }) => {
        const record: MockBookmark = {
          id: crypto.randomUUID(),
          userId: data.userId,
          storyId: data.storyId,
          createdAt: data.createdAt ?? new Date(),
        };
        store.bookmarks.push(record);
        return record;
      },
      update: async ({
        where,
        data,
      }: {
        where: { userId_storyId: { userId: string; storyId: string } };
        data: { createdAt?: Date };
      }) => {
        const record = store.bookmarks.find(
          (b) =>
            b.userId === where.userId_storyId.userId &&
            b.storyId === where.userId_storyId.storyId,
        )!;
        if (data.createdAt) {
          record.createdAt = data.createdAt;
        }
        return record;
      },
      deleteMany: async ({ where }: { where: { userId: string; storyId: string } }) => {
        const before = store.bookmarks.length;
        store.bookmarks = store.bookmarks.filter(
          (b) => !(b.userId === where.userId && b.storyId === where.storyId),
        );
        return { count: before - store.bookmarks.length };
      },
    },

    storyDailyView: {
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { storyId_day: { storyId: string; day: Date } };
        create: { storyId: string; day: Date; views: number };
        update: { views: { increment: number } };
      }) => {
        await Promise.resolve();
        if (store.failDailyViewUpsert) {
          throw new Error('simulated story_daily_views write failure');
        }
        const dayKey = where.storyId_day.day.toISOString().slice(0, 10);
        const existing = store.dailyViews.find(
          (d) =>
            d.storyId === where.storyId_day.storyId &&
            d.day.toISOString().slice(0, 10) === dayKey,
        );
        if (existing) {
          existing.views += update.views.increment;
          return existing;
        }
        const created: MockDailyView = {
          id: crypto.randomUUID(),
          storyId: create.storyId,
          day: create.day,
          views: create.views,
        };
        store.dailyViews.push(created);
        return created;
      },
      groupBy: async ({
        where,
      }: {
        by: string[];
        where: {
          day: { gte?: Date; lte?: Date };
          story?: { status?: { in: StoryStatus[] } };
        };
        _sum: { views: true };
      }) => {
        const sums = new Map<string, number>();
        for (const row of store.dailyViews) {
          const story = store.stories.find((s) => s.id === row.storyId);
          if (!story) continue;
          if (where.story && !matchesStatus(story, where.story.status)) continue;
          if (where.day.gte && row.day.getTime() < where.day.gte.getTime()) continue;
          if (where.day.lte && row.day.getTime() > where.day.lte.getTime()) continue;
          sums.set(row.storyId, (sums.get(row.storyId) ?? 0) + row.views);
        }
        return [...sums.entries()].map(([storyId, views]) => ({
          storyId,
          _sum: { views },
        }));
      },
    },

    $transaction: async (arg: Array<Promise<unknown>> | ((tx: unknown) => Promise<unknown>)) => {
      if (typeof arg === 'function') {
        return arg(client);
      }
      // Snapshot for rollback emulation on array transaction failure (EX-023)
      const storyViewsSnap = store.stories.map((s) => ({ id: s.id, totalViews: s.totalViews }));
      const chapterViewsSnap = store.chapters.map((c) => ({ id: c.id, viewCount: c.viewCount }));
      const dailyViewsSnap = store.dailyViews.map((d) => ({ ...d }));
      try {
        return await Promise.all(arg);
      } catch (err) {
        for (const snap of storyViewsSnap) {
          const s = store.stories.find((x) => x.id === snap.id);
          if (s) s.totalViews = snap.totalViews;
        }
        for (const snap of chapterViewsSnap) {
          const c = store.chapters.find((x) => x.id === snap.id);
          if (c) c.viewCount = snap.viewCount;
        }
        store.dailyViews = dailyViewsSnap;
        throw err;
      }
    },
  };

  return client as unknown as PrismaClient;
}

function createSeededStore(): MockStore {
  return {
    genres: [{ id: IDS.genreAction, name: 'Hành động', slug: 'hanh-dong' }],
    stories: [
      {
        id: IDS.storyA,
        title: 'Alpha Truyện',
        slug: 'alpha-truyen',
        altTitle: null,
        author: 'Tác giả A',
        coverUrl: '/uploads/covers/a.webp',
        status: 'ONGOING',
        isFeatured: true,
        totalViews: 500,
        lastChapterAt: new Date('2026-05-01T10:00:00.000Z'),
      },
      {
        id: IDS.storyB,
        title: 'Beta Truyện',
        slug: 'beta-truyen',
        altTitle: null,
        author: 'Tác giả B',
        coverUrl: '/uploads/covers/b.webp',
        status: 'COMPLETED',
        isFeatured: false,
        totalViews: 1000,
        lastChapterAt: new Date('2026-04-20T10:00:00.000Z'),
      },
      {
        id: IDS.storyC,
        title: 'Gamma Truyện',
        slug: 'gamma-truyen',
        altTitle: null,
        author: 'Tác giả C',
        coverUrl: null,
        status: 'ONGOING',
        isFeatured: false,
        totalViews: 500,
        lastChapterAt: new Date('2026-04-15T10:00:00.000Z'),
      },
      {
        id: IDS.storyTie,
        title: 'Aaa Tie Truyện',
        slug: 'aaa-tie-truyen',
        altTitle: null,
        author: 'Tác giả Tie',
        coverUrl: null,
        status: 'ONGOING',
        isFeatured: false,
        totalViews: 500,
        lastChapterAt: new Date('2026-04-10T10:00:00.000Z'),
      },
      {
        id: IDS.storyZero,
        title: 'Zero Views Truyện',
        slug: 'zero-views-truyen',
        altTitle: null,
        author: null,
        coverUrl: null,
        status: 'ONGOING',
        isFeatured: false,
        totalViews: 0,
        lastChapterAt: null,
      },
      {
        id: IDS.storyHidden,
        title: 'Truyện Ẩn',
        slug: 'truyen-an',
        altTitle: null,
        author: null,
        coverUrl: null,
        status: 'HIDDEN',
        isFeatured: false,
        totalViews: 99999,
        lastChapterAt: new Date('2026-05-01T10:00:00.000Z'),
      },
    ],
    storyGenres: [
      { storyId: IDS.storyA, genreId: IDS.genreAction },
      { storyId: IDS.storyB, genreId: IDS.genreAction },
    ],
    chapters: [
      {
        id: IDS.chA1,
        storyId: IDS.storyA,
        chapterNumber: 1,
        title: 'Chương 1',
        isPublished: true,
        viewCount: 10,
        publishedAt: new Date('2026-05-01T10:00:00.000Z'),
      },
      {
        id: IDS.chB1,
        storyId: IDS.storyB,
        chapterNumber: 1,
        title: 'Chương 1',
        isPublished: true,
        viewCount: 5,
        publishedAt: new Date('2026-04-20T10:00:00.000Z'),
      },
    ],
    bookmarks: [],
    dailyViews: [],
    readingHistories: [],
  };
}

describe('Bookmarks, Story Daily Views & Ranking APIs (T10)', () => {
  const token = signToken({
    sub: IDS.userA,
    email: 'user@example.com',
    role: 'USER',
  });

  it('TC-037 (BR-027): PUT bookmark is idempotent, rejects HIDDEN with 404, hides hidden bookmarks without deleting, and computes hasNewChapter', async () => {
    const store = createSeededStore();
    store.readingHistories.push(
      { userId: IDS.userA, storyId: IDS.storyA, updatedAt: new Date('2026-04-30T10:00:00.000Z') }, // older than lastChapterAt -> true
      { userId: IDS.userA, storyId: IDS.storyB, updatedAt: new Date('2026-04-25T10:00:00.000Z') }, // newer than lastChapterAt -> false
    );
    const app = createApp({ prismaClient: createMockPrisma(store) });

    // PUT twice -> 200 both times, 1 record
    const res1 = await request(app)
      .put(`/api/bookmarks/${IDS.storyA}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res1.status).toBe(200);
    expect(res1.body.data.storyId).toBe(IDS.storyA);
    expect(res1.body.data.hasNewChapter).toBe(true);
    expect(res1.body.data.story.genres).toHaveLength(1);

    const res2 = await request(app)
      .put(`/api/bookmarks/${IDS.storyA}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res2.status).toBe(200);
    expect(store.bookmarks).toHaveLength(1);

    // PUT HIDDEN story -> 404 STORY_NOT_FOUND
    const resHidden = await request(app)
      .put(`/api/bookmarks/${IDS.storyHidden}`)
      .set('Authorization', `Bearer ${token}`);
    expect(resHidden.status).toBe(404);
    expect(resHidden.body.error.code).toBe('STORY_NOT_FOUND');

    // Add storyB (read after lastChapterAt -> hasNewChapter false) and storyC (no history -> hasNewChapter false)
    await request(app)
      .put(`/api/bookmarks/${IDS.storyB}`)
      .set('Authorization', `Bearer ${token}`);
    await request(app)
      .put(`/api/bookmarks/${IDS.storyC}`)
      .set('Authorization', `Bearer ${token}`);

    // Existing bookmark on a story that later becomes HIDDEN is not returned, but not deleted
    store.bookmarks.push({
      id: crypto.randomUUID(),
      userId: IDS.userA,
      storyId: IDS.storyHidden,
      createdAt: new Date('2026-05-02T00:00:00.000Z'),
    });

    const listRes = await request(app)
      .get('/api/bookmarks')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    const ids = listRes.body.data.map((b: { storyId: string }) => b.storyId);
    expect(ids).not.toContain(IDS.storyHidden);
    expect(ids).toHaveLength(3);
    expect(store.bookmarks.some((b) => b.storyId === IDS.storyHidden)).toBe(true);

    const byId = new Map(
      listRes.body.data.map((b: { storyId: string; hasNewChapter: boolean }) => [
        b.storyId,
        b.hasNewChapter,
      ]),
    );
    expect(byId.get(IDS.storyA)).toBe(true);
    expect(byId.get(IDS.storyB)).toBe(false);
    expect(byId.get(IDS.storyC)).toBe(false);
  });

  it('TC-038 (BR-027, EX-021): requires JWT on all bookmark endpoints and DELETE is idempotent', async () => {
    const store = createSeededStore();
    const app = createApp({ prismaClient: createMockPrisma(store) });

    expect((await request(app).get('/api/bookmarks')).status).toBe(401);
    expect((await request(app).put(`/api/bookmarks/${IDS.storyA}`)).status).toBe(401);
    expect((await request(app).delete(`/api/bookmarks/${IDS.storyA}`)).status).toBe(401);
    expect((await request(app).post('/api/bookmarks/sync').send({ items: [] })).status).toBe(401);

    // DELETE non-existent bookmark -> 200
    const delNonExistent = await request(app)
      .delete(`/api/bookmarks/${IDS.storyA}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delNonExistent.status).toBe(200);
    expect(delNonExistent.body.data).toEqual({ deleted: true });

    // Invalid UUID -> 400 VALIDATION_ERROR
    const invalidId = await request(app)
      .put('/api/bookmarks/not-a-uuid')
      .set('Authorization', `Bearer ${token}`);
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('TC-039 (BR-029, EX-022): sync unions bookmarks keeping earlier createdAt, skips orphan/hidden storyIds, and rejects >200 items or invalid UUID', async () => {
    const store = createSeededStore();
    store.bookmarks.push(
      {
        id: crypto.randomUUID(),
        userId: IDS.userA,
        storyId: IDS.storyA,
        createdAt: new Date('2026-04-10T00:00:00.000Z'), // server later than local
      },
      {
        id: crypto.randomUUID(),
        userId: IDS.userA,
        storyId: IDS.storyB,
        createdAt: new Date('2026-04-01T00:00:00.000Z'), // server earlier than local
      },
    );
    const app = createApp({ prismaClient: createMockPrisma(store) });

    const syncRes = await request(app)
      .post('/api/bookmarks/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [
          { storyId: IDS.storyA, createdAt: '2026-04-05T00:00:00.000Z' }, // earlier -> wins
          { storyId: IDS.storyB, createdAt: '2026-04-15T00:00:00.000Z' }, // later -> keep server
          { storyId: IDS.storyC, createdAt: '2026-04-20T00:00:00.000Z' }, // new
          { storyId: IDS.storyOrphan, createdAt: '2026-04-20T00:00:00.000Z' }, // orphan -> skipped
          { storyId: IDS.storyHidden, createdAt: '2026-04-20T00:00:00.000Z' }, // hidden -> skipped
        ],
      });

    expect(syncRes.status).toBe(200);
    expect(syncRes.body.data).toHaveLength(3);

    const byId = new Map<string, string>(
      syncRes.body.data.map((b: { storyId: string; createdAt: string }) => [
        b.storyId,
        b.createdAt,
      ]),
    );
    expect(byId.get(IDS.storyA)).toBe('2026-04-05T00:00:00.000Z');
    expect(byId.get(IDS.storyB)).toBe('2026-04-01T00:00:00.000Z');
    expect(byId.get(IDS.storyC)).toBe('2026-04-20T00:00:00.000Z');

    // Ordered by createdAt DESC: storyC (Apr 20) -> storyA (Apr 5) -> storyB (Apr 1)
    expect(syncRes.body.data.map((b: { storyId: string }) => b.storyId)).toEqual([
      IDS.storyC,
      IDS.storyA,
      IDS.storyB,
    ]);

    // 201 items -> 400 VALIDATION_ERROR
    const tooMany = Array.from({ length: 201 }, () => ({
      storyId: IDS.storyA,
      createdAt: '2026-04-01T00:00:00.000Z',
    }));
    const resTooMany = await request(app)
      .post('/api/bookmarks/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: tooMany });
    expect(resTooMany.status).toBe(400);
    expect(resTooMany.body.error.code).toBe('VALIDATION_ERROR');

    // Invalid storyId UUID -> 400 VALIDATION_ERROR
    const resInvalid = await request(app)
      .post('/api/bookmarks/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [{ storyId: 'bad-id', createdAt: '2026-04-01T00:00:00.000Z' }] });
    expect(resInvalid.status).toBe(400);
    expect(resInvalid.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('TC-041 (BR-030, EX-023): records +1 daily view in UTC+7 after anti-F5 dedup, skips ?preload=1, and does not block reading when daily view write fails', async () => {
    const store = createSeededStore();
    // 2026-05-01T18:00:00Z is 2026-05-02 01:00 in Asia/Ho_Chi_Minh (UTC+7)
    const nowMs = Date.parse('2026-05-01T18:00:00.000Z');
    const app = createApp({
      prismaClient: createMockPrisma(store),
      now: () => nowMs,
    });

    // ?preload=1 must not increment views or dailyViews
    const preloadRes = await request(app).get('/api/stories/alpha-truyen/chapters/1?preload=1');
    expect(preloadRes.status).toBe(200);
    expect(store.dailyViews).toHaveLength(0);
    expect(store.chapters[0].viewCount).toBe(10);

    // 5 consecutive opens within 10 minutes -> +1 total
    for (let i = 0; i < 5; i++) {
      const res = await request(app).get('/api/stories/alpha-truyen/chapters/1');
      expect(res.status).toBe(200);
      expect(res.body.data.viewCount).toBe(11);
    }
    expect(store.dailyViews).toHaveLength(1);
    expect(store.dailyViews[0].storyId).toBe(IDS.storyA);
    expect(store.dailyViews[0].day.toISOString().slice(0, 10)).toBe('2026-05-02');
    expect(store.dailyViews[0].views).toBe(1);
    expect(store.stories[0].totalViews).toBe(501);

    // EX-023: daily view write failure rolls back transaction, logs error, and still returns chapter 200
    store.failDailyViewUpsert = true;
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failRes = await request(app).get('/api/stories/beta-truyen/chapters/1');
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.chapterNumber).toBe(1);
    expect(failRes.body.data.viewCount).toBe(5); // rolled back, not incremented
    expect(store.chapters[1].viewCount).toBe(5);
    expect(store.stories[1].totalViews).toBe(1000);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('TC-042 (BR-031, EX-024): ranks stories accurately across day/week/month with tie-breakers, excludes HIDDEN & 0-view stories, validates params, and handles empty state', async () => {
    const store = createSeededStore();
    // Fixed now: 2026-05-10 12:00 UTC+7 (2026-05-10T05:00:00Z)
    const nowMs = Date.parse('2026-05-10T05:00:00.000Z');
    const today = getVietnamDay(nowMs); // 2026-05-10
    const dayOffset = (daysAgo: number) => new Date(today.getTime() - daysAgo * 86_400_000);

    const app = createApp({
      prismaClient: createMockPrisma(store),
      now: () => nowMs,
    });

    // EX-024: empty state returns []
    const emptyRes = await request(app).get('/api/ranking?period=week');
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data).toEqual([]);

    // Seed daily views:
    // - storyA (totalViews=500): today=5, 3d ago=10, 10d ago=50
    // - storyB (totalViews=1000): today=5, 3d ago=5, 10d ago=100
    // - storyC (totalViews=500): today=5, 40d ago=999 (older than 30d -> ignored)
    // - storyTie (totalViews=500, title='Aaa Tie Truyện'): today=5
    // - storyZero: today=0 (0 views -> excluded)
    // - storyHidden: today=9999 (HIDDEN -> excluded)
    store.dailyViews.push(
      { id: crypto.randomUUID(), storyId: IDS.storyA, day: dayOffset(0), views: 5 },
      { id: crypto.randomUUID(), storyId: IDS.storyA, day: dayOffset(3), views: 10 },
      { id: crypto.randomUUID(), storyId: IDS.storyA, day: dayOffset(10), views: 50 },
      { id: crypto.randomUUID(), storyId: IDS.storyB, day: dayOffset(0), views: 5 },
      { id: crypto.randomUUID(), storyId: IDS.storyB, day: dayOffset(3), views: 5 },
      { id: crypto.randomUUID(), storyId: IDS.storyB, day: dayOffset(10), views: 100 },
      { id: crypto.randomUUID(), storyId: IDS.storyC, day: dayOffset(0), views: 5 },
      { id: crypto.randomUUID(), storyId: IDS.storyC, day: dayOffset(40), views: 999 },
      { id: crypto.randomUUID(), storyId: IDS.storyTie, day: dayOffset(0), views: 5 },
      { id: crypto.randomUUID(), storyId: IDS.storyZero, day: dayOffset(0), views: 0 },
      { id: crypto.randomUUID(), storyId: IDS.storyHidden, day: dayOffset(0), views: 9999 },
    );

    // period=day: all 4 public stories tied at 5 views -> tie-break totalViews DESC (storyB=1000), then title ASC (Aaa Tie < Alpha < Gamma)
    const dayRes = await request(app).get('/api/ranking?period=day&limit=10');
    expect(dayRes.status).toBe(200);
    expect(
      dayRes.body.data.map((s: { id: string; rankViews: number }) => ({
        id: s.id,
        rankViews: s.rankViews,
      })),
    ).toEqual([
      { id: IDS.storyB, rankViews: 5 },
      { id: IDS.storyTie, rankViews: 5 },
      { id: IDS.storyA, rankViews: 5 },
      { id: IDS.storyC, rankViews: 5 },
    ]);

    // period=week (7 days): storyA=15, storyB=10, storyTie=5, storyC=5
    const weekRes = await request(app).get('/api/ranking?period=week&limit=2');
    expect(weekRes.status).toBe(200);
    expect(
      weekRes.body.data.map((s: { id: string; rankViews: number }) => ({
        id: s.id,
        rankViews: s.rankViews,
      })),
    ).toEqual([
      { id: IDS.storyA, rankViews: 15 },
      { id: IDS.storyB, rankViews: 10 },
    ]);

    // period=month (30 days): storyB=110, storyA=65, storyTie=5, storyC=5 (40d ago ignored)
    const monthRes = await request(app).get('/api/ranking?period=month');
    expect(monthRes.status).toBe(200);
    expect(
      monthRes.body.data.map((s: { id: string; rankViews: number }) => ({
        id: s.id,
        rankViews: s.rankViews,
      })),
    ).toEqual([
      { id: IDS.storyB, rankViews: 110 },
      { id: IDS.storyA, rankViews: 65 },
      { id: IDS.storyTie, rankViews: 5 },
      { id: IDS.storyC, rankViews: 5 },
    ]);

    // Validation: limit > 50 or invalid period -> 400 VALIDATION_ERROR
    const badLimit = await request(app).get('/api/ranking?period=week&limit=51');
    expect(badLimit.status).toBe(400);
    expect(badLimit.body.error.code).toBe('VALIDATION_ERROR');

    const badPeriod = await request(app).get('/api/ranking?period=year');
    expect(badPeriod.status).toBe(400);
    expect(badPeriod.body.error.code).toBe('VALIDATION_ERROR');
  });
});
