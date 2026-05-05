import type { Request, Response, NextFunction } from 'express';
import { normalizeOrgRoles } from '../auth/roles';
import { forbidden, unauthorized } from '../utils/authResponses';

export function requireOrg(req: Request, res: Response, next: NextFunction) {
  const user = req.session.user;

  if (!user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  if (!user.orgId || !normalizeOrgRoles(user.roles).length || !user.membershipId) {
    return forbidden(
      res,
      [],
      'No active organization context.',
      'ORG_CONTEXT_REQUIRED'
    );
  }

  return next();
}