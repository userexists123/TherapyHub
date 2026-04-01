import type { Request } from 'express';
import type { OrgRole } from '../auth/roles';

export type ActiveOrgContext = {
  userId: string;
  email: string;
  isPlatformAdmin: boolean;
  orgId: string;
  role: OrgRole;
  membershipId: string;
};

export function getActiveOrgContext(req: Request): ActiveOrgContext {
  const user = req.session.user;

  if (!user?.id || !user.orgId || !user.role || !user.membershipId) {
    throw new Error('ACTIVE_ORG_CONTEXT_REQUIRED');
  }

  return {
    userId: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: user.orgId,
    role: user.role,
    membershipId: user.membershipId,
  };
}