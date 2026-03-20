import { Request, Response, NextFunction } from 'express';
import { badRequest, unauthorized } from '../utils/authResponses';

export function requireOrg(req: Request, res: Response, next: NextFunction) {
  const user = req.session.user;

  if (!user) {
    return unauthorized(res);
  }

  if (!user.orgId) {
    return badRequest(res, 'No active organization context.');
  }

  next();
}