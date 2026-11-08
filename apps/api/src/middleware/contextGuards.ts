import type {
  NextFunction,
  Request,
  Response,
} from 'express';

import type { OrgRole } from '../auth/roles';

import {
  hasAllRoles,
  hasAnyRole,
  normalizeOrgRoles,
} from '../auth/roles';

import type { OrganizationKind } from '../models/organization.model';

import {
  forbidden,
  unauthorized,
} from '../utils/authResponses';

type ContextGuardMode = 'any' | 'all';

type ContextGuardConfig = {
  allowedKinds: readonly OrganizationKind[];
  roles: readonly OrgRole[];
  roleMode?: ContextGuardMode;
  errorCode: string;
  errorMessage: string;
};

type ActiveContextForGuard = {
  orgId: string;
  membershipId: string;
  kind: OrganizationKind;
  roles: OrgRole[];
};

function requireActiveContext(
  req: Request,
  res: Response
): ActiveContextForGuard | null {
  const user = req.session.user;
  const activeContext = req.session.activeContext;

  if (!user?.id) {
    unauthorized(
      res,
      'Authentication required.',
      'UNAUTHORIZED'
    );

    return null;
  }

  const roles = normalizeOrgRoles(
    activeContext?.roles
  );

  if (
    !activeContext?.orgId ||
    !activeContext.membershipId ||
    !activeContext.kind ||
    !roles.length
  ) {
    forbidden(
      res,
      [],
      'No active organization context.',
      'ORG_CONTEXT_REQUIRED'
    );

    return null;
  }

  return {
    orgId: activeContext.orgId,
    membershipId: activeContext.membershipId,
    kind: activeContext.kind,
    roles,
  };
}

function hasRequiredRoles(
  activeRoles: readonly OrgRole[],
  requiredRoles: readonly OrgRole[],
  mode: ContextGuardMode
): boolean {
  return mode === 'all'
    ? hasAllRoles(activeRoles, requiredRoles)
    : hasAnyRole(activeRoles, requiredRoles);
}

function sendContextForbidden(
  res: Response,
  config: ContextGuardConfig,
  activeContext: ActiveContextForGuard
) {
  return res.status(403).json({
    ok: false,
    error: {
      code: config.errorCode,
      message: config.errorMessage,
      details: {
        requiredKinds: [...config.allowedKinds],
        requiredRoles: [...config.roles],
        activeKind: activeContext.kind,
        activeRoles: [...activeContext.roles],
      },
    },
  });
}

function requireContext(config: ContextGuardConfig) {
  const roleMode = config.roleMode ?? 'any';

  return (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    const activeContext = requireActiveContext(req, res);

    if (!activeContext) return;

    const kindAllowed =
      config.allowedKinds.includes(activeContext.kind);

    const rolesAllowed = hasRequiredRoles(
      activeContext.roles,
      config.roles,
      roleMode
    );

    if (!kindAllowed || !rolesAllowed) {
      return sendContextForbidden(
        res,
        config,
        activeContext
      );
    }

    return next();
  };
}

export const requireServiceRecipient = requireContext({
  allowedKinds: [
    'personal_consumer',
    'consumer_org',
  ],
  roles: ['Member'],
  errorCode: 'SERVICE_RECIPIENT_CONTEXT_REQUIRED',
  errorMessage:
    'A service recipient context is required for this action.',
});

/**
 * Employer benefit summaries are available only to members
 * of a consumer organisation.
 *
 * Personal consumers can book services, but they do not
 * belong to an organisation benefit programme.
 */
export const requireConsumerMember = requireContext({
  allowedKinds: ['consumer_org'],
  roles: ['Member'],
  errorCode: 'CONSUMER_MEMBER_CONTEXT_REQUIRED',
  errorMessage:
    'A consumer organization member context is required for benefits.',
});

export const requireConsumerAdmin = requireContext({
  allowedKinds: ['consumer_org'],
  roles: ['OrgAdmin'],
  errorCode: 'CONSUMER_ADMIN_CONTEXT_REQUIRED',
  errorMessage:
    'A consumer organization admin context is required for this action.',
});

export const requireProviderAdmin = requireContext({
  allowedKinds: ['provider_org'],
  roles: ['OrgAdmin'],
  errorCode: 'PROVIDER_ADMIN_CONTEXT_REQUIRED',
  errorMessage:
    'A provider organization admin context is required for this action.',
});

export const requireProviderTherapist = requireContext({
  allowedKinds: [
    'provider_org',
    'solo_provider',
  ],
  roles: ['Therapist'],
  errorCode: 'PROVIDER_THERAPIST_CONTEXT_REQUIRED',
  errorMessage:
    'A provider therapist context is required for this action.',
});

export const requireManagedOrganizationAdmin = requireContext({
  allowedKinds: [
    'consumer_org',
    'provider_org',
    'solo_provider',
  ],
  roles: ['OrgAdmin'],
  errorCode: 'MANAGED_ORG_ADMIN_CONTEXT_REQUIRED',
  errorMessage:
    'An organization admin context is required for this action.',
});

export const requireInviteManagingAdmin = requireContext({
  allowedKinds: [
    'consumer_org',
    'provider_org',
  ],
  roles: ['OrgAdmin'],
  errorCode: 'INVITE_ADMIN_CONTEXT_REQUIRED',
  errorMessage:
    'A consumer or provider organization admin context is required to manage invites.',
});