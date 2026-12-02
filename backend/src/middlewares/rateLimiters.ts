import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';

export interface AuthRateLimiterOptions {
  windowMs?: number;
  limit?: number;
}

/**
 * EX-008: Limit login/register attempts (> 10 requests / 15 minutes per IP -> 429 TOO_MANY_REQUESTS).
 */
export function createAuthRateLimiter(
  options?: AuthRateLimiterOptions,
): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options?.windowMs ?? 15 * 60 * 1000,
    limit: options?.limit ?? 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Bạn thao tác quá nhiều lần, vui lòng thử lại sau ít phút.',
        },
      });
    },
  });
}

export const authRateLimiter = createAuthRateLimiter();
