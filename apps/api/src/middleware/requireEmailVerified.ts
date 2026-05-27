import type { NextFunction, Request, Response } from 'express';
import { forbidden, unauthorized } from '../utils/authResponses';

export function requireEmailVerified(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const user = req.session.user;

  if (!user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  if (!user.emailVerifiedAt) {
    return forbidden(
      res,
      [],
      'Please verify your email before continuing.',
      'EMAIL_VERIFICATION_REQUIRED'
    );
  }

  return next();
}