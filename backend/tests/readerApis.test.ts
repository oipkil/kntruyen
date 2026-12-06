import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { createApp, resolveTrustProxy } from '../src/app.js';
import { signToken, verifyToken } from '../src/lib/jwt.js';
import { buildSearchText } from '../src/lib/text.js';
import { createAuthRateLimiter } from '../src/middlewares/rateLimiters.js';
import type { BannerPosition, StoryStatus, UserRole } from '../src/types/api.js';

interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

interface GenreRecord {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
}

interface StoryRecord {
  id: string;
  title: string;
  slug: string;
  altTitle: string | null;
  author: string | null;
  description: string | null;
  coverUrl: string | null;
  searchText: string;
  status: StoryStatus;
  isFeatured: boolean;
  totalViews: number;
  lastChapterAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoryGenreRecord {
  storyId: string;
  genreId: string;
}

interface ChapterRecord {
  id: string;
  storyId: string;
  chapterNumber: number;
  title: string | null;
  isPublished: boolean;
  viewCount: number;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface ChapterPageRecord {
  id: string;
  chapterId: string;
  pageNumber: number;
  imageUrl: string;
  width: number | null;
  height: number | null;
  isLocalUpload: boolean;
  createdAt: Date;
}

interface ReadingHistoryRecord {
  id: string;
  userId: string;
  storyId: string;
  lastChapterId: string;
  pageIndex: number;
  scrollPercent: number;
  readChapterIds: string[];
  updatedAt: Date;
}

interface CommentRecord {
  id: string;
  chapterId: string;
  userId: string;
  content: string;
  createdAt: Date;
}

interface SiteConfigRecord {
  id: number;
  vietqrEnabled: boolean;
  vietqrBankId: string;
  vietqrAccountNo: string;
  vietqrAccountName: string;
  vietqrDefaultMessage: string;
  vietqrThankYouText: string;
  sponsorEnabled: boolean;
  sponsorUrls: string[];
  cooldownMinutes: number;
  updatedAt: Date;
}

interface BannerRecord {
  id: string;
  title: string;
  position: BannerPosition;
  imageUrl: string;
  targetUrl: string;
  width: number;
  height: number;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MockStore {
  users: UserRecord[];
  genres: GenreRecord[];
  stories: StoryRecord[];
  storyGenres: StoryGenreRecord[];
  chapters: ChapterRecord[];
  chapterPages: ChapterPageRecord[];
  readingHistories: ReadingHistoryRecord[];
  comments: CommentRecord[];
  siteConfig: SiteConfigRecord | null;
  banners: BannerRecord[];
}

function createInMemoryPrisma(store: MockStore): PrismaClient {
  function matchesStoryWhere(story: StoryRecord, where: Record<string, unknown>): boolean {
    if (where.id && typeof where.id === 'object' && 'in' in where.id) {
      const ids = (where.id as { in: string[] }).in;
      if (!ids.includes(story.id)) return false;
    } else if (typeof where.id === 'string' && story.id !== where.id) {
      return false;
    }

    if (typeof where.slug === 'string' && story.slug !== where.slug) {
      return false;
    }

    if (typeof where.status === 'string' && story.status !== where.status) {
      return false;
    } else if (where.status && typeof where.status === 'object' && 'in' in where.status) {
      const statuses = (where.status as { in: StoryStatus[] }).in;
      if (!statuses.includes(story.status)) return false;
    }

    if (typeof where.isFeatured === 'boolean' && story.isFeatured !== where.isFeatured) {
      return false;
    }

    if (
      where.searchText &&
      typeof where.searchText === 'object' &&
      'contains' in where.searchText
    ) {
      const needle = (where.searchText as { contains: string }).contains;
      if (!story.searchText.includes(needle)) return false;
    }

    if (
      where.storyGenres &&
      typeof where.storyGenres === 'object' &&
      'some' in where.storyGenres
    ) {
      const some = (where.storyGenres as { some: { genre?: { slug?: string } } }).some;
      const targetSlug = some.genre?.slug;
      if (targetSlug) {
        const matchingGenreIds = store.genres
          .filter((g) => g.slug === targetSlug)
          .map((g) => g.id);
        const hasMatch = store.storyGenres.some(
          (sg) => sg.storyId === story.id && matchingGenreIds.includes(sg.genreId),
        );
        if (!hasMatch) return false;
      }
    }

    if (Array.isArray(where.AND)) {
      const subClauses = where.AND as Array<Record<string, unknown>>;
      if (!subClauses.every((sub) => matchesStoryWhere(story, sub))) {
        return false;
      }
    }

    return true;
  }

  function filterStories(where?: Record<string, unknown>): StoryRecord[] {
    if (!where) return [...store.stories];
    return store.stories.filter((story) => matchesStoryWhere(story, where));
  }

  function hydrateStory(story: StoryRecord, include?: Record<string, unknown>) {
    const result: Record<string, unknown> = { ...story };

    if (include?.storyGenres) {
      result.storyGenres = store.storyGenres
        .filter((sg) => sg.storyId === story.id)
        .map((sg) => ({
          ...sg,
          genre: store.genres.find((g) => g.id === sg.genreId)!,
        }));
    }

    if (include?.chapters && typeof include.chapters === 'object') {
      const chOpt = include.chapters as {
        where?: { isPublished?: boolean };
        orderBy?: { chapterNumber?: 'asc' | 'desc' };
        take?: number;
      };
      let list = store.chapters.filter((ch) => ch.storyId === story.id);
      if (chOpt.where?.isPublished !== undefined) {
        list = list.filter((ch) => ch.isPublished === chOpt.where!.isPublished);
      }
      if (chOpt.orderBy?.chapterNumber === 'desc') {
        list.sort((a, b) => b.chapterNumber - a.chapterNumber);
      } else if (chOpt.orderBy?.chapterNumber === 'asc') {
        list.sort((a, b) => a.chapterNumber - b.chapterNumber);
      }
      if (typeof chOpt.take === 'number') {
        list = list.slice(0, chOpt.take);
      }
      result.chapters = list;
    }

    return result;
  }

  function hydrateHistory(row: ReadingHistoryRecord) {
    const story = store.stories.find((s) => s.id === row.storyId)!;
    const lastChapter = store.chapters.find((c) => c.id === row.lastChapterId)!;
    return {
      ...row,
      story: {
        title: story.title,
        slug: story.slug,
        coverUrl: story.coverUrl,
      },
      lastChapter: {
        chapterNumber: lastChapter.chapterNumber,
      },
    };
  }

  const mockClient = {
    user: {
      findUnique: async ({ where }: { where: { id?: string; email?: string } }) => {
        if (where.email !== undefined) {
          return store.users.find((u) => u.email === where.email) ?? null;
        }
        if (where.id !== undefined) {
          return store.users.find((u) => u.id === where.id) ?? null;
        }
        return null;
      },
      create: async ({
        data,
      }: {
        data: {
          email: string;
          passwordHash: string;
          displayName: string;
          role: UserRole;
        };
      }) => {
        const now = new Date();
        const record: UserRecord = {
          id: crypto.randomUUID(),
          email: data.email,
          passwordHash: data.passwordHash,
          displayName: data.displayName,
          role: data.role,
          createdAt: now,
          updatedAt: now,
        };
        store.users.push(record);
        return record;
      },
    },

    siteConfig: {
      findUnique: async ({ where }: { where: { id: number } }) => {
        return store.siteConfig && store.siteConfig.id === where.id ? store.siteConfig : null;
      },
    },

    banner: {
      findMany: async ({ where }: { where?: { isActive?: boolean } }) => {
        let list = [...store.banners];
        if (where?.isActive !== undefined) {
          list = list.filter((b) => b.isActive === where.isActive);
        }
        list.sort((a, b) => {
          if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
          return b.createdAt.getTime() - a.createdAt.getTime();
        });
        return list;
      },
    },

    genre: {
      findMany: async () => {
        return [...store.genres].sort((a, b) => a.name.localeCompare(b.name));
      },
    },

    story: {
      findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
        if (where.id) return store.stories.find((s) => s.id === where.id) ?? null;
        if (where.slug) return store.stories.find((s) => s.slug === where.slug) ?? null;
        return null;
      },
      findFirst: async ({
        where,
        include,
      }: {
        where?: Record<string, unknown>;
        include?: Record<string, unknown>;
      }) => {
        const match = filterStories(where)[0];
        if (!match) return null;
        return hydrateStory(match, include);
      },
      findMany: async ({
        where,
        orderBy,
        skip = 0,
        take,
        include,
      }: {
        where?: Record<string, unknown>;
        orderBy?: Array<Record<string, unknown>>;
        skip?: number;
        take?: number;
        include?: Record<string, unknown>;
      }) => {
        const list = filterStories(where);
        if (orderBy && orderBy.length > 0) {
          const primary = orderBy[0]!;
          if ('totalViews' in primary) {
            list.sort(
              (a, b) =>
                b.totalViews - a.totalViews || b.createdAt.getTime() - a.createdAt.getTime(),
            );
          } else if ('lastChapterAt' in primary) {
            list.sort((a, b) => {
              const aTime = a.lastChapterAt ? a.lastChapterAt.getTime() : -Infinity;
              const bTime = b.lastChapterAt ? b.lastChapterAt.getTime() : -Infinity;
              if (aTime !== bTime) return bTime - aTime;
              return b.createdAt.getTime() - a.createdAt.getTime();
            });
          } else if ('createdAt' in primary) {
            list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          }
        }
        const sliced = take !== undefined ? list.slice(skip, skip + take) : list.slice(skip);
        return sliced.map((s) => hydrateStory(s, include));
      },
      count: async ({ where }: { where?: Record<string, unknown> }) => {
        return filterStories(where).length;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { totalViews?: { increment: number } };
      }) => {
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
        orderBy,
        include,
      }: {
        where?: {
          id?: string;
          storyId?: string;
          chapterNumber?: number | { lt?: number; gt?: number };
          isPublished?: boolean;
          story?: { status?: { in: StoryStatus[] } };
        };
        orderBy?: { chapterNumber?: 'asc' | 'desc' };
        include?: { pages?: unknown };
      }) => {
        let list = [...store.chapters];
        if (where?.id) list = list.filter((c) => c.id === where.id);
        if (where?.storyId) list = list.filter((c) => c.storyId === where.storyId);
        if (where?.isPublished !== undefined) {
          list = list.filter((c) => c.isPublished === where.isPublished);
        }
        if (typeof where?.chapterNumber === 'number') {
          list = list.filter((c) => c.chapterNumber === where.chapterNumber);
        } else if (where?.chapterNumber && typeof where.chapterNumber === 'object') {
          if (where.chapterNumber.lt !== undefined) {
            list = list.filter((c) => c.chapterNumber < where.chapterNumber!.lt!);
          }
          if (where.chapterNumber.gt !== undefined) {
            list = list.filter((c) => c.chapterNumber > where.chapterNumber!.gt!);
          }
        }
        if (where?.story?.status?.in) {
          const allowed = where.story.status.in;
          list = list.filter((c) => {
            const parent = store.stories.find((s) => s.id === c.storyId);
            return parent !== undefined && allowed.includes(parent.status);
          });
        }
        if (orderBy?.chapterNumber === 'desc') {
          list.sort((a, b) => b.chapterNumber - a.chapterNumber);
        } else if (orderBy?.chapterNumber === 'asc') {
          list.sort((a, b) => a.chapterNumber - b.chapterNumber);
        }
        const match = list[0];
        if (!match) return null;
        if (include?.pages) {
          const pages = store.chapterPages
            .filter((p) => p.chapterId === match.id)
            .sort((a, b) => a.pageNumber - b.pageNumber);
          return { ...match, pages };
        }
        return match;
      },
      findMany: async ({
        where,
      }: {
        where?: { storyId?: string; id?: { in: string[] } };
      }) => {
        let list = [...store.chapters];
        if (where?.storyId) list = list.filter((c) => c.storyId === where.storyId);
        if (where?.id?.in) list = list.filter((c) => where.id!.in.includes(c.id));
        return list;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { viewCount?: { increment: number } };
      }) => {
        const chapter = store.chapters.find((c) => c.id === where.id)!;
        if (data.viewCount?.increment) {
          chapter.viewCount += data.viewCount.increment;
        }
        return chapter;
      },
    },

    readingHistory: {
      findMany: async ({
        where,
        take,
        include,
      }: {
        where?: { userId?: string; storyId?: { in: string[] } };
        take?: number;
        include?: unknown;
      }) => {
        let list = [...store.readingHistories];
        if (where?.userId) list = list.filter((h) => h.userId === where.userId);
        if (where?.storyId?.in) {
          list = list.filter((h) => where.storyId!.in.includes(h.storyId));
        }
        list.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
        if (typeof take === 'number') list = list.slice(0, take);
        return include ? list.map(hydrateHistory) : list;
      },
      findUnique: async ({
        where,
      }: {
        where: { userId_storyId: { userId: string; storyId: string } };
      }) => {
        return (
          store.readingHistories.find(
            (h) =>
              h.userId === where.userId_storyId.userId &&
              h.storyId === where.userId_storyId.storyId,
          ) ?? null
        );
      },
      create: async ({
        data,
      }: {
        data: Omit<ReadingHistoryRecord, 'id'>;
      }) => {
        const record: ReadingHistoryRecord = {
          id: crypto.randomUUID(),
          ...data,
        };
        store.readingHistories.push(record);
        return record;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<ReadingHistoryRecord>;
      }) => {
        const record = store.readingHistories.find((h) => h.id === where.id)!;
        Object.assign(record, data);
        return record;
      },
      upsert: async ({
        where,
        create,
        update,
        include,
      }: {
        where: { userId_storyId: { userId: string; storyId: string } };
        create: Omit<ReadingHistoryRecord, 'id'>;
        update: Partial<ReadingHistoryRecord>;
        include?: unknown;
      }) => {
        let record = store.readingHistories.find(
          (h) =>
            h.userId === where.userId_storyId.userId &&
            h.storyId === where.userId_storyId.storyId,
        );
        if (record) {
          Object.assign(record, update);
        } else {
          record = { id: crypto.randomUUID(), ...create };
          store.readingHistories.push(record);
        }
        return include ? hydrateHistory(record) : record;
      },
    },

    comment: {
      findMany: async ({
        where,
        skip = 0,
        take = 20,
      }: {
        where?: { chapterId?: string };
        skip?: number;
        take?: number;
      }) => {
        let list = [...store.comments];
        if (where?.chapterId) list = list.filter((c) => c.chapterId === where.chapterId);
        list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return list.slice(skip, skip + take).map((c) => ({
          ...c,
          user: store.users.find((u) => u.id === c.userId)!,
        }));
      },
      count: async ({ where }: { where?: { chapterId?: string } }) => {
        return store.comments.filter((c) => !where?.chapterId || c.chapterId === where.chapterId)
          .length;
      },
      findFirst: async ({ where }: { where?: { userId?: string } }) => {
        const list = store.comments
          .filter((c) => !where?.userId || c.userId === where.userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return list[0] ?? null;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        return store.comments.find((c) => c.id === where.id) ?? null;
      },
      create: async ({
        data,
      }: {
        data: { chapterId: string; userId: string; content: string; createdAt?: Date };
      }) => {
        const record: CommentRecord = {
          id: crypto.randomUUID(),
          chapterId: data.chapterId,
          userId: data.userId,
          content: data.content,
          createdAt: data.createdAt ?? new Date(),
        };
        store.comments.push(record);
        return {
          ...record,
          user: store.users.find((u) => u.id === record.userId)!,
        };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = store.comments.findIndex((c) => c.id === where.id);
        const [removed] = store.comments.splice(idx, 1);
        return removed;
      },
    },

    storyDailyView: {
      upsert: async ({
        create,
      }: {
        where: { storyId_day: { storyId: string; day: Date } };
        create: { storyId: string; day: Date; views: number };
        update: { views: { increment: number } };
      }) => ({
        id: crypto.randomUUID(),
        storyId: create.storyId,
        day: create.day,
        views: create.views,
      }),
    },

    $transaction: async (
      arg: Array<Promise<unknown>> | ((tx: unknown) => Promise<unknown>),
    ) => {
      if (typeof arg === 'function') {
        return arg(mockClient);
      }
      return Promise.all(arg);
    },
  };

  return mockClient as unknown as PrismaClient;
}

const IDS = {
  userA: '11111111-1111-4111-8111-111111111111',
  userB: '22222222-2222-4222-8222-222222222222',
  admin: '33333333-3333-4333-8333-333333333333',
  genreAction: '44444444-4444-4444-8444-444444444441',
  genreFantasy: '44444444-4444-4444-8444-444444444442',
  storyOngoing: '55555555-5555-4555-8555-555555555551',
  storyCompleted: '55555555-5555-4555-8555-555555555552',
  storyHidden: '55555555-5555-4555-8555-555555555553',
  storyLocalOnly: '55555555-5555-4555-8555-555555555554',
  storyOrphan: '55555555-5555-4555-8555-555555555999',
  ch1: '66666666-6666-4666-8666-666666666601',
  ch2: '66666666-6666-4666-8666-666666666602',
  ch3Draft: '66666666-6666-4666-8666-666666666603',
  ch8: '66666666-6666-4666-8666-666666666608',
  ch9: '66666666-6666-4666-8666-666666666609',
  ch10: '66666666-6666-4666-8666-666666666610',
  chComp1: '66666666-6666-4666-8666-666666666621',
  chComp2: '66666666-6666-4666-8666-666666666622',
  chLocal1: '66666666-6666-4666-8666-666666666631',
  chOrphan: '66666666-6666-4666-8666-666666666999',
};

function createSeededStore(): MockStore {
  const passwordHash = bcrypt.hashSync('Password123', 4);
  const baseDate = new Date('2026-01-01T00:00:00.000Z');

  return {
    users: [
      {
        id: IDS.userA,
        email: 'usera@test.com',
        passwordHash,
        displayName: 'User A',
        role: 'USER',
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: IDS.userB,
        email: 'userb@test.com',
        passwordHash,
        displayName: 'User B',
        role: 'USER',
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: IDS.admin,
        email: 'admin@wedtruyen.local',
        passwordHash,
        displayName: 'Admin',
        role: 'ADMIN',
        createdAt: baseDate,
        updatedAt: baseDate,
      },
    ],
    genres: [
      { id: IDS.genreAction, name: 'Hành động', slug: 'hanh-dong', createdAt: baseDate },
      { id: IDS.genreFantasy, name: 'Tiên hiệp', slug: 'tien-hiep', createdAt: baseDate },
    ],
    stories: [
      {
        id: IDS.storyOngoing,
        title: 'Độc Bộ Tiêu Dao',
        slug: 'doc-bo-tieu-dao',
        altTitle: 'Du Bu Xiao Yao',
        author: 'Mặc Hương',
        description: 'Mô tả truyện Độc Bộ Tiêu Dao',
        coverUrl: '/uploads/covers/doc-bo.webp',
        searchText: buildSearchText('Độc Bộ Tiêu Dao', 'Du Bu Xiao Yao', 'Mặc Hương'),
        status: 'ONGOING',
        isFeatured: true,
        totalViews: 100,
        lastChapterAt: new Date('2026-02-10T10:00:00.000Z'),
        createdAt: new Date('2026-01-10T00:00:00.000Z'),
        updatedAt: new Date('2026-02-10T10:00:00.000Z'),
      },
      {
        id: IDS.storyCompleted,
        title: 'Đấu Phá Thương Khung',
        slug: 'dau-pha-thuong-khung',
        altTitle: null,
        author: 'Thiên Tằm Thổ Đậu',
        description: 'Truyện đã hoàn thành',
        coverUrl: '/uploads/covers/dau-pha.webp',
        searchText: buildSearchText('Đấu Phá Thương Khung', null, 'Thiên Tằm Thổ Đậu'),
        status: 'COMPLETED',
        isFeatured: false,
        totalViews: 500,
        lastChapterAt: new Date('2026-02-05T10:00:00.000Z'),
        createdAt: new Date('2026-01-05T00:00:00.000Z'),
        updatedAt: new Date('2026-02-05T10:00:00.000Z'),
      },
      {
        id: IDS.storyHidden,
        title: 'Truyện Ẩn Nội Bộ',
        slug: 'truyen-an-noi-bo',
        altTitle: null,
        author: 'Ẩn Danh',
        description: 'Không hiển thị công khai',
        coverUrl: null,
        searchText: buildSearchText('Truyện Ẩn Nội Bộ', null, 'Ẩn Danh'),
        status: 'HIDDEN',
        isFeatured: true,
        totalViews: 9999,
        lastChapterAt: new Date('2026-02-20T10:00:00.000Z'),
        createdAt: new Date('2026-01-20T00:00:00.000Z'),
        updatedAt: new Date('2026-02-20T10:00:00.000Z'),
      },
    ],
    storyGenres: [
      { storyId: IDS.storyOngoing, genreId: IDS.genreFantasy },
      { storyId: IDS.storyCompleted, genreId: IDS.genreAction },
      { storyId: IDS.storyCompleted, genreId: IDS.genreFantasy },
    ],
    chapters: [
      {
        id: IDS.ch1,
        storyId: IDS.storyOngoing,
        chapterNumber: 1,
        title: 'Khởi đầu',
        isPublished: true,
        viewCount: 10,
        publishedAt: new Date('2026-02-01T00:00:00.000Z'),
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: IDS.ch2,
        storyId: IDS.storyOngoing,
        chapterNumber: 2,
        title: 'Thử thách',
        isPublished: true,
        viewCount: 20,
        publishedAt: new Date('2026-02-02T00:00:00.000Z'),
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: IDS.ch3Draft,
        storyId: IDS.storyOngoing,
        chapterNumber: 3,
        title: 'Bản nháp chưa xuất bản',
        isPublished: false,
        viewCount: 0,
        publishedAt: null,
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: IDS.ch8,
        storyId: IDS.storyOngoing,
        chapterNumber: 8,
        title: 'Chương 8',
        isPublished: true,
        viewCount: 5,
        publishedAt: new Date('2026-02-08T00:00:00.000Z'),
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: IDS.ch9,
        storyId: IDS.storyOngoing,
        chapterNumber: 9,
        title: 'Chương 9',
        isPublished: true,
        viewCount: 5,
        publishedAt: new Date('2026-02-09T00:00:00.000Z'),
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: IDS.ch10,
        storyId: IDS.storyOngoing,
        chapterNumber: 10,
        title: 'Chương 10',
        isPublished: true,
        viewCount: 5,
        publishedAt: new Date('2026-02-10T00:00:00.000Z'),
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: IDS.chComp1,
        storyId: IDS.storyCompleted,
        chapterNumber: 1,
        title: 'Mở màn',
        isPublished: true,
        viewCount: 50,
        publishedAt: new Date('2026-02-01T00:00:00.000Z'),
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: IDS.chComp2,
        storyId: IDS.storyCompleted,
        chapterNumber: 2,
        title: 'Kết thúc',
        isPublished: true,
        viewCount: 60,
        publishedAt: new Date('2026-02-05T00:00:00.000Z'),
        createdAt: baseDate,
        updatedAt: baseDate,
      },
    ],
    chapterPages: [
      {
        id: '77777777-7777-4777-8777-777777777702',
        chapterId: IDS.ch1,
        pageNumber: 2,
        imageUrl: '/uploads/chapters/ch1-p2.webp',
        width: 1000,
        height: 3500,
        isLocalUpload: true,
        createdAt: baseDate,
      },
      {
        id: '77777777-7777-4777-8777-777777777701',
        chapterId: IDS.ch1,
        pageNumber: 1,
        imageUrl: '/uploads/chapters/ch1-p1.webp',
        width: 1000,
        height: 4000,
        isLocalUpload: true,
        createdAt: baseDate,
      },
    ],
    readingHistories: [],
    comments: [],
    siteConfig: {
      id: 1,
      vietqrEnabled: true,
      vietqrBankId: 'MB',
      vietqrAccountNo: '0123456789',
      vietqrAccountName: 'NGUYEN VAN A',
      vietqrDefaultMessage: 'Ung ho WedTruyen',
      vietqrThankYouText: 'Cảm ơn bạn đã ủng hộ!',
      sponsorEnabled: true,
      sponsorUrls: ['https://a.example', 'https://b.example'],
      cooldownMinutes: 30,
      updatedAt: baseDate,
    },
    banners: [
      {
        id: '88888888-8888-4888-8888-888888888801',
        title: 'Banner Home 2',
        position: 'HOME_TOP',
        imageUrl: '/uploads/banners/home-2.webp',
        targetUrl: 'https://sponsor2.example',
        width: 1200,
        height: 200,
        sortOrder: 2,
        isActive: true,
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: '88888888-8888-4888-8888-888888888802',
        title: 'Banner Home 1',
        position: 'HOME_TOP',
        imageUrl: '/uploads/banners/home-1.webp',
        targetUrl: 'https://sponsor1.example',
        width: 1200,
        height: 200,
        sortOrder: 1,
        isActive: true,
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: '88888888-8888-4888-8888-888888888803',
        title: 'Banner End Active',
        position: 'CHAPTER_END',
        imageUrl: '/uploads/banners/end-1.webp',
        targetUrl: 'https://sponsor-end.example',
        width: 800,
        height: 250,
        sortOrder: 1,
        isActive: true,
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: '88888888-8888-4888-8888-888888888804',
        title: 'Banner Inactive',
        position: 'CHAPTER_END',
        imageUrl: '/uploads/banners/inactive.webp',
        targetUrl: 'https://hidden.example',
        width: 800,
        height: 250,
        sortOrder: 0,
        isActive: false,
        createdAt: baseDate,
        updatedAt: baseDate,
      },
    ],
  };
}

describe('Reader & Engagement APIs (T03)', () => {
  let store: MockStore;
  let prismaMock: PrismaClient;
  let currentTimeMs: number;
  let app: ReturnType<typeof createApp>;

  const userAToken = signToken({ sub: IDS.userA, role: 'USER', email: 'usera@test.com' });
  const userBToken = signToken({ sub: IDS.userB, role: 'USER', email: 'userb@test.com' });
  const adminToken = signToken({
    sub: IDS.admin,
    role: 'ADMIN',
    email: 'admin@wedtruyen.local',
  });

  beforeEach(() => {
    store = createSeededStore();
    prismaMock = createInMemoryPrisma(store);
    currentTimeMs = new Date('2026-03-01T12:00:00.000Z').getTime();
    app = createApp({
      prismaClient: prismaMock,
      authRateLimiter: createAuthRateLimiter({ windowMs: 15 * 60 * 1000, limit: 10 }),
      now: () => currentTimeMs,
    });
  });

  describe('Public Discovery & Reader (TC-001..TC-005, TC-009, TC-027)', () => {
    it('TC-001 & TC-027: allows guest to fetch /api/config/public, /api/genres, and /api/stories with active sorted banners only', async () => {
      const configRes = await request(app).get('/api/config/public');
      expect(configRes.status).toBe(200);
      expect(configRes.body.data.vietqr).toMatchObject({
        enabled: true,
        bankId: 'MB',
        accountNo: '0123456789',
        accountName: 'NGUYEN VAN A',
      });
      expect(configRes.body.data.sponsor).toEqual({
        enabled: true,
        urls: ['https://a.example', 'https://b.example'],
        cooldownMinutes: 30,
      });
      expect(configRes.body.data.banners.homeTop.map((b: { title: string }) => b.title)).toEqual([
        'Banner Home 1',
        'Banner Home 2',
      ]);
      expect(configRes.body.data.banners.chapterEnd).toHaveLength(1);
      expect(configRes.body.data.banners.chapterEnd[0].title).toBe('Banner End Active');

      const genresRes = await request(app).get('/api/genres');
      expect(genresRes.status).toBe(200);
      expect(genresRes.body.data).toHaveLength(2);

      const storiesRes = await request(app).get('/api/stories');
      expect(storiesRes.status).toBe(200);
      expect(storiesRes.body.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
    });

    it('TC-002: hides HIDDEN stories and unpublished chapters from public APIs and returns 404', async () => {
      const listRes = await request(app).get('/api/stories');
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.map((s: { slug: string }) => s.slug)).not.toContain(
        'truyen-an-noi-bo',
      );
      expect(listRes.body.data).toHaveLength(2);

      const hiddenRes = await request(app).get('/api/stories/truyen-an-noi-bo');
      expect(hiddenRes.status).toBe(404);
      expect(hiddenRes.body.error.code).toBe('STORY_NOT_FOUND');

      const detailRes = await request(app).get('/api/stories/doc-bo-tieu-dao');
      expect(detailRes.status).toBe(200);
      const chapterNumbers = detailRes.body.data.chapters.map(
        (c: { chapterNumber: number }) => c.chapterNumber,
      );
      expect(chapterNumbers).not.toContain(3);
      expect(chapterNumbers).toEqual([10, 9, 8, 2, 1]);

      const draftChapterRes = await request(app).get('/api/stories/doc-bo-tieu-dao/chapters/3');
      expect(draftChapterRes.status).toBe(404);
      expect(draftChapterRes.body.error.code).toBe('CHAPTER_NOT_FOUND');
    });

    it('TC-003: searches stories by unaccented Vietnamese title or author (BR-005)', async () => {
      const byTitle = await request(app).get('/api/stories').query({ q: 'doc bo' });
      expect(byTitle.status).toBe(200);
      expect(byTitle.body.data).toHaveLength(1);
      expect(byTitle.body.data[0].slug).toBe('doc-bo-tieu-dao');

      const byAuthor = await request(app).get('/api/stories').query({ q: 'mac huong' });
      expect(byAuthor.status).toBe(200);
      expect(byAuthor.body.data).toHaveLength(1);
      expect(byAuthor.body.data[0].slug).toBe('doc-bo-tieu-dao');
    });

    it('TC-004: filters by genre/status and sorts by latest vs views correctly', async () => {
      const filtered = await request(app)
        .get('/api/stories')
        .query({ genre: 'hanh-dong', status: 'COMPLETED' });
      expect(filtered.status).toBe(200);
      expect(filtered.body.data.map((s: { slug: string }) => s.slug)).toEqual([
        'dau-pha-thuong-khung',
      ]);

      const byLatest = await request(app).get('/api/stories').query({ sort: 'latest' });
      expect(byLatest.status).toBe(200);
      expect(byLatest.body.data.map((s: { slug: string }) => s.slug)).toEqual([
        'doc-bo-tieu-dao',
        'dau-pha-thuong-khung',
      ]);

      const byViews = await request(app).get('/api/stories').query({ sort: 'views' });
      expect(byViews.status).toBe(200);
      expect(byViews.body.data.map((s: { slug: string }) => s.slug)).toEqual([
        'dau-pha-thuong-khung',
        'doc-bo-tieu-dao',
      ]);
    });

    it('T38: filters by multiple genres using AND logic (genre=action,romance)', async () => {
      const nowDate = new Date('2026-02-15T00:00:00.000Z');
      const genreActionId = '44444444-4444-4444-8444-444444444451';
      const genreRomanceId = '44444444-4444-4444-8444-444444444452';
      const storyActionOnlyId = '55555555-5555-4555-8555-555555555561';
      const storyRomanceOnlyId = '55555555-5555-4555-8555-555555555562';
      const storyBothId = '55555555-5555-4555-8555-555555555563';

      store.genres.push(
        { id: genreActionId, name: 'Action', slug: 'action', createdAt: nowDate },
        { id: genreRomanceId, name: 'Romance', slug: 'romance', createdAt: nowDate },
      );
      store.stories.push(
        {
          id: storyActionOnlyId,
          title: 'Action Only',
          slug: 'action-only',
          altTitle: null,
          author: 'Author A',
          description: null,
          coverUrl: null,
          searchText: buildSearchText('Action Only', null, 'Author A'),
          status: 'ONGOING',
          isFeatured: false,
          totalViews: 10,
          lastChapterAt: nowDate,
          createdAt: nowDate,
          updatedAt: nowDate,
        },
        {
          id: storyRomanceOnlyId,
          title: 'Romance Only',
          slug: 'romance-only',
          altTitle: null,
          author: 'Author B',
          description: null,
          coverUrl: null,
          searchText: buildSearchText('Romance Only', null, 'Author B'),
          status: 'ONGOING',
          isFeatured: false,
          totalViews: 20,
          lastChapterAt: nowDate,
          createdAt: nowDate,
          updatedAt: nowDate,
        },
        {
          id: storyBothId,
          title: 'Action Romance Both',
          slug: 'action-romance-both',
          altTitle: null,
          author: 'Author C',
          description: null,
          coverUrl: null,
          searchText: buildSearchText('Action Romance Both', null, 'Author C'),
          status: 'ONGOING',
          isFeatured: false,
          totalViews: 30,
          lastChapterAt: nowDate,
          createdAt: nowDate,
          updatedAt: nowDate,
        },
      );
      store.storyGenres.push(
        { storyId: storyActionOnlyId, genreId: genreActionId },
        { storyId: storyRomanceOnlyId, genreId: genreRomanceId },
        { storyId: storyBothId, genreId: genreActionId },
        { storyId: storyBothId, genreId: genreRomanceId },
      );

      const andRes = await request(app).get('/api/stories').query({ genre: 'action,romance' });
      expect(andRes.status).toBe(200);
      expect(andRes.body.data.map((s: { slug: string }) => s.slug)).toEqual([
        'action-romance-both',
      ]);
      expect(andRes.body.meta.total).toBe(1);

      // Handles whitespace, case normalization, empty items, duplicates, and `genres` alias
      const normalizedRes = await request(app)
        .get('/api/stories')
        .query({ genres: ' Action , , ROMANCE , action ' });
      expect(normalizedRes.status).toBe(200);
      expect(normalizedRes.body.data.map((s: { slug: string }) => s.slug)).toEqual([
        'action-romance-both',
      ]);

      // Single genre remains backward compatible
      const singleRes = await request(app).get('/api/stories').query({ genre: 'action' });
      expect(singleRes.status).toBe(200);
      expect(singleRes.body.data.map((s: { slug: string }) => s.slug).sort()).toEqual([
        'action-only',
        'action-romance-both',
      ]);
    });

    it('TC-005: rejects invalid pagination/filter query params with 400 VALIDATION_ERROR', async () => {
      const badLimit = await request(app).get('/api/stories').query({ limit: '999' });
      expect(badLimit.status).toBe(400);
      expect(badLimit.body.error.code).toBe('VALIDATION_ERROR');

      const badPage = await request(app).get('/api/stories').query({ page: '-1' });
      expect(badPage.status).toBe(400);
      expect(badPage.body.error.code).toBe('VALIDATION_ERROR');

      const hiddenStatus = await request(app).get('/api/stories').query({ status: 'HIDDEN' });
      expect(hiddenStatus.status).toBe(400);
      expect(hiddenStatus.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('TC-009: deduplicates views within 10 minutes (BR-008) and skips counting when ?preload=1 (BR-014)', async () => {
      const initialStoryViews = store.stories.find((s) => s.id === IDS.storyOngoing)!.totalViews;
      const initialCh1Views = store.chapters.find((c) => c.id === IDS.ch1)!.viewCount;

      // Call 5 times in a row within 1 minute
      for (let i = 0; i < 5; i++) {
        currentTimeMs += 10_000;
        const res = await request(app)
          .get('/api/stories/doc-bo-tieu-dao/chapters/1')
          .set('X-Forwarded-For', '203.0.113.10');
        expect(res.status).toBe(200);
        expect(res.body.data.viewCount).toBe(initialCh1Views + 1);
        expect(res.body.data.prevChapterNumber).toBeNull();
        expect(res.body.data.nextChapterNumber).toBe(2);
        expect(res.body.data.pages.map((p: { pageNumber: number }) => p.pageNumber)).toEqual([
          1, 2,
        ]);
      }

      expect(store.chapters.find((c) => c.id === IDS.ch1)!.viewCount).toBe(initialCh1Views + 1);
      expect(store.stories.find((s) => s.id === IDS.storyOngoing)!.totalViews).toBe(
        initialStoryViews + 1,
      );

      // ?preload=1 on chapter 2 must NOT increment views
      const initialCh2Views = store.chapters.find((c) => c.id === IDS.ch2)!.viewCount;
      const preloadRes = await request(app)
        .get('/api/stories/doc-bo-tieu-dao/chapters/2?preload=1')
        .set('X-Forwarded-For', '203.0.113.10');
      expect(preloadRes.status).toBe(200);
      expect(preloadRes.body.data.viewCount).toBe(initialCh2Views);
      expect(store.chapters.find((c) => c.id === IDS.ch2)!.viewCount).toBe(initialCh2Views);

      // Actual navigation to chapter 2 after preload DOES count +1
      const realCh2Res = await request(app)
        .get('/api/stories/doc-bo-tieu-dao/chapters/2')
        .set('X-Forwarded-For', '203.0.113.10');
      expect(realCh2Res.status).toBe(200);
      expect(realCh2Res.body.data.viewCount).toBe(initialCh2Views + 1);

      // After 10 minutes pass, chapter 1 can be counted again
      currentTimeMs += 10 * 60 * 1000 + 1;
      const afterWindowRes = await request(app)
        .get('/api/stories/doc-bo-tieu-dao/chapters/1')
        .set('X-Forwarded-For', '203.0.113.10');
      expect(afterWindowRes.status).toBe(200);
      expect(afterWindowRes.body.data.viewCount).toBe(initialCh1Views + 2);
    });

    it('M-03: ignores spoofed X-Forwarded-For when trustProxy is disabled (default false)', async () => {
      const cache = new Map<string, number>();
      const directApp = createApp({
        prismaClient: prismaMock,
        viewDedupCache: cache,
        now: () => currentTimeMs,
      });

      const initialStoryViews = store.stories.find((s) => s.id === IDS.storyOngoing)!.totalViews;
      const initialCh1Views = store.chapters.find((c) => c.id === IDS.ch1)!.viewCount;

      const spoofedIps = ['198.51.100.1', '198.51.100.2', '198.51.100.3', '198.51.100.4'];
      for (const fakeIp of spoofedIps) {
        currentTimeMs += 5_000;
        const res = await request(directApp)
          .get('/api/stories/doc-bo-tieu-dao/chapters/1')
          .set('X-Forwarded-For', fakeIp);
        expect(res.status).toBe(200);
        expect(res.body.data.viewCount).toBe(initialCh1Views + 1);
      }

      expect(store.chapters.find((c) => c.id === IDS.ch1)!.viewCount).toBe(initialCh1Views + 1);
      expect(store.stories.find((s) => s.id === IDS.storyOngoing)!.totalViews).toBe(
        initialStoryViews + 1,
      );
      expect(cache.size).toBe(1);
    });

    it('M-03: resolves client IP from X-Forwarded-For when trustProxy is 1 and parses TRUST_PROXY env', async () => {
      expect(resolveTrustProxy(undefined, undefined)).toBe(false);
      expect(resolveTrustProxy(undefined, 'false')).toBe(false);
      expect(resolveTrustProxy(undefined, '0')).toBe(false);
      expect(resolveTrustProxy(undefined, 'true')).toBe(true);
      expect(resolveTrustProxy(undefined, '1')).toBe(1);
      expect(resolveTrustProxy(undefined, '2')).toBe(2);
      expect(resolveTrustProxy(undefined, 'loopback')).toBe('loopback');
      expect(resolveTrustProxy(1, 'false')).toBe(1);

      const cache = new Map<string, number>();
      const proxiedApp = createApp({
        prismaClient: prismaMock,
        trustProxy: 1,
        viewDedupCache: cache,
        now: () => currentTimeMs,
      });

      const initialCh1Views = store.chapters.find((c) => c.id === IDS.ch1)!.viewCount;

      // Client 1 first view -> +1
      const res1 = await request(proxiedApp)
        .get('/api/stories/doc-bo-tieu-dao/chapters/1')
        .set('X-Forwarded-For', '203.0.113.10');
      expect(res1.status).toBe(200);
      expect(res1.body.data.viewCount).toBe(initialCh1Views + 1);

      // Client 1 repeat within 10m -> deduped
      currentTimeMs += 10_000;
      const res1Repeat = await request(proxiedApp)
        .get('/api/stories/doc-bo-tieu-dao/chapters/1')
        .set('X-Forwarded-For', '203.0.113.10');
      expect(res1Repeat.status).toBe(200);
      expect(res1Repeat.body.data.viewCount).toBe(initialCh1Views + 1);

      // Client 2 behind proxy -> +1 (total +2)
      const res2 = await request(proxiedApp)
        .get('/api/stories/doc-bo-tieu-dao/chapters/1')
        .set('X-Forwarded-For', '203.0.113.11');
      expect(res2.status).toBe(200);
      expect(res2.body.data.viewCount).toBe(initialCh1Views + 2);

      expect(Array.from(cache.keys())).toEqual([
        `${IDS.ch1}:203.0.113.10`,
        `${IDS.ch1}:203.0.113.11`,
      ]);
    });

    it('M-03: bounds viewDedupCache to maxViewCacheSize using expired pruning and FIFO eviction', async () => {
      const cache = new Map<string, number>();
      const cappedApp = createApp({
        prismaClient: prismaMock,
        trustProxy: 1,
        viewDedupCache: cache,
        maxViewCacheSize: 3,
        now: () => currentTimeMs,
      });

      const ips = ['198.51.100.1', '198.51.100.2', '198.51.100.3', '198.51.100.4', '198.51.100.5'];
      for (const ip of ips) {
        currentTimeMs += 1_000;
        const res = await request(cappedApp)
          .get('/api/stories/doc-bo-tieu-dao/chapters/1')
          .set('X-Forwarded-For', ip);
        expect(res.status).toBe(200);
        expect(cache.size).toBeLessThanOrEqual(3);
      }

      expect(cache.size).toBe(3);
      expect(Array.from(cache.keys())).toEqual([
        `${IDS.ch1}:198.51.100.3`,
        `${IDS.ch1}:198.51.100.4`,
        `${IDS.ch1}:198.51.100.5`,
      ]);

      // Advance time so the oldest active entry expires while a newer one is still valid
      currentTimeMs += 10 * 60 * 1000 - 1_500;
      const pruneRes = await request(cappedApp)
        .get('/api/stories/doc-bo-tieu-dao/chapters/1')
        .set('X-Forwarded-For', '198.51.100.6');
      expect(pruneRes.status).toBe(200);
      expect(cache.size).toBeLessThanOrEqual(3);
      expect(cache.has(`${IDS.ch1}:198.51.100.3`)).toBe(false);
      expect(cache.has(`${IDS.ch1}:198.51.100.6`)).toBe(true);
    });
  });

  describe('Auth APIs (TC-015, TC-016)', () => {
    it('TC-015: registers with normalized email, default displayName, bcrypt hash, and 7d JWT; /me returns profile', async () => {
      const regRes = await request(app).post('/api/auth/register').send({
        email: '  Reader@Test.COM ',
        password: '123456',
      });
      expect(regRes.status).toBe(201);
      expect(regRes.body.data.user).toMatchObject({
        email: 'reader@test.com',
        displayName: 'reader',
        role: 'USER',
      });

      const savedUser = store.users.find((u) => u.email === 'reader@test.com')!;
      expect(savedUser).toBeDefined();
      expect(savedUser.passwordHash).not.toBe('123456');
      expect(await bcrypt.compare('123456', savedUser.passwordHash)).toBe(true);

      const decoded = verifyToken(regRes.body.data.token);
      expect(decoded).toEqual({
        sub: savedUser.id,
        role: 'USER',
        email: 'reader@test.com',
      });

      // Short email prefix falls back to "DocGia" (BR-001)
      const shortPrefixRes = await request(app).post('/api/auth/register').send({
        email: 'a@test.com',
        password: 'password123',
      });
      expect(shortPrefixRes.status).toBe(201);
      expect(shortPrefixRes.body.data.user.displayName).toBe('DocGia');

      // GET /api/auth/me works with valid token and blocks guest with 401
      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${regRes.body.data.token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data).toEqual(regRes.body.data.user);

      const unauthMeRes = await request(app).get('/api/auth/me');
      expect(unauthMeRes.status).toBe(401);
      expect(unauthMeRes.body.error.code).toBe('UNAUTHORIZED');
    });

    it('TC-016: rejects duplicate email (409), wrong credentials (401), short password (400), and rate-limit spam (429)', async () => {
      const dupRes = await request(app).post('/api/auth/register').send({
        email: 'USERA@TEST.COM',
        password: 'Password123',
      });
      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('EMAIL_ALREADY_EXISTS');

      const shortPassRes = await request(app).post('/api/auth/register').send({
        email: 'new@test.com',
        password: '12345',
      });
      expect(shortPassRes.status).toBe(400);
      expect(shortPassRes.body.error.code).toBe('VALIDATION_ERROR');

      const wrongPassRes = await request(app).post('/api/auth/login').send({
        email: 'usera@test.com',
        password: 'WrongPassword',
      });
      expect(wrongPassRes.status).toBe(401);
      expect(wrongPassRes.body.error.code).toBe('INVALID_CREDENTIALS');

      const okLoginRes = await request(app).post('/api/auth/login').send({
        email: '  UserA@test.com ',
        password: 'Password123',
      });
      expect(okLoginRes.status).toBe(200);
      expect(okLoginRes.body.data.user.id).toBe(IDS.userA);

      // Exceed rate limit (> 10 requests in window) -> 429 TOO_MANY_REQUESTS
      const strictApp = createApp({
        prismaClient: prismaMock,
        authRateLimiter: createAuthRateLimiter({ windowMs: 60_000, limit: 2 }),
      });
      await request(strictApp)
        .post('/api/auth/login')
        .send({ email: 'usera@test.com', password: 'wrong' });
      await request(strictApp)
        .post('/api/auth/login')
        .send({ email: 'usera@test.com', password: 'wrong' });
      const rateLimitedRes = await request(strictApp)
        .post('/api/auth/login')
        .send({ email: 'usera@test.com', password: 'wrong' });
      expect(rateLimitedRes.status).toBe(429);
      expect(rateLimitedRes.body.error.code).toBe('TOO_MANY_REQUESTS');
    });
  });

  describe('Reading History & Sync APIs (TC-017, TC-018)', () => {
    it('TC-017: merges local & DB history by newer updatedAt and unions readChapterIds (BR-018)', async () => {
      // Guest is blocked with 401
      const guestRes = await request(app).get('/api/history');
      expect(guestRes.status).toBe(401);

      // Seed existing DB history for userA:
      // Story Ongoing: DB at Ch.8 (older than local Ch.10)
      // Story Completed: DB at Ch.2 (newer than local Ch.1)
      store.readingHistories.push(
        {
          id: crypto.randomUUID(),
          userId: IDS.userA,
          storyId: IDS.storyOngoing,
          lastChapterId: IDS.ch8,
          pageIndex: 4,
          scrollPercent: 40,
          readChapterIds: [IDS.ch1, IDS.ch2, IDS.ch8],
          updatedAt: new Date('2026-03-01T10:00:00.000Z'),
        },
        {
          id: crypto.randomUUID(),
          userId: IDS.userA,
          storyId: IDS.storyCompleted,
          lastChapterId: IDS.chComp2,
          pageIndex: 12,
          scrollPercent: 90,
          readChapterIds: [IDS.chComp2],
          updatedAt: new Date('2026-03-01T11:30:00.000Z'),
        },
      );

      const syncRes = await request(app)
        .post('/api/history/sync')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          items: [
            {
              storyId: IDS.storyOngoing,
              lastChapterId: IDS.ch10,
              pageIndex: 7,
              scrollPercent: 75,
              readChapterIds: [IDS.ch9, IDS.ch10],
              updatedAt: '2026-03-01T11:00:00.000Z', // newer than DB (10:00)
            },
            {
              storyId: IDS.storyCompleted,
              lastChapterId: IDS.chComp1,
              pageIndex: 2,
              scrollPercent: 15,
              readChapterIds: [IDS.chComp1],
              updatedAt: '2026-03-01T09:00:00.000Z', // older than DB (11:30)
            },
          ],
        });

      expect(syncRes.status).toBe(200);
      const byStory = new Map<
        string,
        {
          lastChapterId: string;
          lastChapterNumber: number;
          pageIndex: number;
          scrollPercent: number;
          readChapterIds: string[];
        }
      >(syncRes.body.data.map((item: { storyId: string }) => [item.storyId, item]));

      const mergedOngoing = byStory.get(IDS.storyOngoing)!;
      expect(mergedOngoing.lastChapterId).toBe(IDS.ch10);
      expect(mergedOngoing.lastChapterNumber).toBe(10);
      expect(mergedOngoing.pageIndex).toBe(7);
      expect(mergedOngoing.scrollPercent).toBe(75);
      expect(new Set(mergedOngoing.readChapterIds)).toEqual(
        new Set([IDS.ch1, IDS.ch2, IDS.ch8, IDS.ch9, IDS.ch10]),
      );

      const mergedCompleted = byStory.get(IDS.storyCompleted)!;
      expect(mergedCompleted.lastChapterId).toBe(IDS.chComp2);
      expect(mergedCompleted.lastChapterNumber).toBe(2);
      expect(mergedCompleted.pageIndex).toBe(12);
      expect(new Set(mergedCompleted.readChapterIds)).toEqual(
        new Set([IDS.chComp1, IDS.chComp2]),
      );

      // PUT /api/history/:storyId unions readChapterIds
      const putRes = await request(app)
        .put(`/api/history/${IDS.storyOngoing}`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          lastChapterId: IDS.ch2,
          pageIndex: 3,
          scrollPercent: 55,
          readChapterIds: [IDS.ch2],
        });
      expect(putRes.status).toBe(200);
      expect(putRes.body.data.lastChapterId).toBe(IDS.ch2);
      expect(putRes.body.data.readChapterIds).toContain(IDS.ch10);
    });

    it('TC-018: ignores orphan storyId / chapterId during /api/history/sync without failing (EX-020)', async () => {
      const syncRes = await request(app)
        .post('/api/history/sync')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({
          items: [
            {
              storyId: IDS.storyOrphan,
              lastChapterId: IDS.chOrphan,
              pageIndex: 1,
              scrollPercent: 20,
              readChapterIds: [IDS.chOrphan],
              updatedAt: '2026-03-01T11:00:00.000Z',
            },
            {
              storyId: IDS.storyOngoing,
              lastChapterId: IDS.ch1,
              pageIndex: 5,
              scrollPercent: 50,
              readChapterIds: [IDS.ch1, IDS.chOrphan],
              updatedAt: '2026-03-01T11:05:00.000Z',
            },
          ],
        });

      expect(syncRes.status).toBe(200);
      expect(syncRes.body.data).toHaveLength(1);
      expect(syncRes.body.data[0].storyId).toBe(IDS.storyOngoing);
      expect(syncRes.body.data[0].readChapterIds).toEqual([IDS.ch1]);
    });
  });

  describe('Comments APIs (TC-019..TC-022)', () => {
    it('TC-019: lets logged-in user post plain-text comment (preserving script tags safely), allows guest GET, blocks guest POST with 401', async () => {
      const guestPost = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .send({ content: 'Hello' });
      expect(guestPost.status).toBe(401);
      expect(guestPost.body.error.code).toBe('UNAUTHORIZED');

      const rawContent = 'Hay quá <script>alert(1)</script>';
      const createRes = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ content: rawContent });
      expect(createRes.status).toBe(201);
      expect(createRes.body.data.content).toBe(rawContent);
      expect(createRes.body.data.user).toEqual({
        id: IDS.userA,
        displayName: 'User A',
        role: 'USER',
      });

      const guestGet = await request(app).get(`/api/chapters/${IDS.ch1}/comments`);
      expect(guestGet.status).toBe(200);
      expect(guestGet.body.data).toHaveLength(1);
      expect(guestGet.body.data[0].content).toBe(rawContent);
      expect(guestGet.body.meta).toEqual({ page: 1, limit: 20, total: 1, hasMore: false });
    });

    it('TC-020: enforces 1..500 trimmed length boundary on comment content (BR-019, EX-012)', async () => {
      const emptyRes = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ content: '     ' });
      expect(emptyRes.status).toBe(400);
      expect(emptyRes.body.error.code).toBe('VALIDATION_ERROR');

      const tooLongRes = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ content: 'a'.repeat(501) });
      expect(tooLongRes.status).toBe(400);
      expect(tooLongRes.body.error.code).toBe('VALIDATION_ERROR');

      const exact500Res = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ content: 'a'.repeat(500) });
      expect(exact500Res.status).toBe(201);
      expect(exact500Res.body.data.content).toHaveLength(500);
    });

    it('TC-021: enforces 15-second rate limit per user on comments (BR-020, EX-010)', async () => {
      const first = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ content: 'Bình luận đầu tiên' });
      expect(first.status).toBe(201);

      // 3 seconds later -> blocked with 429 COMMENT_RATE_LIMITED
      currentTimeMs += 3_000;
      const second = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ content: 'Bình luận spam' });
      expect(second.status).toBe(429);
      expect(second.body.error.code).toBe('COMMENT_RATE_LIMITED');
      expect(second.body.error.details).toEqual({ retryAfterSeconds: 12 });

      // After 15 seconds total -> allowed
      currentTimeMs += 12_000;
      const third = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ content: 'Bình luận hợp lệ sau 15s' });
      expect(third.status).toBe(201);
    });

    it('TC-022: enforces RBAC on comment deletion (owner or ADMIN only, 403 for others) (BR-021, EX-011)', async () => {
      const created1 = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ content: 'Bình luận của User A' });
      const commentId1 = created1.body.data.id as string;

      // User B cannot delete User A's comment
      const forbiddenRes = await request(app)
        .delete(`/api/comments/${commentId1}`)
        .set('Authorization', `Bearer ${userBToken}`);
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

      // User A can delete own comment
      const ownerDeleteRes = await request(app)
        .delete(`/api/comments/${commentId1}`)
        .set('Authorization', `Bearer ${userAToken}`);
      expect(ownerDeleteRes.status).toBe(200);
      expect(ownerDeleteRes.body).toEqual({ data: { deleted: true } });

      // Advance clock past 15s, User A creates another comment, ADMIN deletes it
      currentTimeMs += 16_000;
      const created2 = await request(app)
        .post(`/api/chapters/${IDS.ch1}/comments`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ content: 'Bình luận bị kiểm duyệt' });
      const commentId2 = created2.body.data.id as string;

      const adminDeleteRes = await request(app)
        .delete(`/api/comments/${commentId2}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminDeleteRes.status).toBe(200);
      expect(adminDeleteRes.body).toEqual({ data: { deleted: true } });

      // Comment list is now empty
      const listAfter = await request(app).get(`/api/chapters/${IDS.ch1}/comments`);
      expect(listAfter.status).toBe(200);
      expect(listAfter.body.data).toHaveLength(0);
    });
  });
});
