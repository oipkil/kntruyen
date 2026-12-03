import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { signToken } from '../src/lib/jwt.js';
import { injectStoryOgTags } from '../src/middlewares/seoMiddleware.js';
import type { StoryStatus, UserRole } from '../src/types/api.js';

interface MockUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  notificationsSeenAt: Date | null;
  createdAt: Date;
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
  searchText: string;
  status: StoryStatus;
  isFeatured: boolean;
  totalViews: number;
  ratingAvg: number;
  ratingCount: number;
  ownerId: string | null;
  lastChapterAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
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
  parentId: string | null;
  content: string;
  likeCount: number;
  createdAt: Date;
}

interface MockCommentLike {
  id: string;
  userId: string;
  commentId: string;
  createdAt: Date;
}

interface MockStore {
  users: MockUser[];
  genres: MockGenre[];
  stories: MockStory[];
  storyGenres: Array<{ storyId: string; genreId: string }>;
  chapters: MockChapter[];
  comments: MockComment[];
  commentLikes: MockCommentLike[];
}

const IDS = {
  userA: '11111111-1111-4111-8111-111111111101',
  userB: '11111111-1111-4111-8111-111111111102',
  translator: '11111111-1111-4111-8111-111111111103',
  admin1: '11111111-1111-4111-8111-111111111198',
  admin2: '11111111-1111-4111-8111-111111111199',
  genreAction: '22222222-2222-4222-8222-222222222201',
  genreFantasy: '22222222-2222-4222-8222-222222222202',
  genreRomance: '22222222-2222-4222-8222-222222222203',
  storyMain: '33333333-3333-4333-8333-333333333301',
  storyRel1: '33333333-3333-4333-8333-333333333302',
  storyRel2: '33333333-3333-4333-8333-333333333303',
  storyRel3: '33333333-3333-4333-8333-333333333304',
  storyRel4: '33333333-3333-4333-8333-333333333305',
  storyRel5: '33333333-3333-4333-8333-333333333306',
  storyRel6: '33333333-3333-4333-8333-333333333307',
  storyHidden: '33333333-3333-4333-8333-333333333308',
  storyNoGenre: '33333333-3333-4333-8333-333333333309',
  chPub: '44444444-4444-4444-8444-444444444401',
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
      .filter((c) => c.storyId === story.id)
      .sort((a, b) => b.chapterNumber - a.chapterNumber);
    const storyGenres = store.storyGenres
      .filter((sg) => sg.storyId === story.id)
      .map((sg) => ({
        genreId: sg.genreId,
        genre: store.genres.find((g) => g.id === sg.genreId)!,
      }));
    return { ...story, chapters, storyGenres };
  }

  function filterStories(where?: Record<string, unknown>): MockStory[] {
    let list = [...store.stories];
    if (!where) return list;

    if (typeof where.id === 'string') {
      list = list.filter((s) => s.id === where.id);
    } else if (where.id && typeof where.id === 'object' && 'not' in where.id) {
      const excludedId = (where.id as { not: string }).not;
      list = list.filter((s) => s.id !== excludedId);
    }

    if (typeof where.slug === 'string') {
      list = list.filter((s) => s.slug === where.slug);
    }

    if (where.status) {
      list = list.filter((s) => matchesStatus(s, where.status));
    }

    if (where.ownerId !== undefined) {
      list = list.filter((s) => s.ownerId === where.ownerId);
    }

    if (where.storyGenres && typeof where.storyGenres === 'object' && 'some' in where.storyGenres) {
      const some = (where.storyGenres as { some: { genreId?: { in?: string[] } } }).some;
      if (some.genreId?.in) {
        const wanted = new Set(some.genreId.in);
        list = list.filter((s) =>
          store.storyGenres.some((sg) => sg.storyId === s.id && wanted.has(sg.genreId)),
        );
      }
    }

    return list;
  }

  function hydrateComment(
    comment: MockComment,
    include?: {
      likes?: { where?: { userId?: string } } | boolean;
      replies?: { include?: { likes?: { where?: { userId?: string } } | boolean } } | boolean;
    },
  ) {
    const user = store.users.find((u) => u.id === comment.userId)!;
    const likesFilterUserId =
      include?.likes && typeof include.likes === 'object' ? include.likes.where?.userId : undefined;
    const likes = likesFilterUserId
      ? store.commentLikes
          .filter((l) => l.commentId === comment.id && l.userId === likesFilterUserId)
          .map((l) => ({ id: l.id }))
      : undefined;

    const replies = include?.replies
      ? store.comments
          .filter((r) => r.parentId === comment.id)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((r) =>
            hydrateComment(r, {
              likes:
                typeof include.replies === 'object' ? include.replies.include?.likes : undefined,
            }),
          )
      : undefined;

    return {
      ...comment,
      user: {
        id: user.id,
        displayName: user.displayName,
        role: user.role,
      },
      ...(likes !== undefined ? { likes } : {}),
      ...(replies !== undefined ? { replies } : {}),
    };
  }

  function filterUsers(where?: Record<string, unknown>): MockUser[] {
    let list = [...store.users];
    if (!where) return list;

    if (typeof where.role === 'string') {
      list = list.filter((u) => u.role === where.role);
    }

    if (Array.isArray(where.OR)) {
      const clauses = where.OR as Array<{
        email?: { contains?: string };
        displayName?: { contains?: string };
      }>;
      list = list.filter((u) =>
        clauses.some((clause) => {
          if (clause.email?.contains) {
            return u.email.toLowerCase().includes(clause.email.contains.toLowerCase());
          }
          if (clause.displayName?.contains) {
            return u.displayName.toLowerCase().includes(clause.displayName.contains.toLowerCase());
          }
          return false;
        }),
      );
    }

    return list;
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
      count: async ({ where }: { where?: Record<string, unknown> }) => {
        return filterUsers(where).length;
      },
      findMany: async ({
        where,
        skip = 0,
        take = 20,
      }: {
        where?: Record<string, unknown>;
        skip?: number;
        take?: number;
      }) => {
        return filterUsers(where)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(skip, skip + take);
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { role?: UserRole };
      }) => {
        const user = store.users.find((u) => u.id === where.id)!;
        if (data.role !== undefined) {
          user.role = data.role;
        }
        return user;
      },
    },

    genre: {
      findMany: async ({ where }: { where?: { id?: { in?: string[] } } }) => {
        if (where?.id?.in) {
          return store.genres.filter((g) => where.id!.in!.includes(g.id));
        }
        return [...store.genres];
      },
    },

    story: {
      findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
        const found = store.stories.find(
          (s) =>
            (where.id !== undefined && s.id === where.id) ||
            (where.slug !== undefined && s.slug === where.slug),
        );
        return found ? hydrateStory(found) : null;
      },
      findFirst: async ({ where }: { where?: Record<string, unknown> }) => {
        const found = filterStories(where)[0];
        return found ? hydrateStory(found) : null;
      },
      count: async ({ where }: { where?: Record<string, unknown> }) => {
        return filterStories(where).length;
      },
      findMany: async ({
        where,
        skip = 0,
        take = 20,
      }: {
        where?: Record<string, unknown>;
        skip?: number;
        take?: number;
      }) => {
        return filterStories(where)
          .sort((a, b) => b.totalViews - a.totalViews || b.createdAt.getTime() - a.createdAt.getTime())
          .slice(skip, skip + take)
          .map(hydrateStory);
      },
      create: async ({ data }: { data: Partial<MockStory> & { title: string; slug: string; searchText: string } }) => {
        const now = new Date();
        const story: MockStory = {
          id: crypto.randomUUID(),
          title: data.title,
          slug: data.slug,
          altTitle: data.altTitle ?? null,
          author: data.author ?? null,
          description: data.description ?? null,
          coverUrl: data.coverUrl ?? null,
          searchText: data.searchText,
          status: data.status ?? 'ONGOING',
          isFeatured: data.isFeatured ?? false,
          totalViews: 0,
          ratingAvg: 0,
          ratingCount: 0,
          ownerId: data.ownerId ?? null,
          lastChapterAt: null,
          createdAt: now,
          updatedAt: now,
        };
        store.stories.push(story);
        return story;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<MockStory> }) => {
        const story = store.stories.find((s) => s.id === where.id)!;
        Object.assign(story, data, { updatedAt: new Date() });
        return story;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = store.stories.findIndex((s) => s.id === where.id);
        const [removed] = store.stories.splice(idx, 1);
        return removed;
      },
    },

    storyGenre: {
      createMany: async ({ data }: { data: Array<{ storyId: string; genreId: string }> }) => {
        store.storyGenres.push(...data);
        return { count: data.length };
      },
      deleteMany: async ({ where }: { where: { storyId: string } }) => {
        const before = store.storyGenres.length;
        store.storyGenres = store.storyGenres.filter((sg) => sg.storyId !== where.storyId);
        return { count: before - store.storyGenres.length };
      },
    },

    chapter: {
      findFirst: async ({
        where,
      }: {
        where: {
          id?: string;
          storyId?: string;
          chapterNumber?: number;
          isPublished?: boolean;
          story?: { status?: { in?: StoryStatus[] } };
        };
      }) => {
        const ch = store.chapters.find((c) => {
          if (where.id && c.id !== where.id) return false;
          if (where.storyId && c.storyId !== where.storyId) return false;
          if (where.chapterNumber !== undefined && c.chapterNumber !== where.chapterNumber) {
            return false;
          }
          if (where.isPublished !== undefined && c.isPublished !== where.isPublished) return false;
          if (where.story?.status?.in) {
            const st = store.stories.find((s) => s.id === c.storyId);
            if (!st || !where.story.status.in.includes(st.status)) return false;
          }
          return true;
        });
        return ch ?? null;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        const ch = store.chapters.find((c) => c.id === where.id);
        if (!ch) return null;
        const story = store.stories.find((s) => s.id === ch.storyId)!;
        return { ...ch, story, pages: [] };
      },
      findMany: async ({ where }: { where?: { storyId?: string } }) => {
        return store.chapters
          .filter((c) => !where?.storyId || c.storyId === where.storyId)
          .sort((a, b) => a.chapterNumber - b.chapterNumber);
      },
      create: async ({
        data,
      }: {
        data: {
          storyId: string;
          chapterNumber: number;
          title: string | null;
          isPublished: boolean;
          publishedAt: Date | null;
        };
      }) => {
        const ch: MockChapter = {
          id: crypto.randomUUID(),
          storyId: data.storyId,
          chapterNumber: data.chapterNumber,
          title: data.title,
          isPublished: data.isPublished,
          viewCount: 0,
          publishedAt: data.publishedAt,
        };
        store.chapters.push(ch);
        return ch;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = store.chapters.findIndex((c) => c.id === where.id);
        const [removed] = store.chapters.splice(idx, 1);
        return removed;
      },
    },

    comment: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        return store.comments.find((c) => c.id === where.id) ?? null;
      },
      findFirst: async ({ where }: { where?: { userId?: string } }) => {
        const list = store.comments
          .filter((c) => !where?.userId || c.userId === where.userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return list[0] ?? null;
      },
      count: async ({ where }: { where?: { chapterId?: string; parentId?: string | null } }) => {
        return store.comments.filter((c) => {
          if (where?.chapterId && c.chapterId !== where.chapterId) return false;
          if (where && 'parentId' in where && c.parentId !== where.parentId) return false;
          return true;
        }).length;
      },
      findMany: async ({
        where,
        skip = 0,
        take = 20,
        include,
      }: {
        where?: { chapterId?: string; parentId?: string | null };
        skip?: number;
        take?: number;
        include?: {
          likes?: { where?: { userId?: string } } | boolean;
          replies?: { include?: { likes?: { where?: { userId?: string } } | boolean } } | boolean;
        };
      }) => {
        return store.comments
          .filter((c) => {
            if (where?.chapterId && c.chapterId !== where.chapterId) return false;
            if (where && 'parentId' in where && c.parentId !== where.parentId) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(skip, skip + take)
          .map((c) => hydrateComment(c, include));
      },
      create: async ({
        data,
      }: {
        data: {
          chapterId: string;
          userId: string;
          parentId?: string | null;
          content: string;
          createdAt: Date;
        };
      }) => {
        const record: MockComment = {
          id: crypto.randomUUID(),
          chapterId: data.chapterId,
          userId: data.userId,
          parentId: data.parentId ?? null,
          content: data.content,
          likeCount: 0,
          createdAt: data.createdAt,
        };
        store.comments.push(record);
        return hydrateComment(record);
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { likeCount?: number | { increment?: number } };
      }) => {
        const record = store.comments.find((c) => c.id === where.id)!;
        if (typeof data.likeCount === 'number') {
          record.likeCount = data.likeCount;
        } else if (data.likeCount && typeof data.likeCount.increment === 'number') {
          record.likeCount += data.likeCount.increment;
        }
        return record;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = store.comments.findIndex((c) => c.id === where.id);
        const [removed] = store.comments.splice(idx, 1);
        return removed;
      },
    },

    commentLike: {
      findUnique: async ({
        where,
      }: {
        where: { userId_commentId: { userId: string; commentId: string } };
      }) => {
        return (
          store.commentLikes.find(
            (l) =>
              l.userId === where.userId_commentId.userId &&
              l.commentId === where.userId_commentId.commentId,
          ) ?? null
        );
      },
      create: async ({ data }: { data: { userId: string; commentId: string } }) => {
        const like: MockCommentLike = {
          id: crypto.randomUUID(),
          userId: data.userId,
          commentId: data.commentId,
          createdAt: new Date(),
        };
        store.commentLikes.push(like);
        return like;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = store.commentLikes.findIndex((l) => l.id === where.id);
        const [removed] = store.commentLikes.splice(idx, 1);
        return removed;
      },
    },

    siteConfig: {
      findUnique: async () => null,
    },

    banner: {
      findMany: async () => [],
    },

    $transaction: async <T>(arg: ((tx: unknown) => Promise<T>) | Promise<T>[]): Promise<T | T[]> => {
      if (typeof arg === 'function') {
        return arg(client);
      }
      return Promise.all(arg);
    },
  };

  return client as unknown as PrismaClient;
}

function createFixtureStore(): MockStore {
  const baseDate = new Date('2026-04-01T00:00:00.000Z');
  const makeStory = (
    id: string,
    title: string,
    slug: string,
    totalViews: number,
    status: StoryStatus = 'ONGOING',
    ownerId: string | null = null,
    description: string | null = `Mô tả cho ${title}`,
    coverUrl: string | null = `/uploads/covers/${slug}.webp`,
  ): MockStory => ({
    id,
    title,
    slug,
    altTitle: null,
    author: 'Tác giả',
    description,
    coverUrl,
    searchText: title.toLowerCase(),
    status,
    isFeatured: false,
    totalViews,
    ratingAvg: 0,
    ratingCount: 0,
    ownerId,
    lastChapterAt: baseDate,
    createdAt: baseDate,
    updatedAt: baseDate,
  });

  return {
    users: [
      {
        id: IDS.userA,
        email: 'usera@example.com',
        displayName: 'Độc giả A',
        role: 'USER',
        notificationsSeenAt: null,
        createdAt: new Date('2026-04-01T01:00:00.000Z'),
      },
      {
        id: IDS.userB,
        email: 'userb@example.com',
        displayName: 'Độc giả B',
        role: 'USER',
        notificationsSeenAt: null,
        createdAt: new Date('2026-04-01T02:00:00.000Z'),
      },
      {
        id: IDS.translator,
        email: 'nhomdich@example.com',
        displayName: 'Nhóm dịch Ánh Sáng',
        role: 'TRANSLATOR',
        notificationsSeenAt: null,
        createdAt: new Date('2026-04-01T03:00:00.000Z'),
      },
      {
        id: IDS.admin1,
        email: 'admin1@example.com',
        displayName: 'Admin Chính',
        role: 'ADMIN',
        notificationsSeenAt: null,
        createdAt: new Date('2026-04-01T04:00:00.000Z'),
      },
      {
        id: IDS.admin2,
        email: 'admin2@example.com',
        displayName: 'Admin Phụ',
        role: 'ADMIN',
        notificationsSeenAt: null,
        createdAt: new Date('2026-04-01T05:00:00.000Z'),
      },
    ],
    genres: [
      { id: IDS.genreAction, name: 'Action', slug: 'action' },
      { id: IDS.genreFantasy, name: 'Fantasy', slug: 'fantasy' },
      { id: IDS.genreRomance, name: 'Romance', slug: 'romance' },
    ],
    stories: [
      makeStory(IDS.storyMain, 'Đấu Phá "Thương Khung" <VIP>', 'dau-pha', 500),
      makeStory(IDS.storyRel1, 'Trùng 2 thể loại ít view', 'rel-1', 100),
      makeStory(IDS.storyRel2, 'Trùng 2 thể loại nhiều view', 'rel-2', 900),
      makeStory(IDS.storyRel3, 'Trùng 1 thể loại view cao', 'rel-3', 1500),
      makeStory(IDS.storyRel4, 'Trùng 1 thể loại view vừa', 'rel-4', 400),
      makeStory(IDS.storyRel5, 'Trùng 1 thể loại view thấp', 'rel-5', 200),
      makeStory(IDS.storyRel6, 'Trùng 1 thể loại thứ 6', 'rel-6', 50),
      makeStory(IDS.storyHidden, 'Truyện Ẩn', 'truyen-an', 9999, 'HIDDEN'),
      makeStory(IDS.storyNoGenre, 'Truyện Không Thể Loại', 'khong-the-loai', 300),
    ],
    storyGenres: [
      { storyId: IDS.storyMain, genreId: IDS.genreAction },
      { storyId: IDS.storyMain, genreId: IDS.genreFantasy },
      { storyId: IDS.storyRel1, genreId: IDS.genreAction },
      { storyId: IDS.storyRel1, genreId: IDS.genreFantasy },
      { storyId: IDS.storyRel2, genreId: IDS.genreAction },
      { storyId: IDS.storyRel2, genreId: IDS.genreFantasy },
      { storyId: IDS.storyRel3, genreId: IDS.genreAction },
      { storyId: IDS.storyRel4, genreId: IDS.genreFantasy },
      { storyId: IDS.storyRel5, genreId: IDS.genreAction },
      { storyId: IDS.storyRel6, genreId: IDS.genreFantasy },
      { storyId: IDS.storyHidden, genreId: IDS.genreAction },
      { storyId: IDS.storyHidden, genreId: IDS.genreFantasy },
    ],
    chapters: [
      {
        id: IDS.chPub,
        storyId: IDS.storyMain,
        chapterNumber: 1,
        title: 'Khởi đầu',
        isPublished: true,
        viewCount: 10,
        publishedAt: baseDate,
      },
    ],
    comments: [],
    commentLikes: [],
  };
}

describe('V4A Backend Features (TC-053..TC-057)', () => {
  const tempDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wedtruyen-seo-'));
  fs.writeFileSync(
    path.join(tempDistDir, 'index.html'),
    '<!doctype html><html><head><title>WedTruyen</title></head><body><div id="root"></div></body></html>',
    'utf8',
  );

  afterAll(() => {
    fs.rmSync(tempDistDir, { recursive: true, force: true });
  });

  it('TC-053: supports 1-level comment replies and blocks nested level-2 replies with 400 NESTED_REPLY_NOT_ALLOWED', async () => {
    const store = createFixtureStore();
    let currentTime = new Date('2026-04-02T10:00:00.000Z').getTime();
    const app = createApp({
      prismaClient: createMockPrisma(store),
      now: () => currentTime,
    });

    const tokenA = signToken({ sub: IDS.userA, role: 'USER', email: 'usera@example.com' });
    const tokenB = signToken({ sub: IDS.userB, role: 'USER', email: 'userb@example.com' });

    const rootRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/comments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: 'Bình luận gốc rất hay!' });
    expect(rootRes.status).toBe(201);
    const rootId = rootRes.body.data.id as string;
    expect(rootRes.body.data.parentId).toBeNull();
    expect(rootRes.body.data.likeCount).toBe(0);
    expect(rootRes.body.data.isLiked).toBe(false);

    currentTime += 20_000;
    const replyRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/comments`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ content: 'Đồng ý với bạn!', parentId: rootId });
    expect(replyRes.status).toBe(201);
    const replyId = replyRes.body.data.id as string;
    expect(replyRes.body.data.parentId).toBe(rootId);

    // Nested level-2 reply must be rejected
    currentTime += 20_000;
    const nestedRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/comments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: 'Thử trả lời cấp 2', parentId: replyId });
    expect(nestedRes.status).toBe(400);
    expect(nestedRes.body.error.code).toBe('NESTED_REPLY_NOT_ALLOWED');

    // GET comments returns only root comments with nested replies
    const listRes = await request(app).get(`/api/chapters/${IDS.chPub}/comments`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.meta.total).toBe(1);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].id).toBe(rootId);
    expect(listRes.body.data[0].replies).toHaveLength(1);
    expect(listRes.body.data[0].replies[0].id).toBe(replyId);
  });

  it('TC-054: toggles comment like (1st -> liked:true/1, 2nd -> liked:false/0) and blocks guest with 401', async () => {
    const store = createFixtureStore();
    const app = createApp({
      prismaClient: createMockPrisma(store),
    });

    const tokenA = signToken({ sub: IDS.userA, role: 'USER', email: 'usera@example.com' });
    const rootRes = await request(app)
      .post(`/api/chapters/${IDS.chPub}/comments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: 'Bình luận để thích' });
    const commentId = rootRes.body.data.id as string;

    // Guest cannot like
    const guestRes = await request(app).post(`/api/comments/${commentId}/like`);
    expect(guestRes.status).toBe(401);

    // First toggle -> liked: true, likeCount: 1
    const like1 = await request(app)
      .post(`/api/comments/${commentId}/like`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(like1.status).toBe(200);
    expect(like1.body.data).toEqual({ liked: true, likeCount: 1 });

    // Authenticated GET shows isLiked: true; Guest GET shows isLiked: false
    const authList = await request(app)
      .get(`/api/chapters/${IDS.chPub}/comments`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(authList.body.data[0].isLiked).toBe(true);
    expect(authList.body.data[0].likeCount).toBe(1);

    const guestList = await request(app).get(`/api/chapters/${IDS.chPub}/comments`);
    expect(guestList.body.data[0].isLiked).toBe(false);
    expect(guestList.body.data[0].likeCount).toBe(1);

    // Second toggle -> liked: false, likeCount: 0
    const like2 = await request(app)
      .post(`/api/comments/${commentId}/like`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(like2.status).toBe(200);
    expect(like2.body.data).toEqual({ liked: false, likeCount: 0 });
  });

  it('TC-055: GET /api/stories/:slug/related returns max 5 public related stories prioritized by genre overlap & views', async () => {
    const store = createFixtureStore();
    const app = createApp({
      prismaClient: createMockPrisma(store),
    });

    const res = await request(app).get('/api/stories/dau-pha/related');
    expect(res.status).toBe(200);
    const items = res.body.data as Array<{ id: string; slug: string; status: StoryStatus }>;
    expect(items).toHaveLength(5);
    expect(items.some((s) => s.id === IDS.storyMain)).toBe(false);
    expect(items.some((s) => s.status === 'HIDDEN')).toBe(false);
    // Top 2 share both Action & Fantasy: rel-2 (900 views) before rel-1 (100 views)
    expect(items[0]?.slug).toBe('rel-2');
    expect(items[1]?.slug).toBe('rel-1');
    // Next 3 share 1 genre sorted by views DESC: rel-3 (1500), rel-4 (400), rel-5 (200)
    expect(items[2]?.slug).toBe('rel-3');
    expect(items[3]?.slug).toBe('rel-4');
    expect(items[4]?.slug).toBe('rel-5');

    // Story with no genres falls back to top 5 most viewed public stories (excluding self & HIDDEN)
    const fallbackRes = await request(app).get('/api/stories/khong-the-loai/related');
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.body.data).toHaveLength(5);
    expect(
      (fallbackRes.body.data as Array<{ id: string }>).some((s) => s.id === IDS.storyNoGenre),
    ).toBe(false);

    // HIDDEN story returns 404
    const hiddenRes = await request(app).get('/api/stories/truyen-an/related');
    expect(hiddenRes.status).toBe(404);
  });

  it('TC-056: Admin manages user roles & Translator RBAC enforces story/chapter ownership and blocks admin-only routes', async () => {
    const store = createFixtureStore();
    const app = createApp({
      prismaClient: createMockPrisma(store),
    });

    const adminToken = signToken({ sub: IDS.admin1, role: 'ADMIN', email: 'admin1@example.com' });
    const userToken = signToken({ sub: IDS.userA, role: 'USER', email: 'usera@example.com' });

    // Non-admin blocked from /api/admin/users
    const userListDenied = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${userToken}`);
    expect(userListDenied.status).toBe(403);

    // Admin lists users with search & role filter
    const listUsersRes = await request(app)
      .get('/api/admin/users?q=usera&role=USER')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listUsersRes.status).toBe(200);
    expect(listUsersRes.body.data).toHaveLength(1);
    expect(listUsersRes.body.data[0].id).toBe(IDS.userA);

    // Admin cannot change own role (400 CANNOT_CHANGE_OWN_ROLE)
    const selfChangeRes = await request(app)
      .patch(`/api/admin/users/${IDS.admin1}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'USER' });
    expect(selfChangeRes.status).toBe(400);
    expect(selfChangeRes.body.error.code).toBe('CANNOT_CHANGE_OWN_ROLE');

    // Admin cannot demote another ADMIN (403 FORBIDDEN)
    const otherAdminRes = await request(app)
      .patch(`/api/admin/users/${IDS.admin2}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'USER' });
    expect(otherAdminRes.status).toBe(403);

    // Admin promotes userA to TRANSLATOR
    const promoteRes = await request(app)
      .patch(`/api/admin/users/${IDS.userA}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'TRANSLATOR' });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.data.role).toBe('TRANSLATOR');

    const promotedToken = signToken({
      sub: IDS.userA,
      role: 'TRANSLATOR',
      email: 'usera@example.com',
    });

    // TRANSLATOR creates own story -> ownerId = IDS.userA
    const createStoryRes = await request(app)
      .post('/api/admin/stories')
      .set('Authorization', `Bearer ${promotedToken}`)
      .send({ title: 'Truyện Nhóm Dịch Mới' });
    expect(createStoryRes.status).toBe(201);
    const ownStoryId = createStoryRes.body.data.id as string;
    expect(createStoryRes.body.data.ownerId).toBe(IDS.userA);

    // TRANSLATOR lists /api/admin/stories -> only sees own stories
    const myStoriesRes = await request(app)
      .get('/api/admin/stories')
      .set('Authorization', `Bearer ${promotedToken}`);
    expect(myStoriesRes.status).toBe(200);
    expect(myStoriesRes.body.data).toHaveLength(1);
    expect(myStoriesRes.body.data[0].id).toBe(ownStoryId);

    // TRANSLATOR updates own story -> 200
    const updateOwnRes = await request(app)
      .patch(`/api/admin/stories/${ownStoryId}`)
      .set('Authorization', `Bearer ${promotedToken}`)
      .send({ title: 'Truyện Nhóm Dịch Đã Sửa' });
    expect(updateOwnRes.status).toBe(200);
    expect(updateOwnRes.body.data.title).toBe('Truyện Nhóm Dịch Đã Sửa');

    // TRANSLATOR creates chapter on own story -> 201
    const createOwnChapterRes = await request(app)
      .post(`/api/admin/stories/${ownStoryId}/chapters`)
      .set('Authorization', `Bearer ${promotedToken}`)
      .send({ chapterNumber: 1, title: 'Chương 1' });
    expect(createOwnChapterRes.status).toBe(201);

    // TRANSLATOR cannot edit or delete another story (admin/other owner) -> 403
    const editOtherStoryRes = await request(app)
      .patch(`/api/admin/stories/${IDS.storyMain}`)
      .set('Authorization', `Bearer ${promotedToken}`)
      .send({ title: 'Hack' });
    expect(editOtherStoryRes.status).toBe(403);

    const createOtherChapterRes = await request(app)
      .post(`/api/admin/stories/${IDS.storyMain}/chapters`)
      .set('Authorization', `Bearer ${promotedToken}`)
      .send({ chapterNumber: 2 });
    expect(createOtherChapterRes.status).toBe(403);

    // TRANSLATOR blocked from admin-only endpoints -> 403
    const blockedConfig = await request(app)
      .get('/api/admin/config')
      .set('Authorization', `Bearer ${promotedToken}`);
    expect(blockedConfig.status).toBe(403);

    const blockedUsers = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${promotedToken}`);
    expect(blockedUsers.status).toBe(403);

    const blockedDashboard = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${promotedToken}`);
    expect(blockedDashboard.status).toBe(403);

    const blockedGenres = await request(app)
      .post('/api/admin/genres')
      .set('Authorization', `Bearer ${promotedToken}`)
      .send({ name: 'Test' });
    expect(blockedGenres.status).toBe(403);
  });

  it('TC-057: GET /api/stories/:slug/meta and SEO OG HTML injection return metadata for public stories and 404 for HIDDEN', async () => {
    const store = createFixtureStore();
    const app = createApp({
      prismaClient: createMockPrisma(store),
      frontendDistDir: tempDistDir,
    });

    const metaRes = await request(app).get('/api/stories/dau-pha/meta');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.data.title).toBe('Đấu Phá "Thương Khung" <VIP>');
    expect(metaRes.body.data.image).toBe('/uploads/covers/dau-pha.webp');
    expect(metaRes.body.data.type).toBe('book');
    expect(metaRes.body.data.url).toContain('/stories/dau-pha');

    // HIDDEN story returns 404
    const hiddenMetaRes = await request(app).get('/api/stories/truyen-an/meta');
    expect(hiddenMetaRes.status).toBe(404);

    // HTML injection on /stories/:slug and /truyen/:slug escapes HTML entities safely
    const htmlRes = await request(app).get('/stories/dau-pha');
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers['content-type']).toContain('text/html');
    expect(htmlRes.text).toContain(
      '<title>Đấu Phá &quot;Thương Khung&quot; &lt;VIP&gt; | WedTruyen</title>',
    );
    expect(htmlRes.text).toContain(
      '<meta property="og:title" content="Đấu Phá &quot;Thương Khung&quot; &lt;VIP&gt;" />',
    );
    expect(htmlRes.text).toContain(
      '<meta property="og:image" content="/uploads/covers/dau-pha.webp" />',
    );
    expect(htmlRes.text).toContain('<meta property="og:type" content="book" />');

    const truyenRes = await request(app).get('/truyen/dau-pha');
    expect(truyenRes.status).toBe(200);
    expect(truyenRes.text).toContain('property="og:title"');

    // Unit check for injectStoryOgTags helper
    const injected = injectStoryOgTags('<html><head><title>Old</title></head><body></body></html>', {
      title: '<script>alert(1)</script>',
      description: 'Desc & "quote"',
      image: null,
      url: 'https://example.com/stories/test',
      type: 'book',
    });
    expect(injected).not.toContain('<script>');
    expect(injected).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
