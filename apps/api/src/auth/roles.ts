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
  return !!roles?.includes(role);
}

export function hasAnyRole(
  roles: readonly OrgRole[] | null | undefined,
  allowedRoles: readonly OrgRole[]
) {
  return allowedRoles.some((role) => hasRole(roles, role));
}

export function hasAllRoles(
  roles: readonly OrgRole[] | null | undefined,
  requiredRoles: readonly OrgRole[]
) {
  return requiredRoles.every((role) => hasRole(roles, role));
}

export function getPrimaryRole(roles: readonly OrgRole[] | null | undefined): OrgRole | null {
  if (!roles?.length) return null;
  return roles[0] ?? null;
}