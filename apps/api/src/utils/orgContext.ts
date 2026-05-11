import type { Request } from 'express';
import type { OrgRole } from '../auth/roles';
import { getPrimaryRole, normalizeOrgRoles } from '../auth/roles';
import type {
  OrganizationCategory,
  OrganizationKind,
} from '../models/organization.model';
import {
  isOrganizationCategory,
  isOrganizationKind,
} from '../models/organization.model';

export type ActiveOrgContext = {
  userId: string;
  email: string;
  isPlatformAdmin: boolean;
  orgId: string;
  membershipId: string;
  kind: OrganizationKind;
  category: OrganizationCategory;
  roles: OrgRole[];
  role: OrgRole;
};

export function getActiveOrgContext(req: Request): ActiveOrgContext {
  const user = req.session.user;
  const activeContext = req.session.activeContext;
  const roles = normalizeOrgRoles(activeContext?.roles);
  const role = getPrimaryRole(roles);

  if (
    !user?.id ||
    !activeContext?.orgId ||
    !activeContext.membershipId ||
    !isOrganizationKind(activeContext.kind) ||
    !isOrganizationCategory(activeContext.category) ||
    !roles.length ||
    !role
  ) {
    throw new Error('ACTIVE_ORG_CONTEXT_REQUIRED');
  }

  return {
    userId: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: activeContext.orgId,
    membershipId: activeContext.membershipId,
    kind: activeContext.kind,
    category: activeContext.category,
    roles,
    role,
  };
}