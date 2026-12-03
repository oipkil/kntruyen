import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import { signToken } from '../lib/jwt.js';
import { createMailer, type MailerService } from '../lib/mailer.js';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type { AuthResponseDto, AuthUserDto, UserRole } from '../types/api.js';

const BCRYPT_SALT_ROUNDS = 10;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes (BR-046)
const FORGOT_PASSWORD_GENERIC_MESSAGE =
  'Nếu email tồn tại trong hệ thống, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu.';

export interface RegisterInput {
  email: string;
  password: string;
  displayName?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

export interface GoogleTokenPayload {
  sub: string;
  email: string;
  email_verified: boolean | string;
  name?: string;
  picture?: string;
  aud?: string;
}

export type GoogleIdTokenVerifier = (idToken: string) => Promise<GoogleTokenPayload>;

export interface AuthServiceDeps {
  prisma?: PrismaClient;
  now?: () => number;
  mailer?: MailerService;
  googleTokenVerifier?: GoogleIdTokenVerifier;
  googleClientId?: string;
  frontendBaseUrl?: string;
}

interface V4bUserRecord {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  passwordHash?: string | null;
  googleId?: string | null;
  avatarUrl?: string | null;
  notificationsSeenAt?: Date | null;
}

interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

interface V4bAuthTxClient {
  user: {
    findUnique(args: {
      where: { id?: string; email?: string; googleId?: string };
      select?: Record<string, boolean>;
    }): Promise<V4bUserRecord | null>;
    create(args: {
      data: {
        email: string;
        passwordHash: string | null;
        displayName: string;
        role: UserRole;
        googleId?: string | null;
        avatarUrl?: string | null;
      };
      select?: Record<string, boolean>;
    }): Promise<V4bUserRecord>;
    update(args: {
      where: { id: string };
      data: {
        passwordHash?: string | null;
        googleId?: string | null;
        avatarUrl?: string | null;
        notificationsSeenAt?: Date | null;
      };
      select?: Record<string, boolean>;
    }): Promise<V4bUserRecord>;
  };
  passwordResetToken: {
    create(args: {
      data: {
        userId: string;
        tokenHash: string;
        expiresAt: Date;
      };
    }): Promise<PasswordResetTokenRecord>;
    findUnique(args: {
      where: { tokenHash: string };
    }): Promise<PasswordResetTokenRecord | null>;
    updateMany(args: {
      where: { id: string; usedAt: null };
      data: { usedAt: Date };
    }): Promise<{ count: number }>;
  };
}

interface V4bAuthDbClient extends V4bAuthTxClient {
  $transaction<T>(fn: (tx: V4bAuthTxClient) => Promise<T>): Promise<T>;
}

function deriveDefaultDisplayName(normalizedEmail: string): string {
  const localPart = normalizedEmail.split('@')[0]?.trim() ?? '';
  if (localPart.length < 2) {
    return 'DocGia';
  }
  return localPart.slice(0, 50);
}

function toAuthUserDto(user: {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  avatarUrl?: string | null;
  notificationsSeenAt?: Date | null;
}): AuthUserDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    ...(user.avatarUrl !== undefined ? { avatarUrl: user.avatarUrl } : {}),
    notificationsSeenAt: user.notificationsSeenAt ? user.notificationsSeenAt.toISOString() : null,
  };
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function resolveFrontendBaseUrl(overrideUrl?: string): string {
  const raw = overrideUrl ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  const firstOrigin = raw.split(',')[0]?.trim() || 'http://localhost:5173';
  return firstOrigin.replace(/\/+$/, '');
}

export async function verifyGoogleIdTokenViaApi(idToken: string): Promise<GoogleTokenPayload> {
  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Token Google không hợp lệ hoặc đã hết hạn.');
  }
  const data = (await response.json()) as Partial<GoogleTokenPayload>;
  if (!data || typeof data.sub !== 'string' || typeof data.email !== 'string') {
    throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Dữ liệu xác thực từ Google không hợp lệ.');
  }
  return {
    sub: data.sub,
    email: data.email,
    email_verified: data.email_verified ?? false,
    name: typeof data.name === 'string' ? data.name : undefined,
    picture: typeof data.picture === 'string' ? data.picture : undefined,
    aud: typeof data.aud === 'string' ? data.aud : undefined,
  };
}

export function createAuthService(deps?: AuthServiceDeps) {
  const db = (deps?.prisma ?? defaultPrisma) as unknown as V4bAuthDbClient;
  const now = deps?.now ?? (() => Date.now());
  const mailer = deps?.mailer ?? createMailer();
  const googleTokenVerifier = deps?.googleTokenVerifier ?? verifyGoogleIdTokenViaApi;

  return {
    /**
     * BR-001, BR-002, EX-006: Register a new USER account and return 7-day JWT.
     */
    async register(input: RegisterInput): Promise<AuthResponseDto> {
      const normalizedEmail = input.email.trim().toLowerCase();
      const existing = await db.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });

      if (existing) {
        throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'Email này đã được sử dụng.');
      }

      const displayName =
        input.displayName && input.displayName.trim().length > 0
          ? input.displayName.trim()
          : deriveDefaultDisplayName(normalizedEmail);

      const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

      const user = await db.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          displayName,
          role: 'USER',
        },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          avatarUrl: true,
          notificationsSeenAt: true,
        },
      });

      const userDto = toAuthUserDto(user);
      const token = signToken({
        sub: userDto.id,
        role: userDto.role,
        email: userDto.email,
      });

      return { token, user: userDto };
    },

    /**
     * BR-001, BR-002, BR-045, EX-007: Authenticate with email + password and return 7-day JWT.
     */
    async login(input: LoginInput): Promise<AuthResponseDto> {
      const normalizedEmail = input.email.trim().toLowerCase();
      const user = await db.user.findUnique({
        where: { email: normalizedEmail },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          passwordHash: true,
          avatarUrl: true,
          notificationsSeenAt: true,
        },
      });

      if (!user) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
      }

      // BR-045: Accounts created via Google have passwordHash = null until reset
      if (!user.passwordHash) {
        throw new AppError(
          401,
          'INVALID_CREDENTIALS',
          'Tài khoản này được đăng ký bằng Google. Vui lòng đăng nhập bằng Google hoặc dùng Quên mật khẩu để tạo mật khẩu mới.',
        );
      }

      const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
      if (!isPasswordValid) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
      }

      const userDto = toAuthUserDto(user);
      const token = signToken({
        sub: userDto.id,
        role: userDto.role,
        email: userDto.email,
      });

      return { token, user: userDto };
    },

    /**
     * UC-27 / BR-045: Verify Google idToken, create or link user, return 7-day JWT.
     */
    async loginWithGoogle(idToken: string): Promise<AuthResponseDto> {
      let payload: GoogleTokenPayload;
      try {
        payload = await googleTokenVerifier(idToken);
      } catch (err) {
        if (err instanceof AppError) {
          throw err;
        }
        throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Token Google không hợp lệ hoặc đã hết hạn.');
      }

      const isEmailVerified = payload.email_verified === true || payload.email_verified === 'true';
      if (!isEmailVerified) {
        throw new AppError(
          401,
          'GOOGLE_EMAIL_UNVERIFIED',
          'Email tài khoản Google chưa được xác minh.',
        );
      }

      const expectedClientId = (deps?.googleClientId ?? process.env.GOOGLE_CLIENT_ID ?? '').trim();
      if (expectedClientId.length > 0 && payload.aud !== expectedClientId) {
        throw new AppError(
          401,
          'INVALID_GOOGLE_TOKEN',
          'Token Google không khớp với cấu hình ứng dụng.',
        );
      }

      const googleId = payload.sub.trim();
      const normalizedEmail = payload.email.trim().toLowerCase();
      if (!googleId || !normalizedEmail) {
        throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Thiếu thông tin định danh từ Google.');
      }

      const incomingAvatarUrl =
        payload.picture && payload.picture.trim().length > 0
          ? payload.picture.trim().slice(0, 500)
          : null;

      let user = await db.user.findUnique({
        where: { googleId },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          googleId: true,
          avatarUrl: true,
          notificationsSeenAt: true,
        },
      });

      if (!user) {
        user = await db.user.findUnique({
          where: { email: normalizedEmail },
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            googleId: true,
            avatarUrl: true,
            notificationsSeenAt: true,
          },
        });
      }

      if (user) {
        const needsGoogleLink = !user.googleId;
        const needsAvatarUpdate = !user.avatarUrl && Boolean(incomingAvatarUrl);
        if (needsGoogleLink || needsAvatarUpdate) {
          user = await db.user.update({
            where: { id: user.id },
            data: {
              ...(needsGoogleLink ? { googleId } : {}),
              ...(needsAvatarUpdate ? { avatarUrl: incomingAvatarUrl } : {}),
            },
            select: {
              id: true,
              email: true,
              displayName: true,
              role: true,
              googleId: true,
              avatarUrl: true,
              notificationsSeenAt: true,
            },
          });
        }
      } else {
        const rawName = payload.name?.trim() ?? '';
        const displayName =
          rawName.length >= 2 ? rawName.slice(0, 50) : deriveDefaultDisplayName(normalizedEmail);

        user = await db.user.create({
          data: {
            email: normalizedEmail,
            passwordHash: null,
            googleId,
            avatarUrl: incomingAvatarUrl,
            displayName,
            role: 'USER',
          },
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            googleId: true,
            avatarUrl: true,
            notificationsSeenAt: true,
          },
        });
      }

      const userDto = toAuthUserDto(user);
      const token = signToken({
        sub: userDto.id,
        role: userDto.role,
        email: userDto.email,
      });

      return { token, user: userDto };
    },

    /**
     * UC-28 / BR-046: Generate 32-byte reset token (stored as SHA-256 hash, 15m TTL) and send email.
     * Always returns a generic success message regardless of whether the email exists.
     */
    async forgotPassword(email: string): Promise<{ message: string }> {
      const normalizedEmail = email.trim().toLowerCase();
      const user = await db.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true, email: true },
      });

      if (!user) {
        return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashResetToken(rawToken);
      const expiresAt = new Date(now() + RESET_TOKEN_TTL_MS);

      await db.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      const baseUrl = resolveFrontendBaseUrl(deps?.frontendBaseUrl);
      const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;
      await mailer.sendPasswordResetEmail(user.email, resetUrl);

      return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
    },

    /**
     * UC-28 / BR-046: Validate one-time reset token, update passwordHash and mark token used in a transaction.
     */
    async resetPassword(input: ResetPasswordInput): Promise<{ message: string }> {
      const tokenHash = hashResetToken(input.token.trim());
      const currentMs = now();

      const record = await db.passwordResetToken.findUnique({
        where: { tokenHash },
      });

      if (!record || record.usedAt !== null || record.expiresAt.getTime() <= currentMs) {
        throw new AppError(
          400,
          'INVALID_RESET_TOKEN',
          'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
        );
      }

      const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_SALT_ROUNDS);
      const usedAt = new Date(currentMs);

      await db.$transaction(async (tx) => {
        const updatedToken = await tx.passwordResetToken.updateMany({
          where: { id: record.id, usedAt: null },
          data: { usedAt },
        });
        if (updatedToken.count !== 1) {
          throw new AppError(
            400,
            'INVALID_RESET_TOKEN',
            'Liên kết đặt lại mật khẩu đã được sử dụng.',
          );
        }

        await tx.user.update({
          where: { id: record.userId },
          data: { passwordHash },
          select: { id: true },
        });
      });

      return { message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.' };
    },

    /**
     * EX-009: Fetch current authenticated user profile.
     */
    async getMe(userId: string): Promise<AuthUserDto> {
      const user = await db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          avatarUrl: true,
          notificationsSeenAt: true,
        },
      });

      if (!user) {
        throw new AppError(
          401,
          'UNAUTHORIZED',
          'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
        );
      }

      return toAuthUserDto(user);
    },

    /**
     * BR-036: Mark all chapter update notifications as seen for the authenticated user.
     */
    async markNotificationsSeen(userId: string): Promise<{ seenAt: string }> {
      const seenAt = new Date(now());
      await db.user.update({
        where: { id: userId },
        data: { notificationsSeenAt: seenAt },
        select: { id: true },
      });
      return { seenAt: seenAt.toISOString() };
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
