import type { Request } from 'express';
import { generateCsrfToken } from '../lib/csrf';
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

export type SessionActiveContextInput = {
  orgId: string;
  membershipId: string;
  kind: OrganizationKind;
  category: OrganizationCategory;
  roles: OrgRole[];
};

type SessionUserInput = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  emailVerifiedAt?: string | Date | null;
  activeContext?: SessionActiveContextInput | null;
};

function toIsoOrNull(value: string | Date | null | undefined): string | null {
  if (!value) return null;

  if (value instanceof Date) {
    return value.toISOString();
  }

  return new Date(value).toISOString();
}

function normalizeActiveContext(
  activeContext: SessionActiveContextInput | null | undefined
): SessionActiveContextInput | null {
  if (!activeContext) return null;

  const roles = normalizeOrgRoles(activeContext.roles);

  if (
    !activeContext.orgId ||
    !activeContext.membershipId ||
    !isOrganizationKind(activeContext.kind) ||
    !isOrganizationCategory(activeContext.category) ||
    !roles.length
  ) {
    return null;
  }

  return {
    orgId: activeContext.orgId,
    membershipId: activeContext.membershipId,
    kind: activeContext.kind,
    category: activeContext.category,
    roles,
  };
}

function getNormalizedSessionActiveContext(req: Request) {
  return normalizeActiveContext(req.session.activeContext ?? null);
}

export function setAuthenticatedSession(req: Request, user: SessionUserInput) {
  req.session.user = {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    emailVerifiedAt: toIsoOrNull(user.emailVerifiedAt),
  };

  req.session.activeContext = normalizeActiveContext(user.activeContext ?? null);

  const now = Date.now();

  req.session.createdAt = now;
  req.session.lastSeenAt = now;
  req.session.csrfToken = generateCsrfToken();
  req.session.csrfIssuedAt = now;
}

export function setSessionEmailVerified(
  req: Request,
  verifiedAt: string | Date
): void {
  if (!req.session.user) {
    return;
  }

  req.session.user.emailVerifiedAt = toIsoOrNull(verifiedAt);
  req.session.lastSeenAt = Date.now();
}

export function setActiveContext(
  req: Request,
  activeContext: SessionActiveContextInput | null
) {
  req.session.activeContext = normalizeActiveContext(activeContext);
  req.session.lastSeenAt = Date.now();
}

export function getSessionResponse(req: Request) {
  const sessionUser = req.session.user;
  const activeContext = getNormalizedSessionActiveContext(req);
  const onboardingRequired = Boolean(sessionUser && !activeContext);

  const legacyOrgContext = activeContext
    ? {
        orgId: activeContext.orgId,
        roles: activeContext.roles,
        role: getPrimaryRole(activeContext.roles),
        membershipId: activeContext.membershipId,
        kind: activeContext.kind,
        category: activeContext.category,
      }
    : null;

  return {
    user: sessionUser
      ? {
          id: sessionUser.id,
          email: sessionUser.email,
          isPlatformAdmin: sessionUser.isPlatformAdmin,
          emailVerifiedAt: sessionUser.emailVerifiedAt ?? null,
        }
      : null,
    activeContext,
    orgContext: legacyOrgContext,
    onboardingRequired,
  };
}