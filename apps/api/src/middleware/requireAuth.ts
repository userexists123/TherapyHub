import type { Request, Response, NextFunction } from 'express';
import { unauthorized } from '../utils/authResponses';

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  return next();
}