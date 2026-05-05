import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { scopedToOrg } from '../utils/orgScope';

export const ORGANIZATION_TYPES = ['clinic', 'company', 'solo'] as const;

export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

export const ORGANIZATION_KINDS = [
  'personal_consumer',
  'consumer_org',
  'provider_org',
  'solo_provider',
] as const;

export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number];

export const ORGANIZATION_CATEGORIES = [
  'company',
  'school',
  'college',
  'clinic',
  'group_practice',
  'solo',
  'individual',
  'other',
] as const;

export type OrganizationCategory = (typeof ORGANIZATION_CATEGORIES)[number];

export const ORGANIZATION_TYPE_TO_CONTEXT: Record<
  OrganizationType,
  { kind: OrganizationKind; category: OrganizationCategory }
> = {
  clinic: { kind: 'provider_org', category: 'clinic' },
  company: { kind: 'consumer_org', category: 'company' },
  solo: { kind: 'solo_provider', category: 'solo' },
};

export function isOrganizationType(value: unknown): value is OrganizationType {
  return typeof value === 'string' && ORGANIZATION_TYPES.includes(value as OrganizationType);
}

export function isOrganizationKind(value: unknown): value is OrganizationKind {
  return typeof value === 'string' && ORGANIZATION_KINDS.includes(value as OrganizationKind);
}

export function isOrganizationCategory(value: unknown): value is OrganizationCategory {
  return (
    typeof value === 'string' &&
    ORGANIZATION_CATEGORIES.includes(value as OrganizationCategory)
  );
}

export function getContextForOrganizationType(type: OrganizationType): {
  kind: OrganizationKind;
  category: OrganizationCategory;
} {
  return ORGANIZATION_TYPE_TO_CONTEXT[type];
}

export function isProviderOrganizationKind(kind: OrganizationKind): boolean {
  return kind === 'provider_org' || kind === 'solo_provider';
}

export function isConsumerOrganizationKind(kind: OrganizationKind): boolean {
  return kind === 'consumer_org' || kind === 'personal_consumer';
}

export function isProviderOrganizationType(type: OrganizationType): boolean {
  return isProviderOrganizationKind(getContextForOrganizationType(type).kind);
}

export function isConsumerOrganizationType(type: OrganizationType): boolean {
  return isConsumerOrganizationKind(getContextForOrganizationType(type).kind);
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  kind: OrganizationKind;
  category: OrganizationCategory;
  isInternal: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type CreateOrganizationInput = Omit<
  Organization,
  'kind' | 'category' | 'isInternal'
> & {
  kind?: OrganizationKind;
  category?: OrganizationCategory;
  isInternal?: boolean;
};

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function withDefaultContextFields(org: CreateOrganizationInput): Organization {
  const legacyContext = getContextForOrganizationType(org.type);

  return {
    ...org,
    kind: org.kind ?? legacyContext.kind,
    category: org.category ?? legacyContext.category,
    isInternal: org.isInternal ?? false,
  };
}

export async function createOrganization(
  org: CreateOrganizationInput,
  trx?: Knex.Transaction
): Promise<Organization> {
  const db = getExecutor(trx);
  const organization = withDefaultContextFields(org);

  await db<Organization>('Organization').insert(organization);
  return organization;
}

export async function getOrganizationById(
  orgId: string,
  trx?: Knex.Transaction
): Promise<Organization | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<Organization>(db, 'Organization', orgId, 'id').first()) ??
    null
  );
}

export async function updateOrganizationName(
  orgId: string,
  name: string,
  trx?: Knex.Transaction
): Promise<Organization | null> {
  const db = getExecutor(trx);

  await scopedToOrg<Organization>(db, 'Organization', orgId, 'id').update({
    name,
    updatedAt: new Date(),
  });

  return getOrganizationById(orgId, trx);
}