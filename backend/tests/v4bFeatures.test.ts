import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { processCoverImage } from '../src/lib/imageProcessor.js';
import { signToken } from '../src/lib/jwt.js';
import { createMailer, type MailerService } from '../src/lib/mailer.js';
import { createStorageService, type S3ClientLike } from '../src/lib/storage.js';
import { createAuthRateLimiter } from '../src/middlewares/rateLimiters.js';
import type { GoogleTokenPayload } from '../src/services/authService.js';
import type { UserRole } from '../src/types/api.js';

interface MockUser {
  id: string;
  email: string;
  passwordHash: string | null;
  googleId: string | null;
  avatarUrl: string | null;
  displayName: string;
  role: UserRole;
  notificationsSeenAt: Date | null;
  createdAt: Date;
}

interface MockResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

interface MockDonation {
  id: string;
  userId: string | null;
  donorName: string;
  amount: number;
  message: string | null;
  provider: string;
  externalTxId: string;
  createdAt: Date;
}

interface MockV4bStore {
  users: MockUser[];
  passwordResetTokens: MockResetToken[];
  donations: MockDonation[];
}

function createV4bMockPrisma(initial?: Partial<MockV4bStore>, nowFn: () => number = () => Date.now()) {
  const store: MockV4bStore = {
    users: initial?.users ? [...initial.users] : [],
    passwordResetTokens: initial?.passwordResetTokens ? [...initial.passwordResetTokens] : [],
    donations: initial?.donations ? [...initial.donations] : [],
  };

  const client = {
    user: {
      findUnique: async (args: { where: { id?: string; email?: string; googleId?: string } }) => {
        if (args.where.id) {
          return store.users.find((u) => u.id === args.where.id) ?? null;
        }
        if (args.where.email) {
          return store.users.find((u) => u.email === args.where.email) ?? null;
        }
        if (args.where.googleId) {
          return store.users.find((u) => u.googleId === args.where.googleId) ?? null;
        }
        return null;
      },
      create: async (args: {
        data: {
          email: string;
          passwordHash: string | null;
          googleId?: string | null;
          avatarUrl?: string | null;
          displayName: string;
          role: UserRole;
        };
      }) => {
        const created: MockUser = {
          id: crypto.randomUUID(),
          email: args.data.email,
          passwordHash: args.data.passwordHash,
          googleId: args.data.googleId ?? null,
          avatarUrl: args.data.avatarUrl ?? null,
          displayName: args.data.displayName,
          role: args.data.role,
          notificationsSeenAt: null,
          createdAt: new Date(nowFn()),
        };
        store.users.push(created);
        return created;
      },
      update: async (args: {
        where: { id: string };
        data: Partial<Pick<MockUser, 'passwordHash' | 'googleId' | 'avatarUrl' | 'notificationsSeenAt'>>;
      }) => {
        const user = store.users.find((u) => u.id === args.where.id);
        if (!user) {
          throw new Error('User not found');
        }
        if (args.data.passwordHash !== undefined) {
          user.passwordHash = args.data.passwordHash;
        }
        if (args.data.googleId !== undefined) {
          user.googleId = args.data.googleId;
        }
        if (args.data.avatarUrl !== undefined) {
          user.avatarUrl = args.data.avatarUrl;
        }
        if (args.data.notificationsSeenAt !== undefined) {
          user.notificationsSeenAt = args.data.notificationsSeenAt;
        }
        return user;
      },
    },
    passwordResetToken: {
      create: async (args: {
        data: { userId: string; tokenHash: string; expiresAt: Date };
      }) => {
        const created: MockResetToken = {
          id: crypto.randomUUID(),
          userId: args.data.userId,
          tokenHash: args.data.tokenHash,
          expiresAt: args.data.expiresAt,
          usedAt: null,
          createdAt: new Date(nowFn()),
        };
        store.passwordResetTokens.push(created);
        return created;
      },
      findUnique: async (args: { where: { tokenHash: string } }) => {
        return store.passwordResetTokens.find((t) => t.tokenHash === args.where.tokenHash) ?? null;
      },
      updateMany: async (args: { where: { id: string; usedAt: null }; data: { usedAt: Date } }) => {
        const token = store.passwordResetTokens.find(
          (t) => t.id === args.where.id && t.usedAt === null,
        );
        if (!token) {
          return { count: 0 };
        }
        token.usedAt = args.data.usedAt;
        return { count: 1 };
      },
    },
    donation: {
      findUnique: async (args: { where: { externalTxId: string } }) => {
        return store.donations.find((d) => d.externalTxId === args.where.externalTxId) ?? null;
      },
      create: async (args: {
        data: {
          userId?: string | null;
          donorName: string;
          amount: number;
          message?: string | null;
          provider: string;
          externalTxId: string;
        };
      }) => {
        if (store.donations.some((d) => d.externalTxId === args.data.externalTxId)) {
          const err = new Error('Unique constraint failed') as Error & { code: string };
          err.code = 'P2002';
          throw err;
        }
        const created: MockDonation = {
          id: crypto.randomUUID(),
          userId: args.data.userId ?? null,
          donorName: args.data.donorName,
          amount: args.data.amount,
          message: args.data.message ?? null,
          provider: args.data.provider,
          externalTxId: args.data.externalTxId,
          createdAt: new Date(nowFn()),
        };
        store.donations.push(created);
        return created;
      },
      count: async () => store.donations.length,
      findMany: async (args?: {
        where?: { amount?: { gt: number } };
        orderBy?: { createdAt: 'desc' | 'asc' };
        skip?: number;
        take?: number;
      }) => {
        let items = [...store.donations];
        if (args?.where?.amount?.gt !== undefined) {
          const minVal = args.where.amount.gt;
          items = items.filter((d) => d.amount > minVal);
        }
        if (args?.orderBy?.createdAt === 'desc') {
          items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        } else if (args?.orderBy?.createdAt === 'asc') {
          items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        }
        const skip = args?.skip ?? 0;
        const take = args?.take ?? items.length;
        return items.slice(skip, skip + take);
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      return fn(client);
    },
  };

  return {
    prisma: client as unknown as PrismaClient,
    store,
  };
}

describe('V4B Features (UC-27..UC-30 / TC-060..TC-064)', () => {
  let tempDir: string | null = null;

  afterEach(async () => {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  // ---------------------------------------------------------------------------
  // TC-060: Google OAuth (UC-27 / BR-045)
  // ---------------------------------------------------------------------------
  describe('TC-060: Google OAuth (POST /api/auth/google)', () => {
    it('creates a new Google user, blocks password login, links existing email, and rejects unverified/wrong aud tokens', async () => {
      const existingPasswordHash = await bcrypt.hash('OldPass123', 10);
      const existingUserId = '11111111-1111-4111-8111-111111111110';
      const { prisma, store } = createV4bMockPrisma({
        users: [
          {
            id: existingUserId,
            email: 'existing@example.com',
            passwordHash: existingPasswordHash,
            googleId: null,
            avatarUrl: null,
            displayName: 'Existing Reader',
            role: 'USER',
            notificationsSeenAt: null,
            createdAt: new Date('2026-01-01T00:00:00Z'),
          },
        ],
      });

      const tokenMap: Record<string, GoogleTokenPayload> = {
        'valid-new-user-token': {
          sub: 'google-sub-new-001',
          email: 'newgoogle@example.com',
          email_verified: true,
          name: 'Google Reader',
          picture: 'https://lh3.googleusercontent.com/avatar1.png',
          aud: 'test-google-client-id',
        },
        'valid-existing-email-token': {
          sub: 'google-sub-existing-002',
          email: 'existing@example.com',
          email_verified: 'true',
          name: 'Existing Linked',
          picture: 'https://lh3.googleusercontent.com/avatar2.png',
          aud: 'test-google-client-id',
        },
        'unverified-email-token': {
          sub: 'google-sub-unverified',
          email: 'unverified@example.com',
          email_verified: false,
          aud: 'test-google-client-id',
        },
        'wrong-aud-token': {
          sub: 'google-sub-wrong-aud',
          email: 'wrongaud@example.com',
          email_verified: true,
          aud: 'other-client-id',
        },
      };

      const app = createApp({
        prismaClient: prisma,
        authRateLimiter: createAuthRateLimiter({ max: 100 }),
        googleClientId: 'test-google-client-id',
        googleTokenVerifier: async (idToken) => {
          const payload = tokenMap[idToken];
          if (!payload) {
            throw new Error('Invalid token');
          }
          return payload;
        },
      });

      // 1. Create new user via Google OAuth
      const createRes = await request(app)
        .post('/api/auth/google')
        .send({ idToken: 'valid-new-user-token' });

      expect(createRes.status).toBe(200);
      expect(createRes.body.data.token).toBeTruthy();
      expect(createRes.body.data.user.email).toBe('newgoogle@example.com');
      expect(createRes.body.data.user.displayName).toBe('Google Reader');
      expect(createRes.body.data.user.avatarUrl).toBe('https://lh3.googleusercontent.com/avatar1.png');

      const createdRecord = store.users.find((u) => u.email === 'newgoogle@example.com');
      expect(createdRecord?.passwordHash).toBeNull();
      expect(createdRecord?.googleId).toBe('google-sub-new-001');

      // 2. Password login on Google-only account returns 401 INVALID_CREDENTIALS (BR-045)
      const pwLoginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'newgoogle@example.com', password: 'AnyPassword123' });

      expect(pwLoginRes.status).toBe(401);
      expect(pwLoginRes.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(pwLoginRes.body.error.message).toContain('Google');

      // 3. Link existing email account without duplicating user
      const linkRes = await request(app)
        .post('/api/auth/google')
        .send({ idToken: 'valid-existing-email-token' });

      expect(linkRes.status).toBe(200);
      expect(linkRes.body.data.user.id).toBe(existingUserId);
      expect(store.users).toHaveLength(2);
      const linkedRecord = store.users.find((u) => u.id === existingUserId);
      expect(linkedRecord?.googleId).toBe('google-sub-existing-002');
      expect(linkedRecord?.avatarUrl).toBe('https://lh3.googleusercontent.com/avatar2.png');

      // 4. Reject unverified email (401)
      const unverifiedRes = await request(app)
        .post('/api/auth/google')
        .send({ idToken: 'unverified-email-token' });

      expect(unverifiedRes.status).toBe(401);
      expect(unverifiedRes.body.error.code).toBe('GOOGLE_EMAIL_UNVERIFIED');

      // 5. Reject wrong aud (401)
      const wrongAudRes = await request(app)
        .post('/api/auth/google')
        .send({ idToken: 'wrong-aud-token' });

      expect(wrongAudRes.status).toBe(401);
      expect(wrongAudRes.body.error.code).toBe('INVALID_GOOGLE_TOKEN');
    });
  });

  // ---------------------------------------------------------------------------
  // TC-061: Forgot & Reset Password (UC-28 / BR-046)
  // ---------------------------------------------------------------------------
  describe('TC-061: Forgot & Reset Password (POST /api/auth/forgot-password & /reset-password)', () => {
    it('creates hashed reset token, sends email, resets password once, and rejects reuse or expired tokens', async () => {
      let currentMs = new Date('2026-06-01T10:00:00Z').getTime();
      const { prisma, store } = createV4bMockPrisma(
        {
          users: [
            {
              id: '22222222-2222-4222-8222-222222222201',
              email: 'reader@example.com',
              passwordHash: null,
              googleId: 'google-sub-reset',
              avatarUrl: null,
              displayName: 'Reset User',
              role: 'USER',
              notificationsSeenAt: null,
              createdAt: new Date(currentMs),
            },
          ],
        },
        () => currentMs,
      );

      const sentEmails: Array<{ to: string; resetUrl: string }> = [];
      const mockMailer: MailerService = {
        isConfigured: true,
        sendMail: vi.fn(async () => ({ sent: true, mode: 'smtp' as const })),
        sendPasswordResetEmail: vi.fn(async (to: string, resetUrl: string) => {
          sentEmails.push({ to, resetUrl });
          return { sent: true, mode: 'smtp' as const, messageId: 'mock-msg-1' };
        }),
      };

      const app = createApp({
        prismaClient: prisma,
        authRateLimiter: createAuthRateLimiter({ max: 100 }),
        mailer: mockMailer,
        now: () => currentMs,
      });

      // 1. Unknown email still returns 200 generic message and does not send email (BR-046)
      const unknownRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'nobody@example.com' });

      expect(unknownRes.status).toBe(200);
      expect(sentEmails).toHaveLength(0);

      // 2. Known email creates hashed token and sends reset link
      const forgotRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'reader@example.com' });

      expect(forgotRes.status).toBe(200);
      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0]!.to).toBe('reader@example.com');

      const resetUrl = new URL(sentEmails[0]!.resetUrl);
      const rawToken = resetUrl.searchParams.get('token');
      expect(rawToken).toBeTruthy();
      expect(rawToken!.length).toBe(64); // 32-byte hex

      expect(store.passwordResetTokens).toHaveLength(1);
      const storedToken = store.passwordResetTokens[0]!;
      expect(storedToken.tokenHash).not.toBe(rawToken);
      expect(storedToken.tokenHash).toBe(
        crypto.createHash('sha256').update(rawToken!).digest('hex'),
      );
      expect(storedToken.expiresAt.getTime()).toBe(currentMs + 15 * 60 * 1000);

      // 3. Reset password succeeds and allows login with new password
      const resetRes = await request(app)
        .post('/api/auth/reset-password')
        .send({ token: rawToken, newPassword: 'NewSecurePassword123' });

      expect(resetRes.status).toBe(200);
      expect(storedToken.usedAt).not.toBeNull();

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'reader@example.com', password: 'NewSecurePassword123' });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.data.token).toBeTruthy();

      // 4. Reusing token fails with 400
      const reuseRes = await request(app)
        .post('/api/auth/reset-password')
        .send({ token: rawToken, newPassword: 'AnotherPassword123' });

      expect(reuseRes.status).toBe(400);
      expect(reuseRes.body.error.code).toBe('INVALID_RESET_TOKEN');

      // 5. Expired token fails with 400
      await request(app).post('/api/auth/forgot-password').send({ email: 'reader@example.com' });
      const secondToken = new URL(sentEmails[1]!.resetUrl).searchParams.get('token')!;
      currentMs += 16 * 60 * 1000; // advance past 15-minute TTL

      const expiredRes = await request(app)
        .post('/api/auth/reset-password')
        .send({ token: secondToken, newPassword: 'ExpiredTestPassword' });

      expect(expiredRes.status).toBe(400);
      expect(expiredRes.body.error.code).toBe('INVALID_RESET_TOKEN');
    });

    it('falls back safely without crashing when SMTP env vars are missing', async () => {
      const logs: string[] = [];
      const fallbackMailer = createMailer({
        env: {},
        logger: (msg) => logs.push(msg),
      });

      expect(fallbackMailer.isConfigured).toBe(false);
      const result = await fallbackMailer.sendPasswordResetEmail(
        'test@example.com',
        'http://localhost:5173/reset-password?token=super-secret-token',
      );

      expect(result).toEqual({ sent: false, mode: 'fallback' });
      expect(logs).toHaveLength(1);
      expect(logs[0]).not.toContain('super-secret-token');
    });
  });

  // ---------------------------------------------------------------------------
  // TC-062: Cloudflare R2 + Local Fallback Storage (UC-29 / BR-047)
  // ---------------------------------------------------------------------------
  describe('TC-062: Storage R2 + Local Fallback (lib/storage.ts & imageProcessor.ts)', () => {
    it('falls back to local disk when R2 env vars are incomplete', async () => {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wedtruyen-v4b-storage-'));
      const storage = createStorageService({
        uploadDir: tempDir,
        env: { R2_ACCOUNT_ID: 'only-partial' },
      });

      expect(storage.mode).toBe('local');
      const url = await storage.uploadBuffer({
        key: 'covers/test-local.webp',
        buffer: Buffer.from('local-webp-data'),
        contentType: 'image/webp',
      });

      expect(url).toBe('/uploads/covers/test-local.webp');
      const written = await fs.readFile(path.join(tempDir, 'covers', 'test-local.webp'));
      expect(written.toString()).toBe('local-webp-data');

      await storage.deleteByUrls([url]);
      await expect(fs.access(path.join(tempDir, 'covers', 'test-local.webp'))).rejects.toThrow();
    });

    it('uploads and deletes via S3Client when all 5 R2 env vars are present', async () => {
      const sentCommands: Array<PutObjectCommand | DeleteObjectCommand> = [];
      const mockS3Client: S3ClientLike = {
        send: vi.fn(async (cmd: PutObjectCommand | DeleteObjectCommand) => {
          sentCommands.push(cmd);
          return {};
        }),
      };

      const storage = createStorageService({
        env: {
          R2_ACCOUNT_ID: 'acc-123',
          R2_ACCESS_KEY_ID: 'key-123',
          R2_SECRET_ACCESS_KEY: 'secret-123',
          R2_BUCKET_NAME: 'wedtruyen-bucket',
          R2_PUBLIC_URL: 'https://cdn.wedtruyen.example/',
        },
        s3Client: mockS3Client,
      });

      expect(storage.mode).toBe('r2');

      const samplePng = await sharp({
        create: { width: 400, height: 600, channels: 3, background: { r: 20, g: 40, b: 80 } },
      })
        .png()
        .toBuffer();

      const processed = await processCoverImage(samplePng, { storage });
      expect(processed.imageUrl).toMatch(
        /^https:\/\/cdn\.wedtruyen\.example\/covers\/[0-9a-f-]+\.webp$/,
      );
      expect(sentCommands).toHaveLength(1);
      expect(sentCommands[0]).toBeInstanceOf(PutObjectCommand);
      expect((sentCommands[0] as PutObjectCommand).input.Bucket).toBe('wedtruyen-bucket');
      expect((sentCommands[0] as PutObjectCommand).input.ContentType).toBe('image/webp');

      await storage.deleteByUrls([processed.imageUrl]);
      expect(sentCommands).toHaveLength(2);
      expect(sentCommands[1]).toBeInstanceOf(DeleteObjectCommand);
      expect((sentCommands[1] as DeleteObjectCommand).input.Bucket).toBe('wedtruyen-bucket');
      expect((sentCommands[1] as DeleteObjectCommand).input.Key).toMatch(/^covers\/[0-9a-f-]+\.webp$/);
    });
  });

  // ---------------------------------------------------------------------------
  // TC-063: Donate Webhook Auth & Idempotency (UC-30 / BR-048 / BR-049)
  // ---------------------------------------------------------------------------
  describe('TC-063: Donate Webhook (POST /api/webhooks/donate)', () => {
    it('returns 503 when webhook secret is not configured', async () => {
      const { prisma } = createV4bMockPrisma();
      const app = createApp({
        prismaClient: prisma,
        donateWebhookSecret: '',
      });

      const res = await request(app)
        .post('/api/webhooks/donate')
        .set('Authorization', 'Apikey any-secret')
        .send({ id: 'tx-1', transferAmount: 50000 });

      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('WEBHOOK_NOT_CONFIGURED');
    });

    it('rejects invalid secret (401), saves valid SePay payload, and handles duplicate externalTxId idempotently', async () => {
      const { prisma, store } = createV4bMockPrisma();
      const app = createApp({
        prismaClient: prisma,
        donateWebhookSecret: 'super-secret-donate-key',
      });

      // 1. Missing/wrong secret -> 401
      const unauthRes = await request(app)
        .post('/api/webhooks/donate')
        .set('Authorization', 'Apikey wrong-secret')
        .send({ referenceCode: 'SEPAY-001', transferAmount: 50000, content: 'Ung ho nhom dich' });

      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.error.code).toBe('INVALID_WEBHOOK_SECRET');

      // 2. Valid SePay webhook -> 200 & saved
      const okRes = await request(app)
        .post('/api/webhooks/donate')
        .set('Authorization', 'Apikey super-secret-donate-key')
        .send({
          referenceCode: 'SEPAY-001',
          transferType: 'in',
          transferAmount: 50000,
          content: 'Ung ho WedTruyen',
          senderName: 'Nguyen Van A',
        });

      expect(okRes.status).toBe(200);
      expect(okRes.body.data.received).toBe(true);
      expect(okRes.body.data.duplicate).toBe(false);
      expect(okRes.body.data.donation.externalTxId).toBe('SEPAY-001');
      expect(okRes.body.data.donation.amount).toBe(50000);
      expect(okRes.body.data.donation.donorName).toBe('Nguyen Van A');
      expect(store.donations).toHaveLength(1);

      // 3. Re-sending same externalTxId -> 200 duplicate: true, no duplicate row (BR-049)
      const dupRes = await request(app)
        .post('/api/webhooks/donate')
        .set('x-webhook-secret', 'super-secret-donate-key')
        .send({
          referenceCode: 'SEPAY-001',
          transferType: 'in',
          transferAmount: 50000,
          content: 'Ung ho WedTruyen',
          senderName: 'Nguyen Van A',
        });

      expect(dupRes.status).toBe(200);
      expect(dupRes.body.data.duplicate).toBe(true);
      expect(store.donations).toHaveLength(1);

      // 4. Outgoing transfer is ignored
      const outRes = await request(app)
        .post('/api/webhooks/donate')
        .set('secure-token', 'super-secret-donate-key')
        .send({
          referenceCode: 'SEPAY-OUT-002',
          transferType: 'out',
          transferAmount: 100000,
        });

      expect(outRes.status).toBe(200);
      expect(outRes.body.data.ignored).toBe(true);
      expect(store.donations).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------------------
  // TC-064: Donate Leaderboard & Admin Donations (UC-30 / BR-050)
  // ---------------------------------------------------------------------------
  describe('TC-064: Donate Leaderboard & Admin Donations', () => {
    it('returns top donors aggregated by total amount and recent donations, and supports admin manual donation', async () => {
      const { prisma } = createV4bMockPrisma({
        donations: [
          {
            id: 'd-1',
            userId: null,
            donorName: 'Minh Anh',
            amount: 50000,
            message: 'Chuc nhom dich khoe',
            provider: 'SEPAY',
            externalTxId: 'TX-1',
            createdAt: new Date('2026-06-01T08:00:00Z'),
          },
          {
            id: 'd-2',
            userId: null,
            donorName: 'Hoang Nam',
            amount: 120000,
            message: 'Ung ho chap moi',
            provider: 'CASSO',
            externalTxId: 'TX-2',
            createdAt: new Date('2026-06-01T09:00:00Z'),
          },
          {
            id: 'd-3',
            userId: null,
            donorName: 'Minh Anh',
            amount: 100000,
            message: 'Ung ho lan 2',
            provider: 'SEPAY',
            externalTxId: 'TX-3',
            createdAt: new Date('2026-06-01T10:00:00Z'),
          },
        ],
      });

      const app = createApp({ prismaClient: prisma });

      // 1. Public leaderboard
      const lbRes = await request(app).get('/api/donations/leaderboard');
      expect(lbRes.status).toBe(200);
      expect(lbRes.body.data.topDonors).toHaveLength(2);
      expect(lbRes.body.data.topDonors[0]).toMatchObject({
        donorName: 'Minh Anh',
        totalAmount: 150000,
        donationCount: 2,
      });
      expect(lbRes.body.data.topDonors[1]).toMatchObject({
        donorName: 'Hoang Nam',
        totalAmount: 120000,
        donationCount: 1,
      });
      expect(lbRes.body.data.recentDonations).toHaveLength(3);
      expect(lbRes.body.data.recentDonations[0].externalTxId).toBe('TX-3');

      // 2. Non-admin cannot access /api/admin/donations
      const userToken = signToken({
        sub: '33333333-3333-4333-8333-333333333301',
        email: 'user@example.com',
        role: 'USER',
      });
      const forbiddenRes = await request(app)
        .get('/api/admin/donations')
        .set('Authorization', `Bearer ${userToken}`);
      expect(forbiddenRes.status).toBe(403);

      // 3. Admin can list and record manual donation
      const adminToken = signToken({
        sub: '33333333-3333-4333-8333-333333333399',
        email: 'admin@example.com',
        role: 'ADMIN',
      });

      const createManualRes = await request(app)
        .post('/api/admin/donations')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          donorName: 'Tran Bao',
          amount: 200000,
          message: 'Ung ho truc tiep',
        });

      expect(createManualRes.status).toBe(201);
      expect(createManualRes.body.data.provider).toBe('MANUAL');
      expect(createManualRes.body.data.amount).toBe(200000);

      const listAdminRes = await request(app)
        .get('/api/admin/donations?page=1&limit=10')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(listAdminRes.status).toBe(200);
      expect(listAdminRes.body.meta.total).toBe(4);
      expect(listAdminRes.body.data).toHaveLength(4);
    });
  });
});
