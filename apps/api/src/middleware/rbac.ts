import { Request, Response, NextFunction } from 'express';
import type { OrgRole } from '../auth/roles';
import { forbidden, unauthorized, badRequest } from '../utils/authResponses';

export function requireRole(role: OrgRole) {
  return requireAnyRole(role);
}

export function requireAnyRole(...roles: OrgRole[]) {
  const allowed = new Set<OrgRole>(roles);

  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.session.user;

    if (!user?.id) {
      return unauthorized(res);
    }

    if (user.isPlatformAdmin) {
      return next();
    }

    if (!user.orgId || !user.role || !user.membershipId) {
      return badRequest(res, 'No active organization context.');
    }

    if (!allowed.has(user.role)) {
      return forbidden(res, roles);
    }

    return next();
  };
}