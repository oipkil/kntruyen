import bcrypt from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import { signToken } from '../lib/jwt.js';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type { AuthResponseDto, AuthUserDto, UserRole } from '../types/api.js';

const BCRYPT_SALT_ROUNDS = 10;

export interface RegisterInput {
  email: string;
  password: string;
  displayName?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthServiceDeps {
  prisma?: PrismaClient;
  now?: () => number;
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
  notificationsSeenAt?: Date | null;
}): AuthUserDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    notificationsSeenAt: user.notificationsSeenAt ? user.notificationsSeenAt.toISOString() : null,
  };
}

export function createAuthService(deps?: AuthServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;
  const now = deps?.now ?? (() => Date.now());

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
     * BR-001, BR-002, EX-007: Authenticate with email + password and return 7-day JWT.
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
          notificationsSeenAt: true,
        },
      });

      if (!user) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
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
