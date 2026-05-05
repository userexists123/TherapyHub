import type { Request } from 'express';
import { generateCsrfToken } from '../lib/csrf';
import type { OrgRole } from '../auth/roles';
import { getPrimaryRole, normalizeOrgRoles } from '../auth/roles';

type SessionUserInput = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  orgId: string | null;
  roles: OrgRole[];
  role?: OrgRole | null;
  membershipId: string | null;
};

export function setAuthenticatedSession(req: Request, user: SessionUserInput) {
  const roles = normalizeOrgRoles(user.roles);

  req.session.user = {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: user.orgId,
    roles,
    role: user.role ?? getPrimaryRole(roles),
    membershipId: user.membershipId,
  };

  const now = Date.now();

  req.session.createdAt = now;
  req.session.lastSeenAt = now;
  req.session.csrfToken = generateCsrfToken();
  req.session.csrfIssuedAt = now;
}

export function getSessionResponse(req: Request) {
  const sessionUser = req.session.user;
  const roles = sessionUser ? normalizeOrgRoles(sessionUser.roles) : [];
  const role = sessionUser ? sessionUser.role ?? getPrimaryRole(roles) : null;

  return {
    user: sessionUser
      ? {
          id: sessionUser.id,
          email: sessionUser.email,
          isPlatformAdmin: sessionUser.isPlatformAdmin,
        }
      : null,
    orgContext: sessionUser
      ? {
          orgId: sessionUser.orgId,
          roles,
          role,
          membershipId: sessionUser.membershipId,
        }
      : {
          orgId: null,
          roles: [],
          role: null,
          membershipId: null,
        },
  };
}