import type { Request, Response, NextFunction } from 'express';

const ABSOLUTE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const IDLE_TIMEOUT_MS = 1000 * 60 * 30; // 30 minutes

export function sessionExpiry(req: Request, res: Response, next: NextFunction) {
  const sess = req.session;

  // Public routes still work
  if (!req.session?.user) return next();

  const now = Date.now();

  // initialize timestamps if missing
  if (!sess.createdAt) sess.createdAt = now;
  if (!sess.lastSeenAt) sess.lastSeenAt = now;

  const absoluteAge = now - sess.createdAt;
  const idleAge = now - sess.lastSeenAt;

  // session expired
  if (absoluteAge > ABSOLUTE_MAX_AGE_MS || idleAge > IDLE_TIMEOUT_MS) {
    return sess.destroy(() => {
      res.clearCookie('sid', {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });

      return res.status(401).json({ error: 'Session expired' });
    });
  }

  sess.lastSeenAt = now;

  next();
}
