import type { Request } from 'express';
import { generateCsrfToken } from '../lib/csrf';
import type { OrgRole } from '../auth/roles';

type SessionUserInput = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  orgId: string | null;
  role: OrgRole | null;
  membershipId: string | null;
};

export function setAuthenticatedSession(req: Request, user: SessionUserInput) {
  req.session.user = {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: user.orgId,
    role: user.role,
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
          role: sessionUser.role,
          membershipId: sessionUser.membershipId,
        }
      : {
          orgId: null,
          role: null,
          membershipId: null,
        },
  };
}