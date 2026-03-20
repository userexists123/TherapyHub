export const ORG_ROLES = ['OrgAdmin', 'Therapist', 'Member'] as const;

export type OrgRole = (typeof ORG_ROLES)[number];

export function isOrgRole(value: unknown): value is OrgRole {
  return typeof value === 'string' && ORG_ROLES.includes(value as OrgRole);
}