
import type {
  ActiveContext,
  OrgContext,
  OrgRole,
  OrganizationKind,
  UserContext,
} from '../types/auth';

type ContextLike =
  | ActiveContext
  | OrgContext
  | UserContext
  | null
  | undefined;

export type ContextCapability =
  | 'memberDashboard'
  | 'therapistDashboard'
  | 'findTherapists'
  | 'viewBenefits'
  | 'manageBenefits'
  | 'manageTherapistProfile'
  | 'manageTherapistAvailability'
  | 'manageInvites'
  | 'viewAuditLogs'
  | 'viewPayments'
  | 'manageOrgSettings';

export type ContextCapabilities =
  Record<ContextCapability, boolean>;

const EMPTY_CAPABILITIES: ContextCapabilities = {
  memberDashboard: false,
  therapistDashboard: false,
  findTherapists: false,
  viewBenefits: false,
  manageBenefits: false,
  manageTherapistProfile: false,
  manageTherapistAvailability: false,
  manageInvites: false,
  viewAuditLogs: false,
  viewPayments: false,
  manageOrgSettings: false,
};

function getCompatibilityRole(
  context: ContextLike
): OrgRole | null {
  if (!context) return null;

  if ('role' in context) {
    return context.role;
  }

  return null;
}

function getContextRoles(
  context: ContextLike
): readonly OrgRole[] {
  if (!context) return [];

  if (Array.isArray(context.roles)) {
    return context.roles;
  }

  const compatibilityRole = getCompatibilityRole(context);

  return compatibilityRole ? [compatibilityRole] : [];
}

function getContextKind(
  context: ContextLike
): OrganizationKind | null {
  if (!context) return null;

  if (context.kind) {
    return context.kind;
  }

  const compatibilityRole = getCompatibilityRole(context);

  if (compatibilityRole === 'Therapist') {
    return 'provider_org';
  }

  if (compatibilityRole === 'Member') {
    return 'consumer_org';
  }

  if (compatibilityRole === 'OrgAdmin') {
    return 'consumer_org';
  }

  return null;
}

export function hasRole(
  context: ContextLike,
  role: OrgRole
) {
  return getContextRoles(context).includes(role);
}

export function hasAnyRole(
  context: ContextLike,
  roles: readonly OrgRole[]
) {
  return roles.some((role) => hasRole(context, role));
}

export function canViewMemberBenefitSummary(
  context: ContextLike
): boolean {
  return Boolean(
    context?.kind === 'consumer_org' &&
    hasRole(context, 'Member')
  );
}

export function getContextCapabilities(
  context: ContextLike
): ContextCapabilities {
  if (!context) {
    return EMPTY_CAPABILITIES;
  }

  const kind = getContextKind(context);

  const isServiceRecipientContext =
    kind === 'personal_consumer' ||
    kind === 'consumer_org';

  const isProviderContext =
    kind === 'provider_org' ||
    kind === 'solo_provider';

  const isTeamManagedContext =
    kind === 'consumer_org' ||
    kind === 'provider_org';

  const isMember = hasRole(context, 'Member');
  const isTherapist = hasRole(context, 'Therapist');
  const isOrgAdmin = hasRole(context, 'OrgAdmin');

  return {
    memberDashboard:
      isServiceRecipientContext && isMember,

    therapistDashboard:
      isProviderContext && isTherapist,

    findTherapists:
      isServiceRecipientContext && isMember,

    viewBenefits:
      kind === 'consumer_org' && (isMember || isOrgAdmin),

    manageBenefits:
      kind === 'consumer_org' && isOrgAdmin,

    manageTherapistProfile:
      isProviderContext && isTherapist,

    manageTherapistAvailability:
      isProviderContext && isTherapist,

    manageInvites:
      isTeamManagedContext && isOrgAdmin,

    viewAuditLogs:
      isTeamManagedContext && isOrgAdmin,

    viewPayments:
      isProviderContext && isOrgAdmin,

    manageOrgSettings:
      isTeamManagedContext && isOrgAdmin,
  };
}

function normalizePathname(pathname: string): string {
  const withoutQuery = pathname.split('?')[0].split('#')[0];
  const withoutTrailingSlashes = withoutQuery.replace(/\/+$/, '');

  return withoutTrailingSlashes || '/';
}

function matchesPath(
  pathname: string,
  basePath: string
): boolean {
  return (
    pathname === basePath ||
    pathname.startsWith(`${basePath}/`)
  );
}

export function canAccessProtectedPath(
  pathname: string,
  context: ContextLike
): boolean {
  if (!context) {
    return false;
  }

  const path = normalizePathname(pathname);
  const capabilities = getContextCapabilities(context);
  const kind = getContextKind(context);

  const isMember = hasRole(context, 'Member');

  const isServiceRecipient =
    (kind === 'personal_consumer' ||
      kind === 'consumer_org') &&
    isMember;

  if (path === '/dashboard') {
    return true;
  }

  if (matchesPath(path, '/therapists')) {
    return capabilities.findTherapists;
  }

  if (matchesPath(path, '/benefits')) {
    return capabilities.viewBenefits;
  }

  if (matchesPath(path, '/therapist/profile')) {
    return capabilities.manageTherapistProfile;
  }

  if (matchesPath(path, '/therapist/availability')) {
    return capabilities.manageTherapistAvailability;
  }

  if (matchesPath(path, '/invites')) {
    return capabilities.manageInvites;
  }

  if (matchesPath(path, '/audit-logs')) {
    return capabilities.viewAuditLogs;
  }

  if (matchesPath(path, '/org/settings')) {
    return capabilities.manageOrgSettings;
  }

  // Member-facing checkout routes.
  if (matchesPath(path, '/payments/appointments')) {
    const isCheckoutPage =
      /^\/payments\/appointments\/[^/]+\/checkout$/.test(path);

    return isCheckoutPage && isServiceRecipient;
  }

  if (
    matchesPath(path, '/payments/success') ||
    matchesPath(path, '/payments/cancelled')
  ) {
    return isServiceRecipient;
  }

  // Provider-admin payment surfaces.
  if (matchesPath(path, '/payments/qa')) {
    return capabilities.viewPayments;
  }

  if (matchesPath(path, '/payments')) {
    return capabilities.viewPayments;
  }

  // Deny protected routes unless explicitly authorized above.
  return false;
}

export function getPrimaryDashboardMode(
  context: ContextLike
): 'member' | 'therapist' | 'admin' | 'none' {
  const capabilities = getContextCapabilities(context);

  if (capabilities.memberDashboard) {
    return 'member';
  }

  if (capabilities.therapistDashboard) {
    return 'therapist';
  }

  if (
    capabilities.manageBenefits ||
    capabilities.manageInvites ||
    capabilities.viewAuditLogs ||
    capabilities.viewPayments ||
    capabilities.manageOrgSettings
  ) {
    return 'admin';
  }

  return 'none';
}

export function getContextKindLabel(
  kind: OrganizationKind
) {
  const labels: Record<OrganizationKind, string> = {
    personal_consumer: 'Personal',
    consumer_org: 'Consumer org',
    provider_org: 'Provider org',
    solo_provider: 'Solo provider',
  };

  return labels[kind];
}

export function getRolesLabel(
  roles: readonly OrgRole[]
) {
  if (!roles.length) {
    return 'No role';
  }

  return roles.join(', ');
}

export function getContextLabel(
  context: ActiveContext | OrgContext | UserContext
) {
  const roles = getContextRoles(context);
  const kind = getContextKind(context);

  if ('orgName' in context && context.orgName) {
    return `${context.orgName} · ${roles.join(', ')}`;
  }

  if ('organizationName' in context && context.organizationName) {
    return `${context.organizationName} · ${roles.join(', ')}`;
  }

  return `${
    kind ? getContextKindLabel(kind) : 'Organization'
  } · ${roles.join(', ')}`;
}
