import type { Request } from 'express';
import type { OrgRole } from '../auth/roles';
import { getPrimaryRole, normalizeOrgRoles } from '../auth/roles';

export type ActiveOrgContext = {
  userId: string;
  email: string;
  isPlatformAdmin: boolean;
  orgId: string;
  roles: OrgRole[];
  role: OrgRole;
  membershipId: string;
};

export function getActiveOrgContext(req: Request): ActiveOrgContext {
  const user = req.session.user;
  const roles = normalizeOrgRoles(user?.roles);
  const role = getPrimaryRole(roles);

  if (!user?.id || !user.orgId || !roles.length || !role || !user.membershipId) {
    throw new Error('ACTIVE_ORG_CONTEXT_REQUIRED');
  }

  return {
    userId: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: user.orgId,
    roles,
    role,
    membershipId: user.membershipId,
  };
}