import type { Request, Response, NextFunction } from 'express';
import type { OrgRole } from '../auth/roles';
import { hasAllRoles, hasAnyRole, normalizeOrgRoles } from '../auth/roles';
import { forbidden, unauthorized } from '../utils/authResponses';

type RoleGuardMode = 'any' | 'all';

function requireRoles(mode: RoleGuardMode, roles: readonly OrgRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.session.user;
    const activeContext = req.session.activeContext;

    if (!user?.id) {
      return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
    }

    if (user.isPlatformAdmin) {
      return next();
    }

    const activeRoles = normalizeOrgRoles(activeContext?.roles);

    if (!activeContext?.orgId || !activeRoles.length || !activeContext.membershipId) {
      return forbidden(
        res,
        [...roles],
        'No active organization context.',
        'ORG_CONTEXT_REQUIRED'
      );
    }

    const isAllowed =
      mode === 'all' ? hasAllRoles(activeRoles, roles) : hasAnyRole(activeRoles, roles);

    if (!isAllowed) {
      return forbidden(
        res,
        [...roles],
        'You do not have permission to access this resource.',
        'FORBIDDEN'
      );
    }

    return next();
  };
}

export function requireAnyRole(...roles: OrgRole[]) {
  return requireRoles('any', roles);
}

export function requireAllRoles(...roles: OrgRole[]) {
  return requireRoles('all', roles);
}

export function requireRole(role: OrgRole) {
  return requireAnyRole(role);
}