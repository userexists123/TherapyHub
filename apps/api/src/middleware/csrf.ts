import type { Request, Response, NextFunction } from 'express';
import { safeEqual } from '../lib/csrf';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireCsrf(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const sessionToken = req.session.csrfToken;
  const headerToken =
    (req.headers['x-csrf-token'] as string | undefined) ??
    (req.headers['csrf-token'] as string | undefined);

  if (!sessionToken) {
    return res.status(403).json({
      ok: false,
      error: {
        code: 'CSRF_INVALID',
        message: 'CSRF token missing on session.',
      },
    });
  }

  if (!headerToken) {
    return res.status(403).json({
      ok: false,
      error: {
        code: 'CSRF_INVALID',
        message: 'CSRF token missing on request.',
      },
    });
  }

  if (!safeEqual(headerToken, sessionToken)) {
    return res.status(403).json({
      ok: false,
      error: {
        code: 'CSRF_INVALID',
        message: 'Invalid CSRF token.',
      },
    });
  }

  return next();
}