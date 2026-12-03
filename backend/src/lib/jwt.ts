import jwt, { type JwtPayload as RawJwtPayload } from 'jsonwebtoken';
import type { AuthTokenPayload, UserRole } from '../types/api.js';

export const JWT_EXPIRES_IN = '7d';

const VALID_ROLES = new Set<UserRole>(['USER', 'TRANSLATOR', 'ADMIN']);

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.trim().length > 0) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable is required in production');
  }
  return 'dev-jwt-secret-change-in-production';
}

/**
 * BR-002: Sign a 7-day JWT with payload { sub, role, email }.
 */
export function signToken(payload: AuthTokenPayload): string {
  return jwt.sign(
    {
      sub: payload.sub,
      role: payload.role,
      email: payload.email,
    },
    getJwtSecret(),
    { expiresIn: JWT_EXPIRES_IN },
  );
}

/**
 * Verify JWT and extract typed AuthTokenPayload.
 */
export function verifyToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret());

  if (typeof decoded !== 'object' || decoded === null) {
    throw new Error('Invalid token payload');
  }

  const raw = decoded as RawJwtPayload & { role?: unknown; email?: unknown };
  if (
    typeof raw.sub !== 'string' ||
    typeof raw.email !== 'string' ||
    typeof raw.role !== 'string' ||
    !VALID_ROLES.has(raw.role as UserRole)
  ) {
    throw new Error('Malformed token payload');
  }

  return {
    sub: raw.sub,
    role: raw.role as UserRole,
    email: raw.email,
  };
}
