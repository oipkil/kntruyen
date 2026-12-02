import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { MulterError } from 'multer';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { signToken, verifyToken } from '../src/lib/jwt.js';
import {
  buildSearchText,
  naturalSort,
  normalizeVietnamese,
  slugify,
} from '../src/lib/text.js';
import { optionalAuth, requireAdmin, requireAuth } from '../src/middlewares/auth.js';
import { AppError, errorHandler } from '../src/middlewares/errorHandler.js';
import { createAuthRateLimiter } from '../src/middlewares/rateLimiters.js';

describe('lib/text (BR-005, BR-010)', () => {
  it('normalizes Vietnamese diacritics and đ/Đ correctly (TC-003)', () => {
    expect(normalizeVietnamese('  Độc Bộ   Tiêu Dao  ')).toBe('doc bo tieu dao');
    expect(normalizeVietnamese('Mặc Hương Đồng Khứu')).toBe('mac huong dong khuu');
  });

  it('generates URL-safe slugs', () => {
    expect(slugify('Độc Bộ Tiêu Dao')).toBe('doc-bo-tieu-dao');
    expect(slugify('  Tiên Nghịch: Phần 2! ')).toBe('tien-nghich-phan-2');
  });

  it('builds normalized searchText from title, altTitle and author', () => {
    expect(buildSearchText('Độc Bộ Tiêu Dao', 'Du Bu Xiao Yao', 'Mặc Hương')).toBe(
      'doc bo tieu dao du bu xiao yao mac huong',
    );
    expect(buildSearchText('Đấu Phá Thương Khung', null, undefined)).toBe(
      'dau pha thuong khung',
    );
  });

  it('sorts filenames naturally without mutating input (TC-031)', () => {
    const input = ['10.png', '2.png', '1.png'];
    const sorted = naturalSort(input);
    expect(sorted).toEqual(['1.png', '2.png', '10.png']);
    expect(input).toEqual(['10.png', '2.png', '1.png']);

    expect(naturalSort(['page_10.jpg', 'Page_2.jpg', 'page_1.jpg'])).toEqual([
      'page_1.jpg',
      'Page_2.jpg',
      'page_10.jpg',
    ]);
  });
});

describe('lib/jwt (BR-002)', () => {
  it('signs and verifies a valid token payload', () => {
    const token = signToken({
      sub: 'user-123',
      role: 'ADMIN',
      email: 'admin@wedtruyen.local',
    });
    const decoded = verifyToken(token);
    expect(decoded).toEqual({
      sub: 'user-123',
      role: 'ADMIN',
      email: 'admin@wedtruyen.local',
    });
  });

  it('rejects invalid or tampered tokens', () => {
    expect(() => verifyToken('invalid.jwt.token')).toThrow();
  });
});

describe('middlewares/auth & errorHandler & rateLimiters (BR-003, EX-008, EX-009, EX-011)', () => {
  const userToken = signToken({
    sub: 'user-1',
    role: 'USER',
    email: 'reader@test.com',
  });
  const adminToken = signToken({
    sub: 'admin-1',
    role: 'ADMIN',
    email: 'admin@wedtruyen.local',
  });

  function buildTestRouterApp() {
    const app = express();
    app.use(express.json());

    app.get('/optional', optionalAuth, (req, res) => {
      res.json({ user: req.user ?? null });
    });

    app.get('/protected', requireAuth, (req, res) => {
      res.json({ user: req.user });
    });

    app.get('/admin-only', requireAuth, requireAdmin, (req, res) => {
      res.json({ user: req.user });
    });

    app.get('/zod-error', (_req, _res, next) => {
      const schema = z.object({ limit: z.number().max(50) });
      try {
        schema.parse({ limit: 999 });
      } catch (err) {
        next(err);
      }
    });

    app.get('/multer-size-error', (_req, _res, next) => {
      next(new MulterError('LIMIT_FILE_SIZE'));
    });

    app.get('/multer-count-error', (_req, _res, next) => {
      next(new MulterError('LIMIT_FILE_COUNT'));
    });

    app.get('/app-error', (_req, _res, next) => {
      next(new AppError(409, 'EMAIL_ALREADY_EXISTS', 'Email đã tồn tại'));
    });

    const limiter = createAuthRateLimiter({ windowMs: 60_000, limit: 2 });
    app.post('/limited', limiter, (_req, res) => {
      res.json({ ok: true });
    });

    app.use(errorHandler);
    return app;
  }

  it('handles optionalAuth for both guest and logged-in user', async () => {
    const app = buildTestRouterApp();

    const guestRes = await request(app).get('/optional');
    expect(guestRes.status).toBe(200);
    expect(guestRes.body).toEqual({ user: null });

    const userRes = await request(app)
      .get('/optional')
      .set('Authorization', `Bearer ${userToken}`);
    expect(userRes.status).toBe(200);
    expect(userRes.body.user.sub).toBe('user-1');
  });

  it('blocks unauthenticated requests with 401 UNAUTHORIZED (EX-009)', async () => {
    const app = buildTestRouterApp();
    const res = await request(app).get('/protected');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('blocks USER role from admin endpoints with 403 FORBIDDEN and allows ADMIN (BR-003, EX-011)', async () => {
    const app = buildTestRouterApp();

    const userRes = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${userToken}`);
    expect(userRes.status).toBe(403);
    expect(userRes.body.error.code).toBe('FORBIDDEN');

    const adminRes = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.user.role).toBe('ADMIN');
  });

  it('formats AppError, ZodError, and MulterError consistently', async () => {
    const app = buildTestRouterApp();

    const appErr = await request(app).get('/app-error');
    expect(appErr.status).toBe(409);
    expect(appErr.body).toEqual({
      error: { code: 'EMAIL_ALREADY_EXISTS', message: 'Email đã tồn tại' },
    });

    const zodErr = await request(app).get('/zod-error');
    expect(zodErr.status).toBe(400);
    expect(zodErr.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(zodErr.body.error.details)).toBe(true);

    const sizeErr = await request(app).get('/multer-size-error');
    expect(sizeErr.status).toBe(413);
    expect(sizeErr.body.error.code).toBe('PAYLOAD_TOO_LARGE');

    const countErr = await request(app).get('/multer-count-error');
    expect(countErr.status).toBe(400);
    expect(countErr.body.error.code).toBe('TOO_MANY_FILES');
  });

  it('enforces auth rate limiting with 429 TOO_MANY_REQUESTS (EX-008)', async () => {
    const app = buildTestRouterApp();

    expect((await request(app).post('/limited')).status).toBe(200);
    expect((await request(app).post('/limited')).status).toBe(200);

    const third = await request(app).post('/limited');
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});

describe('app static /uploads configuration', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wedtruyen-app-static-'));
    await fs.writeFile(path.join(tempDir, 'sample.txt'), 'hello');
    await fs.writeFile(path.join(tempDir, '.secret'), 'top-secret');
  });

  afterAll(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('serves /uploads with immutable Cache-Control and denies dotfiles', async () => {
    const app = createApp({ uploadDir: tempDir });

    const okRes = await request(app).get('/uploads/sample.txt');
    expect(okRes.status).toBe(200);
    expect(okRes.headers['cache-control']).toBe('public, max-age=31536000, immutable');

    const dotRes = await request(app).get('/uploads/.secret');
    expect([403, 404]).toContain(dotRes.status);
    expect(dotRes.text).not.toContain('top-secret');
  });
});
