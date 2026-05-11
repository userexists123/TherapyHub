import type { Request, Response, NextFunction } from 'express';
import { normalizeOrgRoles } from '../auth/roles';
import { forbidden, unauthorized } from '../utils/authResponses';

export function requireOrg(req: Request, res: Response, next: NextFunction) {
  const user = req.session.user;
  const activeContext = req.session.activeContext;

  if (!user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  if (
    !activeContext?.orgId ||
    !activeContext.membershipId ||
    !normalizeOrgRoles(activeContext.roles).length
  ) {
    return forbidden(
      res,
      [],
      'No active organization context.',
      'ORG_CONTEXT_REQUIRED'
    );
  }

  return next();
}