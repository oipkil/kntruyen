import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { signToken } from '../src/lib/jwt.js';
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

interface MockDatabase {
  users: UserRecord[];
  genres: GenreRecord[];
  stories: StoryRecord[];
  storyGenres: StoryGenreRecord[];
  chapters: ChapterRecord[];
  chapterPages: ChapterPageRecord[];
  comments: CommentRecord[];
  siteConfig: SiteConfigRecord | null;
  banners: BannerRecord[];
}

function createMockPrisma(db: MockDatabase): PrismaClient {
  const client = {
    genre: {
      async findUnique({ where }: { where: { id?: string; name?: string; slug?: string } }) {
        return (
          db.genres.find(
            (g) =>
              (where.id !== undefined && g.id === where.id) ||
              (where.name !== undefined && g.name === where.name) ||
              (where.slug !== undefined && g.slug === where.slug),
          ) ?? null
        );
      },
      async findFirst({
        where,
      }: {
        where?: {
          OR?: Array<{ name?: string; slug?: string }>;
          AND?: Array<{ id?: { not: string }; OR?: Array<{ name?: string; slug?: string }> }>;
        };
      }) {
        return (
          db.genres.find((g) => {
            if (where?.OR) {
              return where.OR.some(
                (cond) =>
                  (cond.name !== undefined && g.name === cond.name) ||
                  (cond.slug !== undefined && g.slug === cond.slug),
              );
            }
            if (where?.AND) {
              return where.AND.every((cond) => {
                if (cond.id?.not && g.id === cond.id.not) {
                  return false;
                }
                if (cond.OR) {
                  return cond.OR.some(
                    (orCond) =>
                      (orCond.name !== undefined && g.name === orCond.name) ||
                      (orCond.slug !== undefined && g.slug === orCond.slug),
                  );
                }
                return true;
              });
            }
            return true;
          }) ?? null
        );
      },
      async findMany({ where }: { where?: { id?: { in: string[] } } } = {}) {
        let rows = [...db.genres];
        if (where?.id?.in) {
          const allowed = new Set(where.id.in);
          rows = rows.filter((g) => allowed.has(g.id));
        }
        return rows;
      },
      async create({ data }: { data: { name: string; slug: string } }) {
        const record: GenreRecord = {
          id: crypto.randomUUID(),
          name: data.name,
          slug: data.slug,
          createdAt: new Date(),
        };
        db.genres.push(record);
        return record;
      },
      async update({ where, data }: { where: { id: string }; data: { name: string; slug: string } }) {
        const record = db.genres.find((g) => g.id === where.id);
        if (!record) {
          throw new Error('Genre not found');
        }
        record.name = data.name;
        record.slug = data.slug;
        return record;
      },
      async delete({ where }: { where: { id: string } }) {
        const idx = db.genres.findIndex((g) => g.id === where.id);
        if (idx === -1) {
          throw new Error('Genre not found');
        }
        const [removed] = db.genres.splice(idx, 1);
        db.storyGenres = db.storyGenres.filter((sg) => sg.genreId !== where.id);
        return removed!;
      },
    },

    storyGenre: {
      async createMany({ data }: { data: Array<{ storyId: string; genreId: string }> }) {
        for (const item of data) {
          if (
            !db.storyGenres.some(
              (sg) => sg.storyId === item.storyId && sg.genreId === item.genreId,
            )
          ) {
            db.storyGenres.push({ storyId: item.storyId, genreId: item.genreId });
          }
        }
        return { count: data.length };
      },
      async deleteMany({ where }: { where: { storyId: string } }) {
        const before = db.storyGenres.length;
        db.storyGenres = db.storyGenres.filter((sg) => sg.storyId !== where.storyId);
        return { count: before - db.storyGenres.length };
      },
    },

    story: {
      async findUnique({
        where,
        include,
      }: {
        where: { id?: string; slug?: string };
        include?: {
          storyGenres?: { include?: { genre?: boolean } };
          chapters?: {
            orderBy?: { chapterNumber?: 'asc' | 'desc' };
            include?: { pages?: { select?: Record<string, boolean> } };
          };
        };
      }) {
        const story =
          db.stories.find(
            (s) =>
              (where.id !== undefined && s.id === where.id) ||
              (where.slug !== undefined && s.slug === where.slug),
          ) ?? null;
        if (!story) {
          return null;
        }

        const result: Record<string, unknown> = { ...story };
        if (include?.storyGenres) {
          result.storyGenres = db.storyGenres
            .filter((sg) => sg.storyId === story.id)
            .map((sg) => ({
              ...sg,
              genre: db.genres.find((g) => g.id === sg.genreId)!,
            }));
        }
        if (include?.chapters) {
          let chapters = db.chapters.filter((ch) => ch.storyId === story.id);
          if (include.chapters.orderBy?.chapterNumber === 'desc') {
            chapters = [...chapters].sort((a, b) => b.chapterNumber - a.chapterNumber);
          } else {
            chapters = [...chapters].sort((a, b) => a.chapterNumber - b.chapterNumber);
          }
          result.chapters = chapters.map((ch) => ({
            ...ch,
            ...(include.chapters?.include?.pages
              ? {
                  pages: db.chapterPages
                    .filter((p) => p.chapterId === ch.id)
                    .sort((a, b) => a.pageNumber - b.pageNumber),
                }
              : {}),
          }));
        }
        return result;
      },

      async count({
        where,
      }: {
        where?: { status?: StoryStatus; searchText?: { contains: string } };
      } = {}) {
        return db.stories.filter((s) => {
          if (where?.status && s.status !== where.status) {
            return false;
          }
          if (where?.searchText?.contains && !s.searchText.includes(where.searchText.contains)) {
            return false;
          }
          return true;
        }).length;
      },

      async findMany({
        where,
        skip = 0,
        take = 20,
      }: {
        where?: { status?: StoryStatus; searchText?: { contains: string } };
        skip?: number;
        take?: number;
      } = {}) {
        const filtered = db.stories
          .filter((s) => {
            if (where?.status && s.status !== where.status) {
              return false;
            }
            if (where?.searchText?.contains && !s.searchText.includes(where.searchText.contains)) {
              return false;
            }
            return true;
          })
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

        return filtered.slice(skip, skip + take).map((story) => ({
          ...story,
          storyGenres: db.storyGenres
            .filter((sg) => sg.storyId === story.id)
            .map((sg) => ({
              ...sg,
              genre: db.genres.find((g) => g.id === sg.genreId)!,
            })),
          chapters: db.chapters
            .filter((ch) => ch.storyId === story.id)
            .sort((a, b) => b.chapterNumber - a.chapterNumber)
            .slice(0, 3),
        }));
      },

      async create({
        data,
      }: {
        data: {
          title: string;
          slug: string;
          altTitle: string | null;
          author: string | null;
          description: string | null;
          coverUrl: string | null;
          searchText: string;
          status: StoryStatus;
          isFeatured: boolean;
        };
      }) {
        const now = new Date();
        const record: StoryRecord = {
          id: crypto.randomUUID(),
          title: data.title,
          slug: data.slug,
          altTitle: data.altTitle,
          author: data.author,
          description: data.description,
          coverUrl: data.coverUrl,
          searchText: data.searchText,
          status: data.status,
          isFeatured: data.isFeatured,
          totalViews: 0,
          lastChapterAt: null,
          createdAt: now,
          updatedAt: now,
        };
        db.stories.push(record);
        return record;
      },

      async update({ where, data }: { where: { id: string }; data: Partial<StoryRecord> }) {
        const record = db.stories.find((s) => s.id === where.id);
        if (!record) {
          throw new Error('Story not found');
        }
        Object.assign(record, data, { updatedAt: new Date() });
        return record;
      },

      async delete({ where }: { where: { id: string } }) {
        const idx = db.stories.findIndex((s) => s.id === where.id);
        if (idx === -1) {
          throw new Error('Story not found');
        }
        const [removed] = db.stories.splice(idx, 1);
        const chapterIds = new Set(
          db.chapters.filter((ch) => ch.storyId === where.id).map((ch) => ch.id),
        );
        db.storyGenres = db.storyGenres.filter((sg) => sg.storyId !== where.id);
        db.chapters = db.chapters.filter((ch) => ch.storyId !== where.id);
        db.chapterPages = db.chapterPages.filter((p) => !chapterIds.has(p.chapterId));
        db.comments = db.comments.filter((c) => !chapterIds.has(c.chapterId));
        return removed!;
      },
    },

    chapter: {
      async findUnique({
        where,
        include,
      }: {
        where: { id: string };
        include?: { story?: unknown; pages?: unknown };
      }) {
        const chapter = db.chapters.find((ch) => ch.id === where.id) ?? null;
        if (!chapter) {
          return null;
        }
        const result: Record<string, unknown> = { ...chapter };
        if (include?.story) {
          result.story = db.stories.find((s) => s.id === chapter.storyId)!;
        }
        if (include?.pages) {
          result.pages = db.chapterPages
            .filter((p) => p.chapterId === chapter.id)
            .sort((a, b) => a.pageNumber - b.pageNumber);
        }
        return result;
      },

      async findFirst({
        where,
      }: {
        where: { storyId: string; chapterNumber: number; id?: { not: string } };
      }) {
        return (
          db.chapters.find(
            (ch) =>
              ch.storyId === where.storyId &&
              ch.chapterNumber === where.chapterNumber &&
              (!where.id?.not || ch.id !== where.id.not),
          ) ?? null
        );
      },

      async findMany({ where }: { where: { storyId: string } }) {
        return db.chapters
          .filter((ch) => ch.storyId === where.storyId)
          .sort((a, b) => a.chapterNumber - b.chapterNumber);
      },

      async create({
        data,
      }: {
        data: {
          storyId: string;
          chapterNumber: number;
          title: string | null;
          isPublished: boolean;
          publishedAt: Date | null;
        };
      }) {
        const now = new Date();
        const record: ChapterRecord = {
          id: crypto.randomUUID(),
          storyId: data.storyId,
          chapterNumber: data.chapterNumber,
          title: data.title,
          isPublished: data.isPublished,
          viewCount: 0,
          publishedAt: data.publishedAt,
          createdAt: now,
          updatedAt: now,
        };
        db.chapters.push(record);
        return record;
      },

      async update({ where, data }: { where: { id: string }; data: Partial<ChapterRecord> }) {
        const record = db.chapters.find((ch) => ch.id === where.id);
        if (!record) {
          throw new Error('Chapter not found');
        }
        Object.assign(record, data, { updatedAt: new Date() });
        return record;
      },

      async delete({ where }: { where: { id: string } }) {
        const idx = db.chapters.findIndex((ch) => ch.id === where.id);
        if (idx === -1) {
          throw new Error('Chapter not found');
        }
        const [removed] = db.chapters.splice(idx, 1);
        db.chapterPages = db.chapterPages.filter((p) => p.chapterId !== where.id);
        db.comments = db.comments.filter((c) => c.chapterId !== where.id);
        return removed!;
      },
    },

    chapterPage: {
      async findMany({ where }: { where: { chapterId: string } }) {
        return db.chapterPages
          .filter((p) => p.chapterId === where.chapterId)
          .sort((a, b) => a.pageNumber - b.pageNumber);
      },
      async deleteMany({ where }: { where: { chapterId?: string; id?: { in: string[] } } }) {
        const before = db.chapterPages.length;
        if (where.chapterId) {
          db.chapterPages = db.chapterPages.filter((p) => p.chapterId !== where.chapterId);
        } else if (where.id?.in) {
          const toDelete = new Set(where.id.in);
          db.chapterPages = db.chapterPages.filter((p) => !toDelete.has(p.id));
        }
        return { count: before - db.chapterPages.length };
      },
      async createMany({
        data,
      }: {
        data: Array<{
          chapterId: string;
          pageNumber: number;
          imageUrl: string;
          width: number | null;
          height: number | null;
          isLocalUpload: boolean;
        }>;
      }) {
        for (const item of data) {
          db.chapterPages.push({
            id: crypto.randomUUID(),
            chapterId: item.chapterId,
            pageNumber: item.pageNumber,
            imageUrl: item.imageUrl,
            width: item.width,
            height: item.height,
            isLocalUpload: item.isLocalUpload,
            createdAt: new Date(),
          });
        }
        return { count: data.length };
      },
      async update({ where, data }: { where: { id: string }; data: { pageNumber: number } }) {
        const record = db.chapterPages.find((p) => p.id === where.id);
        if (!record) {
          throw new Error('Page not found');
        }
        record.pageNumber = data.pageNumber;
        return record;
      },
    },

    siteConfig: {
      async findUnique({ where }: { where: { id: number } }) {
        return db.siteConfig && db.siteConfig.id === where.id ? db.siteConfig : null;
      },
      async upsert({
        create,
        update,
      }: {
        where: { id: number };
        create: Omit<SiteConfigRecord, 'updatedAt'>;
        update: Omit<SiteConfigRecord, 'id' | 'updatedAt'>;
      }) {
        const now = new Date();
        if (!db.siteConfig) {
          db.siteConfig = { ...create, updatedAt: now };
        } else {
          db.siteConfig = { ...db.siteConfig, ...update, updatedAt: now };
        }
        return db.siteConfig;
      },
    },

    banner: {
      async findMany() {
        return [...db.banners].sort((a, b) => {
          if (a.sortOrder !== b.sortOrder) {
            return a.sortOrder - b.sortOrder;
          }
          return b.createdAt.getTime() - a.createdAt.getTime();
        });
      },
      async findUnique({ where }: { where: { id: string } }) {
        return db.banners.find((b) => b.id === where.id) ?? null;
      },
      async create({
        data,
      }: {
        data: Omit<BannerRecord, 'id' | 'createdAt' | 'updatedAt'>;
      }) {
        const now = new Date();
        const record: BannerRecord = {
          id: crypto.randomUUID(),
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        db.banners.push(record);
        return record;
      },
      async update({ where, data }: { where: { id: string }; data: Partial<BannerRecord> }) {
        const record = db.banners.find((b) => b.id === where.id);
        if (!record) {
          throw new Error('Banner not found');
        }
        Object.assign(record, data, { updatedAt: new Date() });
        return record;
      },
      async delete({ where }: { where: { id: string } }) {
        const idx = db.banners.findIndex((b) => b.id === where.id);
        if (idx === -1) {
          throw new Error('Banner not found');
        }
        const [removed] = db.banners.splice(idx, 1);
        return removed!;
      },
    },

    comment: {
      async count({ where }: { where?: { OR?: unknown[] } } = {}) {
        return filterComments(db, where).length;
      },
      async findMany({
        where,
        skip = 0,
        take = 20,
      }: {
        where?: { OR?: unknown[] };
        skip?: number;
        take?: number;
      } = {}) {
        const rows = filterComments(db, where).sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
        );
        return rows.slice(skip, skip + take).map((c) => {
          const user = db.users.find((u) => u.id === c.userId)!;
          const chapter = db.chapters.find((ch) => ch.id === c.chapterId)!;
          const story = db.stories.find((s) => s.id === chapter.storyId)!;
          return {
            ...c,
            user: {
              id: user.id,
              displayName: user.displayName,
              role: user.role,
            },
            chapter: {
              chapterNumber: chapter.chapterNumber,
              story: {
                slug: story.slug,
              },
            },
          };
        });
      },
    },

    async $transaction<T>(fn: (tx: PrismaClient) => Promise<T>): Promise<T> {
      return fn(client as unknown as PrismaClient);
    },
  };

  return client as unknown as PrismaClient;
}

function filterComments(db: MockDatabase, where?: { OR?: unknown[] }): CommentRecord[] {
  if (!where?.OR || where.OR.length === 0) {
    return [...db.comments];
  }

  const first = where.OR[0] as { content?: { contains?: string } } | undefined;
  const keyword = (first?.content?.contains ?? '').toLowerCase();
  if (!keyword) {
    return [...db.comments];
  }

  return db.comments.filter((c) => {
    const user = db.users.find((u) => u.id === c.userId);
    const chapter = db.chapters.find((ch) => ch.id === c.chapterId);
    const story = chapter ? db.stories.find((s) => s.id === chapter.storyId) : undefined;
    return (
      c.content.toLowerCase().includes(keyword) ||
      (user?.displayName.toLowerCase().includes(keyword) ?? false) ||
      (story?.title.toLowerCase().includes(keyword) ?? false)
    );
  });
}

async function createSolidPng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 80, g: 140, b: 220 },
    },
  })
    .png()
    .toBuffer();
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function resolveUploadedFile(uploadDir: string, imageUrl: string): string {
  return path.join(uploadDir, imageUrl.replace(/^\/uploads\//, ''));
}

describe('Backend Admin APIs (/api/admin/* — T05, TC-028..TC-035)', () => {
  let db: MockDatabase;
  let uploadDir: string;
  let fixedNow: number;
  let adminToken: string;
  let userToken: string;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wedtruyen-admin-test-'));
    fixedNow = Date.parse('2026-12-02T10:00:00.000Z');

    const adminUser: UserRecord = {
      id: crypto.randomUUID(),
      email: 'admin@wedtruyen.local',
      passwordHash: 'hashed',
      displayName: 'Admin',
      role: 'ADMIN',
      createdAt: new Date(fixedNow),
      updatedAt: new Date(fixedNow),
    };
    const readerUser: UserRecord = {
      id: crypto.randomUUID(),
      email: 'reader@wedtruyen.local',
      passwordHash: 'hashed',
      displayName: 'Độc Giả',
      role: 'USER',
      createdAt: new Date(fixedNow),
      updatedAt: new Date(fixedNow),
    };

    db = {
      users: [adminUser, readerUser],
      genres: [],
      stories: [],
      storyGenres: [],
      chapters: [],
      chapterPages: [],
      comments: [],
      siteConfig: null,
      banners: [],
    };

    adminToken = signToken({ sub: adminUser.id, email: adminUser.email, role: 'ADMIN' });
    userToken = signToken({ sub: readerUser.id, email: readerUser.email, role: 'USER' });

    app = createApp({
      prismaClient: createMockPrisma(db),
      uploadDir,
      now: () => fixedNow,
    });
  });

  afterEach(async () => {
    await fs.rm(uploadDir, { recursive: true, force: true });
  });

  // ---------------------------------------------------------------------------
  // TC-028: RBAC protection for all /api/admin/*
  // ---------------------------------------------------------------------------
  it('TC-028: blocks Guest with 401 and USER with 403 on /api/admin/*, allows ADMIN', async () => {
    const guestRes = await request(app).get('/api/admin/stories');
    expect(guestRes.status).toBe(401);
    expect(guestRes.body.error.code).toBe('UNAUTHORIZED');

    const userRes = await request(app)
      .get('/api/admin/config')
      .set('Authorization', `Bearer ${userToken}`);
    expect(userRes.status).toBe(403);
    expect(userRes.body.error.code).toBe('FORBIDDEN');

    const userPostRes = await request(app)
      .post('/api/admin/genres')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Hành Động' });
    expect(userPostRes.status).toBe(403);
    expect(userPostRes.body.error.code).toBe('FORBIDDEN');

    const adminRes = await request(app)
      .get('/api/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data).toEqual([]);
  });

  // ---------------------------------------------------------------------------
  // TC-029: Genres & Stories CRUD, unique slug, searchText update, 409 conflict
  // ---------------------------------------------------------------------------
  it('TC-029: creates/updates/deletes Genres & Stories, enforces 409 duplicate genre, updates searchText & unique slug', async () => {
    const createGenreRes = await request(app)
      .post('/api/admin/genres')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Tiên Hiệp' });
    expect(createGenreRes.status).toBe(201);
    expect(createGenreRes.body.data.slug).toBe('tien-hiep');
    const genreId = createGenreRes.body.data.id as string;

    // Duplicate genre (EX-015)
    const dupGenreRes = await request(app)
      .post('/api/admin/genres')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Tiên Hiệp' });
    expect(dupGenreRes.status).toBe(409);
    expect(dupGenreRes.body.error.code).toBe('DUPLICATE_RESOURCE');

    // Rename genre
    const patchGenreRes = await request(app)
      .patch(`/api/admin/genres/${genreId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Huyền Huyễn' });
    expect(patchGenreRes.status).toBe(200);
    expect(patchGenreRes.body.data.slug).toBe('huyen-huyen');

    // Create first story
    const story1Res = await request(app)
      .post('/api/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Độc Bộ Tiêu Dao',
        author: 'Mặc Hương',
        status: 'HIDDEN',
        genreIds: [genreId],
      });
    expect(story1Res.status).toBe(201);
    expect(story1Res.body.data.slug).toBe('doc-bo-tieu-dao');
    expect(story1Res.body.data.status).toBe('HIDDEN');
    expect(story1Res.body.data.genres).toHaveLength(1);
    const story1Id = story1Res.body.data.id as string;

    // Create second story with same title -> unique slug -2 (BR-005)
    const story2Res = await request(app)
      .post('/api/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Độc Bộ Tiêu Dao' });
    expect(story2Res.status).toBe(201);
    expect(story2Res.body.data.slug).toBe('doc-bo-tieu-dao-2');

    // Update story title -> searchText must update (TC-029)
    const updateStoryRes = await request(app)
      .patch(`/api/admin/stories/${story1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Kiếm Lai Đại Đạo' });
    expect(updateStoryRes.status).toBe(200);

    const searchAdminRes = await request(app)
      .get('/api/admin/stories?q=kiem%20lai&status=HIDDEN')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(searchAdminRes.status).toBe(200);
    expect(searchAdminRes.body.data).toHaveLength(1);
    expect(searchAdminRes.body.data[0].id).toBe(story1Id);

    // Get admin story detail includes genreIds
    const detailRes = await request(app)
      .get(`/api/admin/stories/${story1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.genreIds).toEqual([genreId]);

    // Delete genre
    const deleteGenreRes = await request(app)
      .delete(`/api/admin/genres/${genreId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteGenreRes.status).toBe(200);
    expect(deleteGenreRes.body.data).toEqual({ deleted: true });
  });

  // ---------------------------------------------------------------------------
  // TC-030: Local .webp file cleanup on cover replace, chapter delete & story delete
  // ---------------------------------------------------------------------------
  it('TC-030: cleans up local .webp files when replacing cover, deleting chapter, and deleting story', async () => {
    const storyRes = await request(app)
      .post('/api/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Truyện Dọn File' });
    const storyId = storyRes.body.data.id as string;

    const pngBuffer = await createSolidPng(800, 600);

    // Upload cover 1
    const cover1Res = await request(app)
      .post(`/api/admin/stories/${storyId}/cover`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', pngBuffer, 'cover1.png');
    expect(cover1Res.status).toBe(200);
    const cover1Url = cover1Res.body.data.coverUrl as string;
    expect(cover1Url).toMatch(/^\/uploads\/covers\/.+\.webp$/);
    expect(await fileExists(resolveUploadedFile(uploadDir, cover1Url))).toBe(true);

    // Upload cover 2 -> cover 1 must be deleted from disk
    const cover2Res = await request(app)
      .post(`/api/admin/stories/${storyId}/cover`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', pngBuffer, 'cover2.png');
    expect(cover2Res.status).toBe(200);
    const cover2Url = cover2Res.body.data.coverUrl as string;
    expect(await fileExists(resolveUploadedFile(uploadDir, cover1Url))).toBe(false);
    expect(await fileExists(resolveUploadedFile(uploadDir, cover2Url))).toBe(true);

    // Create 2 chapters & upload pages to both
    const ch1Res = await request(app)
      .post(`/api/admin/stories/${storyId}/chapters`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chapterNumber: 1 });
    const ch1Id = ch1Res.body.data.id as string;

    const ch2Res = await request(app)
      .post(`/api/admin/stories/${storyId}/chapters`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chapterNumber: 2 });
    const ch2Id = ch2Res.body.data.id as string;

    const ch1Upload = await request(app)
      .post(`/api/admin/chapters/${ch1Id}/pages/upload`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', pngBuffer, '1.png');
    expect(ch1Upload.status).toBe(201);
    const ch1PageUrl = ch1Upload.body.data[0].imageUrl as string;
    expect(await fileExists(resolveUploadedFile(uploadDir, ch1PageUrl))).toBe(true);

    const ch2Upload = await request(app)
      .post(`/api/admin/chapters/${ch2Id}/pages/upload`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', pngBuffer, '1.png');
    expect(ch2Upload.status).toBe(201);
    const ch2PageUrl = ch2Upload.body.data[0].imageUrl as string;
    expect(await fileExists(resolveUploadedFile(uploadDir, ch2PageUrl))).toBe(true);

    // Delete chapter 1 -> its .webp file is deleted
    const delCh1 = await request(app)
      .delete(`/api/admin/chapters/${ch1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delCh1.status).toBe(200);
    expect(await fileExists(resolveUploadedFile(uploadDir, ch1PageUrl))).toBe(false);

    // Delete story -> cover2 and chapter 2 page .webp are deleted
    const delStory = await request(app)
      .delete(`/api/admin/stories/${storyId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delStory.status).toBe(200);
    expect(await fileExists(resolveUploadedFile(uploadDir, cover2Url))).toBe(false);
    expect(await fileExists(resolveUploadedFile(uploadDir, ch2PageUrl))).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // TC-031: Natural sort + append/replace + reorder/remove cleanup
  // ---------------------------------------------------------------------------
  it('TC-031: sorts uploaded pages naturally (1.png, 2.png, 10.png) and supports append, reorder & removal cleanup', async () => {
    const storyRes = await request(app)
      .post('/api/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Truyện Sắp Xếp' });
    const storyId = storyRes.body.data.id as string;

    const chRes = await request(app)
      .post(`/api/admin/stories/${storyId}/chapters`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chapterNumber: 1 });
    const chapterId = chRes.body.data.id as string;

    const img1 = await createSolidPng(400, 100);
    const img2 = await createSolidPng(400, 200);
    const img10 = await createSolidPng(400, 300);

    // Upload intentionally out of order: 10.png, 2.png, 1.png
    const uploadRes = await request(app)
      .post(`/api/admin/chapters/${chapterId}/pages/upload`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', img10, '10.png')
      .attach('files', img2, '2.png')
      .attach('files', img1, '1.png');

    expect(uploadRes.status).toBe(201);
    const pages = uploadRes.body.data as Array<{
      id: string;
      pageNumber: number;
      height: number;
      imageUrl: string;
    }>;
    expect(pages).toHaveLength(3);
    expect(pages.map((p) => [p.pageNumber, p.height])).toEqual([
      [1, 100],
      [2, 200],
      [3, 300],
    ]);

    // Reorder: swap page 3 and page 1, and drop page 2 (its file should be deleted)
    const droppedPageUrl = pages[1]!.imageUrl;
    const reorderRes = await request(app)
      .put(`/api/admin/chapters/${chapterId}/pages/reorder`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ pageIds: [pages[2]!.id, pages[0]!.id] });

    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.data.map((p: { pageNumber: number; height: number }) => [p.pageNumber, p.height])).toEqual([
      [1, 300],
      [2, 100],
    ]);
    expect(await fileExists(resolveUploadedFile(uploadDir, droppedPageUrl))).toBe(false);

    // Append mode adds page 3 without removing existing 2 pages
    const imgExtra = await createSolidPng(400, 250);
    const appendRes = await request(app)
      .post(`/api/admin/chapters/${chapterId}/pages/upload?mode=append`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', imgExtra, 'extra.png');
    expect(appendRes.status).toBe(201);
    expect(appendRes.body.data).toHaveLength(3);
    expect(appendRes.body.data[2].pageNumber).toBe(3);
    expect(appendRes.body.data[2].height).toBe(250);
  });

  // ---------------------------------------------------------------------------
  // TC-032: Tall Webtoon 1200x9000 -> 1000x4000 + 1000x3500 WebP & lastChapterAt
  // ---------------------------------------------------------------------------
  it('TC-032: resizes 1200x9000 image to 1000px width, slices into 2 WebP pages, and updates story.lastChapterAt on publish', async () => {
    const storyRes = await request(app)
      .post('/api/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Webtoon Dài' });
    const storyId = storyRes.body.data.id as string;
    expect(storyRes.body.data.lastChapterAt).toBeNull();

    const chRes = await request(app)
      .post(`/api/admin/stories/${storyId}/chapters`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chapterNumber: 1, title: 'Mở đầu' });
    const chapterId = chRes.body.data.id as string;

    const tallStrip = await createSolidPng(1200, 9000);
    const uploadRes = await request(app)
      .post(`/api/admin/chapters/${chapterId}/pages/upload`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', tallStrip, 'strip.png');

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data).toHaveLength(2);
    expect(uploadRes.body.data[0]).toMatchObject({
      pageNumber: 1,
      width: 1000,
      height: 4000,
      isLocalUpload: true,
    });
    expect(uploadRes.body.data[1]).toMatchObject({
      pageNumber: 2,
      width: 1000,
      height: 3500,
      isLocalUpload: true,
    });

    // Publish chapter -> story.lastChapterAt must be updated (BR-007)
    const publishRes = await request(app)
      .patch(`/api/admin/chapters/${chapterId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isPublished: true });
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.data.isPublished).toBe(true);
    expect(publishRes.body.data.publishedAt).toBe(new Date(fixedNow).toISOString());

    const updatedStoryRes = await request(app)
      .get(`/api/admin/stories/${storyId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(updatedStoryRes.status).toBe(200);
    expect(updatedStoryRes.body.data.lastChapterAt).toBe(new Date(fixedNow).toISOString());
  });

  // ---------------------------------------------------------------------------
  // TC-033: Empty publish guard (EX-019), duplicate chapterNumber (EX-015), External URLs (BR-012)
  // ---------------------------------------------------------------------------
  it('TC-033: blocks publishing empty chapter (EX-019), blocks duplicate chapterNumber (EX-015), and allows external URLs', async () => {
    const storyRes = await request(app)
      .post('/api/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Truyện URL Ngoài' });
    const storyId = storyRes.body.data.id as string;

    // Creating directly with isPublished=true is blocked by EX-019
    const directPubRes = await request(app)
      .post(`/api/admin/stories/${storyId}/chapters`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chapterNumber: 1, isPublished: true });
    expect(directPubRes.status).toBe(400);
    expect(directPubRes.body.error.code).toBe('EMPTY_CHAPTER_PUBLISH');

    // Create draft chapter
    const chRes = await request(app)
      .post(`/api/admin/stories/${storyId}/chapters`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chapterNumber: 1 });
    expect(chRes.status).toBe(201);
    const chapterId = chRes.body.data.id as string;

    // Duplicate chapterNumber -> 409 DUPLICATE_RESOURCE (EX-015)
    const dupChRes = await request(app)
      .post(`/api/admin/stories/${storyId}/chapters`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chapterNumber: 1 });
    expect(dupChRes.status).toBe(409);
    expect(dupChRes.body.error.code).toBe('DUPLICATE_RESOURCE');

    // Try publishing with 0 pages -> 400 EMPTY_CHAPTER_PUBLISH (EX-019)
    const emptyPubRes = await request(app)
      .patch(`/api/admin/chapters/${chapterId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isPublished: true });
    expect(emptyPubRes.status).toBe(400);
    expect(emptyPubRes.body.error.code).toBe('EMPTY_CHAPTER_PUBLISH');

    // Paste external URLs (BR-012)
    const urlsRes = await request(app)
      .put(`/api/admin/chapters/${chapterId}/pages/urls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        urls: ['https://cdn.example.com/p1.webp', 'https://cdn.example.com/p2.webp'],
      });
    expect(urlsRes.status).toBe(200);
    expect(urlsRes.body.data).toHaveLength(2);
    expect(urlsRes.body.data[0]).toMatchObject({
      pageNumber: 1,
      imageUrl: 'https://cdn.example.com/p1.webp',
      width: null,
      height: null,
      isLocalUpload: false,
    });

    // Now publish succeeds
    const pubOkRes = await request(app)
      .patch(`/api/admin/chapters/${chapterId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isPublished: true });
    expect(pubOkRes.status).toBe(200);
    expect(pubOkRes.body.data.isPublished).toBe(true);

    // GET /api/admin/chapters/:id returns full chapter detail
    const getChRes = await request(app)
      .get(`/api/admin/chapters/${chapterId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(getChRes.status).toBe(200);
    expect(getChRes.body.data.isPublished).toBe(true);
    expect(getChRes.body.data.pages).toHaveLength(2);
  });

  // ---------------------------------------------------------------------------
  // TC-034: Fake image rejection (EX-016) + cleanup, Oversize rejection (EX-017)
  // ---------------------------------------------------------------------------
  it('TC-034: rejects fake image with 400 INVALID_IMAGE_FILE leaving zero orphan files, and rejects >15MB with 413', async () => {
    const storyRes = await request(app)
      .post('/api/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Truyện Bảo Mật' });
    const storyId = storyRes.body.data.id as string;

    const chRes = await request(app)
      .post(`/api/admin/stories/${storyId}/chapters`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chapterNumber: 1 });
    const chapterId = chRes.body.data.id as string;

    const validPng = await createSolidPng(300, 300);
    const fakeJpg = Buffer.from('not an image', 'utf-8');

    // Batch contains 1 valid PNG + 1 fake JPG -> entire batch rolls back, 0 orphan files
    const fakeRes = await request(app)
      .post(`/api/admin/chapters/${chapterId}/pages/upload`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', validPng, '1.png')
      .attach('files', fakeJpg, '2_hack.jpg');

    expect(fakeRes.status).toBe(400);
    expect(fakeRes.body.error.code).toBe('INVALID_IMAGE_FILE');

    const chaptersDir = path.join(uploadDir, 'chapters');
    const remainingFiles = await fs.readdir(chaptersDir).catch(() => []);
    expect(remainingFiles).toEqual([]);

    // File > 15MB -> 413 PAYLOAD_TOO_LARGE (EX-017)
    const oversized = Buffer.alloc(15 * 1024 * 1024 + 1024, 0x41);
    const bigRes = await request(app)
      .post(`/api/admin/stories/${storyId}/cover`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', oversized, 'huge.jpg');
    expect(bigRes.status).toBe(413);
    expect(bigRes.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  // ---------------------------------------------------------------------------
  // TC-035: SiteConfig + EX-018 validation + Banners CRUD + Admin Comments
  // ---------------------------------------------------------------------------
  it('TC-035: validates and saves SiteConfig (EX-018), manages Banners with disk cleanup, and lists admin comments', async () => {
    // Default config
    const getCfgRes = await request(app)
      .get('/api/admin/config')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(getCfgRes.status).toBe(200);
    expect(getCfgRes.body.data.cooldownMinutes).toBe(30);

    // EX-018: sponsorEnabled=true with empty sponsorUrls -> 400
    const badSponsorRes = await request(app)
      .put('/api/admin/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        vietqrEnabled: false,
        vietqrBankId: '',
        vietqrAccountNo: '',
        vietqrAccountName: '',
        vietqrDefaultMessage: 'Ung ho',
        vietqrThankYouText: 'Cam on',
        sponsorEnabled: true,
        sponsorUrls: [],
        cooldownMinutes: 30,
      });
    expect(badSponsorRes.status).toBe(400);
    expect(badSponsorRes.body.error.code).toBe('VALIDATION_ERROR');

    // EX-018: cooldownMinutes=0 -> 400
    const badCooldownRes = await request(app)
      .put('/api/admin/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        vietqrEnabled: false,
        vietqrBankId: '',
        vietqrAccountNo: '',
        vietqrAccountName: '',
        vietqrDefaultMessage: 'Ung ho',
        vietqrThankYouText: 'Cam on',
        sponsorEnabled: false,
        sponsorUrls: [],
        cooldownMinutes: 0,
      });
    expect(badCooldownRes.status).toBe(400);
    expect(badCooldownRes.body.error.code).toBe('VALIDATION_ERROR');

    // EX-018: vietqrEnabled=true missing accountNo -> 400
    const badVietqrRes = await request(app)
      .put('/api/admin/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        vietqrEnabled: true,
        vietqrBankId: 'MB',
        vietqrAccountNo: '',
        vietqrAccountName: 'NGUYEN VAN A',
        vietqrDefaultMessage: 'Ung ho',
        vietqrThankYouText: 'Cam on',
        sponsorEnabled: false,
        sponsorUrls: [],
        cooldownMinutes: 30,
      });
    expect(badVietqrRes.status).toBe(400);
    expect(badVietqrRes.body.error.code).toBe('VALIDATION_ERROR');

    // Valid config update
    const okCfgRes = await request(app)
      .put('/api/admin/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        vietqrEnabled: true,
        vietqrBankId: 'MB',
        vietqrAccountNo: '0123456789',
        vietqrAccountName: 'NGUYEN VAN A',
        vietqrDefaultMessage: 'Ung ho WedTruyen',
        vietqrThankYouText: 'Cảm ơn bạn!',
        sponsorEnabled: true,
        sponsorUrls: ['https://sponsor.example.com/a'],
        cooldownMinutes: 45,
      });
    expect(okCfgRes.status).toBe(200);
    expect(okCfgRes.body.data.cooldownMinutes).toBe(45);
    expect(okCfgRes.body.data.vietqrEnabled).toBe(true);

    // Banner CRUD + disk cleanup
    const bannerPng = await createSolidPng(1400, 350);
    const createBannerRes = await request(app)
      .post('/api/admin/banners')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Banner Đầu Trang')
      .field('position', 'HOME_TOP')
      .field('targetUrl', 'https://ads.example.com')
      .field('sortOrder', '1')
      .field('isActive', 'true')
      .attach('file', bannerPng, 'banner.png');

    expect(createBannerRes.status).toBe(201);
    const bannerId = createBannerRes.body.data.id as string;
    const bannerImageUrl = createBannerRes.body.data.imageUrl as string;
    expect(bannerImageUrl).toMatch(/^\/uploads\/banners\/.+\.webp$/);
    expect(createBannerRes.body.data.width).toBe(1200);
    expect(createBannerRes.body.data.height).toBe(300);
    expect(await fileExists(resolveUploadedFile(uploadDir, bannerImageUrl))).toBe(true);

    const listBannersRes = await request(app)
      .get('/api/admin/banners')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listBannersRes.status).toBe(200);
    expect(listBannersRes.body.data).toHaveLength(1);

    const patchBannerRes = await request(app)
      .patch(`/api/admin/banners/${bannerId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false, sortOrder: 5 });
    expect(patchBannerRes.status).toBe(200);
    expect(patchBannerRes.body.data.isActive).toBe(false);
    expect(patchBannerRes.body.data.sortOrder).toBe(5);

    const delBannerRes = await request(app)
      .delete(`/api/admin/banners/${bannerId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delBannerRes.status).toBe(200);
    expect(await fileExists(resolveUploadedFile(uploadDir, bannerImageUrl))).toBe(false);

    // Admin comments moderation listing
    const storyRes = await request(app)
      .post('/api/admin/stories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Truyện Bình Luận' });
    const storyId = storyRes.body.data.id as string;
    const chRes = await request(app)
      .post(`/api/admin/stories/${storyId}/chapters`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chapterNumber: 3 });
    const chapterId = chRes.body.data.id as string;

    db.comments.push(
      {
        id: crypto.randomUUID(),
        chapterId,
        userId: db.users[1]!.id,
        content: 'Chương 3 quá đỉnh!',
        createdAt: new Date(fixedNow + 1000),
      },
      {
        id: crypto.randomUUID(),
        chapterId,
        userId: db.users[1]!.id,
        content: 'Spam link quảng cáo',
        createdAt: new Date(fixedNow + 2000),
      },
    );

    const commentsRes = await request(app)
      .get('/api/admin/comments?q=spam')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(commentsRes.status).toBe(200);
    expect(commentsRes.body.data).toHaveLength(1);
    expect(commentsRes.body.data[0]).toMatchObject({
      content: 'Spam link quảng cáo',
      storySlug: 'truyen-binh-luan',
      chapterNumber: 3,
      user: {
        displayName: 'Độc Giả',
        role: 'USER',
      },
    });
    expect(commentsRes.body.meta).toMatchObject({
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    });
  });
});
