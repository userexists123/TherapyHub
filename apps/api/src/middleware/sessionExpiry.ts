import type { Request, Response, NextFunction } from 'express';

const ABSOLUTE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7;
const IDLE_TIMEOUT_MS = 1000 * 60 * 30;

export function sessionExpiry(req: Request, res: Response, next: NextFunction) {
  const sess = req.session;

  if (!sess?.user) {
    return next();
  }

  const now = Date.now();

  if (!sess.createdAt) sess.createdAt = now;
  if (!sess.lastSeenAt) sess.lastSeenAt = now;

  const absoluteAge = now - sess.createdAt;
  const idleAge = now - sess.lastSeenAt;

  if (absoluteAge > ABSOLUTE_MAX_AGE_MS || idleAge > IDLE_TIMEOUT_MS) {
    return sess.destroy(() => {
      res.clearCookie('sid', {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });

      return res.status(401).json({
        ok: false,
        error: {
          code: 'SESSION_EXPIRED',
          message: 'Your session has expired. Please sign in again.',
        },
      });
    });
  }

  sess.lastSeenAt = now;
  return next();
}