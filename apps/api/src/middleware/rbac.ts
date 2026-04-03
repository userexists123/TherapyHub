import type { Request, Response, NextFunction } from 'express';
import type { OrgRole } from '../auth/roles';
import { forbidden, unauthorized } from '../utils/authResponses';

export function requireRole(role: OrgRole) {
  return requireAnyRole(role);
}

export function requireAnyRole(...roles: OrgRole[]) {
  const allowed = new Set<OrgRole>(roles);

  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.session.user;

    if (!user?.id) {
      return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
    }

    if (user.isPlatformAdmin) {
      return next();
    }

    if (!user.orgId || !user.role || !user.membershipId) {
      return forbidden(
        res,
        roles,
        'No active organization context.',
        'ORG_CONTEXT_REQUIRED'
      );
    }

    if (!allowed.has(user.role)) {
      return forbidden(
        res,
        roles,
        'You do not have permission to access this resource.',
        'FORBIDDEN'
      );
    }

    return next();
  };
}