import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type {
  AdminUserDto,
  AuthTokenPayload,
  AuthUserDto,
  PaginationMeta,
  UserRole,
} from '../types/api.js';

export interface AdminUserServiceDeps {
  prisma?: PrismaClient;
}

export interface AdminListUsersInput {
  q?: string;
  role?: UserRole;
  page: number;
  limit: number;
}

export type AssignableStaffRole = 'USER' | 'TRANSLATOR';

export function createAdminUserService(deps?: AdminUserServiceDeps) {
  const db = deps?.prisma ?? defaultPrisma;

  return {
    /**
     * UC-25, BR-042: List users with optional search (email/displayName) and role filter.
     */
    async listUsers(
      input: AdminListUsersInput,
    ): Promise<{ data: AdminUserDto[]; meta: PaginationMeta }> {
      const where: Prisma.UserWhereInput = {};

      if (input.role) {
        where.role = input.role;
      }

      if (input.q && input.q.trim().length > 0) {
        const keyword = input.q.trim();
        where.OR = [
          { email: { contains: keyword, mode: 'insensitive' } },
          { displayName: { contains: keyword, mode: 'insensitive' } },
        ];
      }

      const skip = (input.page - 1) * input.limit;

      const [total, users] = await Promise.all([
        db.user.count({ where }),
        db.user.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: input.limit,
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            notificationsSeenAt: true,
            createdAt: true,
          },
        }),
      ]);

      const data: AdminUserDto[] = users.map((user) => ({
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        notificationsSeenAt: user.notificationsSeenAt
          ? user.notificationsSeenAt.toISOString()
          : null,
        createdAt: user.createdAt.toISOString(),
      }));

      return {
        data,
        meta: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / input.limit),
        },
      };
    },

    /**
     * UC-25, BR-042: Toggle user role between USER and TRANSLATOR.
     * Prevents changing own role or modifying ADMIN accounts.
     */
    async updateUserRole(
      targetUserId: string,
      role: AssignableStaffRole,
      actor: AuthTokenPayload,
    ): Promise<AuthUserDto> {
      if (targetUserId === actor.sub) {
        throw new AppError(
          400,
          'CANNOT_CHANGE_OWN_ROLE',
          'Không thể tự thay đổi quyền của chính mình.',
        );
      }

      const target = await db.user.findUnique({
        where: { id: targetUserId },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          notificationsSeenAt: true,
        },
      });

      if (!target) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản.');
      }

      if (target.role === 'ADMIN') {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Không thể thay đổi quyền của tài khoản quản trị viên.',
        );
      }

      const updated = await db.user.update({
        where: { id: targetUserId },
        data: { role },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          notificationsSeenAt: true,
        },
      });

      return {
        id: updated.id,
        email: updated.email,
        displayName: updated.displayName,
        role: updated.role,
        notificationsSeenAt: updated.notificationsSeenAt
          ? updated.notificationsSeenAt.toISOString()
          : null,
      };
    },
  };
}

export type AdminUserService = ReturnType<typeof createAdminUserService>;
