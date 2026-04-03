import type { Request, Response, NextFunction } from 'express';
import { forbidden, unauthorized } from '../utils/authResponses';

export function requirePlatformAdmin(req: Request, res: Response, next: NextFunction) {
  const user = req.session.user;

  if (!user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  if (!user.isPlatformAdmin) {
    return forbidden(
      res,
      [],
      'You do not have permission to access this resource.',
      'FORBIDDEN'
    );
  }

  return next();
}