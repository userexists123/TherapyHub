import { Request, Response, NextFunction } from 'express';
import type { OrgRole } from '../auth/roles';
import { forbidden, unauthorized } from '../utils/authResponses';

export function requireRole(role: OrgRole) {
  return requireAnyRole(role);
}

export function requireAnyRole(...roles: OrgRole[]) {
  const allowed = new Set<OrgRole>(roles);

  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.session.user;

    if (!user) {
      return unauthorized(res);
    }

    // Explicit design choice:
    // Platform admins bypass org-role checks.
    if (user.isPlatformAdmin) {
      return next();
    }

    if (!user.role || !allowed.has(user.role)) {
      return forbidden(res, roles);
    }

    return next();
  };
}