import type { Request, Response, NextFunction } from 'express';
import { isSessionInvalidated } from '../services/sessionInvalidation.service';

const ABSOLUTE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7;
const IDLE_TIMEOUT_MS = 1000 * 60 * 30;

function clearSessionCookie(res: Response): void {
  res.clearCookie('sid', {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
  });
}

function destroySessionWithUnauthorized(
  req: Request,
  res: Response,
  code: string,
  message: string
) {
  return req.session.destroy(() => {
    clearSessionCookie(res);

    return res.status(401).json({
      ok: false,
      error: {
        code,
        message,
      },
    });
  });
}

export async function sessionExpiry(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const sess = req.session;

    if (!sess?.user) {
      return next();
    }

    const now = Date.now();

    if (!sess.createdAt) sess.createdAt = now;
    if (!sess.lastSeenAt) sess.lastSeenAt = now;

    const passwordResetInvalidated = await isSessionInvalidated({
      userId: sess.user.id,
      sessionCreatedAt: sess.createdAt,
    });

    if (passwordResetInvalidated) {
      return destroySessionWithUnauthorized(
        req,
        res,
        'SESSION_INVALIDATED',
        'Your password was reset. Please sign in again.'
      );
    }

    const absoluteAge = now - sess.createdAt;
    const idleAge = now - sess.lastSeenAt;

    if (absoluteAge > ABSOLUTE_MAX_AGE_MS || idleAge > IDLE_TIMEOUT_MS) {
      return destroySessionWithUnauthorized(
        req,
        res,
        'SESSION_EXPIRED',
        'Your session has expired. Please sign in again.'
      );
    }

    sess.lastSeenAt = now;
    return next();
  } catch (err) {
    return next(err);
  }
}