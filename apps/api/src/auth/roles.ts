export const ORG_ROLES = ['OrgAdmin', 'Therapist', 'Member'] as const;

export type OrgRole = (typeof ORG_ROLES)[number];

const ORG_ROLE_SET = new Set<string>(ORG_ROLES);

export function isOrgRole(value: unknown): value is OrgRole {
  return typeof value === 'string' && ORG_ROLE_SET.has(value);
}

export function normalizeOrgRoles(value: unknown): OrgRole[] {
  if (!Array.isArray(value)) return [];

  const roles: OrgRole[] = [];

  for (const item of value) {
    if (isOrgRole(item) && !roles.includes(item)) {
      roles.push(item);
    }
  }

  return roles;
}

export function hasRole(roles: readonly OrgRole[] | null | undefined, role: OrgRole) {
  return normalizeOrgRoles(roles).includes(role);
}

export function hasAnyRole(
  roles: readonly OrgRole[] | null | undefined,
  allowedRoles: readonly OrgRole[]
) {
  if (!allowedRoles.length) return false;

  const activeRoles = normalizeOrgRoles(roles);

  return allowedRoles.some((role) => activeRoles.includes(role));
}

export function hasAllRoles(
  roles: readonly OrgRole[] | null | undefined,
  requiredRoles: readonly OrgRole[]
) {
  if (!requiredRoles.length) return false;

  const activeRoles = normalizeOrgRoles(roles);

  return requiredRoles.every((role) => activeRoles.includes(role));
}

export function assertOrgRoles(value: unknown, message = 'At least one valid organization role is required.') {
  const roles = normalizeOrgRoles(value);

  if (!roles.length) {
    throw new Error(message);
  }

  return roles;
}

/**
 * Temporary compatibility helper for API responses and legacy session shape.
 * Authorization must use roles-array helpers instead of primary-role checks.
 */
export function getPrimaryRole(roles: readonly OrgRole[] | null | undefined): OrgRole | null {
  const normalizedRoles = normalizeOrgRoles(roles);

  return normalizedRoles[0] ?? null;
}