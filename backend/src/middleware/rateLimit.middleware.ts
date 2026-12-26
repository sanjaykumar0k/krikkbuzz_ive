import type { Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import type { AuthenticatedRequest } from './auth.middleware.js';

/** Baseline API rate limiter protecting REST routes. */
export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path.includes('/reactions'),
  message: {
    error: 'Too many requests, please try again shortly.',
    code: 'RATE_LIMITED',
  },
});

const CHAT_WINDOW_MS = 10_000;
const CHAT_MAX_MESSAGES = 5;
const chatTimestampsByUser = new Map<string, number[]>();

/**
 * Enforce 5 chat messages per user per 10 seconds on the server.
 * Returns HTTP 429 when exceeded.
 */
export function chatRateLimiter(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const key = req.user?.id || req.ip || 'anonymous';
  const now = Date.now();
  const recent = (chatTimestampsByUser.get(key) ?? []).filter(
    (ts) => now - ts < CHAT_WINDOW_MS
  );

  if (recent.length >= CHAT_MAX_MESSAGES) {
    res.status(429).json({
      error: `Rate limit exceeded: maximum ${CHAT_MAX_MESSAGES} messages per 10 seconds.`,
      code: 'CHAT_RATE_LIMITED',
    });
    return;
  }

  recent.push(now);
  chatTimestampsByUser.set(key, recent);
  next();
}

export function resetChatRateLimits(): void {
  chatTimestampsByUser.clear();
}
