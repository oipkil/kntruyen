import type { NextFunction, Request, Response } from 'express';
import { verifyToken } from '../lib/jwt.js';
import { AppError } from './errorHandler.js';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

/**
 * Attaches req.user when a valid Bearer JWT is provided; never blocks guests.
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    req.user = verifyToken(token);
  } catch {
    req.user = undefined;
  }
  next();
}

/**
 * EX-009: Requires a valid Bearer JWT; rejects missing/invalid/expired tokens with 401 UNAUTHORIZED.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục.'));
    return;
  }

  try {
    req.user = verifyToken(token);
    next();
  } catch {
    next(
      new AppError(
        401,
        'UNAUTHORIZED',
        'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
      ),
    );
  }
}

/**
 * BR-003 / EX-011: Requires authenticated user with role === 'ADMIN'.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    requireAuth(req, res, (err) => {
      if (err) {
        next(err);
        return;
      }
      if (!req.user || req.user.role !== 'ADMIN') {
        next(new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập khu vực quản trị.'));
        return;
      }
      next();
    });
    return;
  }

  if (req.user.role !== 'ADMIN') {
    next(new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập khu vực quản trị.'));
    return;
  }

  next();
}

/**
 * UC-25, BR-041: Requires authenticated user with role === 'ADMIN' or 'TRANSLATOR'.
 */
export function requireStaff(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    requireAuth(req, res, (err) => {
      if (err) {
        next(err);
        return;
      }
      if (!req.user || (req.user.role !== 'ADMIN' && req.user.role !== 'TRANSLATOR')) {
        next(new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập khu vực quản trị.'));
        return;
      }
      next();
    });
    return;
  }

  if (req.user.role !== 'ADMIN' && req.user.role !== 'TRANSLATOR') {
    next(new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập khu vực quản trị.'));
    return;
  }

  next();
}
