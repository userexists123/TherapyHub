import { Request, Response, NextFunction } from 'express';
import { forbidden, unauthorized } from '../utils/authResponses';

export function requirePlatformAdmin(req: Request, res: Response, next: NextFunction) {
  const user = req.session.user;

  if (!user) {
    return unauthorized(res);
  }

  if (!user.isPlatformAdmin) {
    return forbidden(res, []);
  }

  next();
}