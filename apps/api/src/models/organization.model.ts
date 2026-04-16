import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { scopedToOrg } from '../utils/orgScope';

export const ORGANIZATION_TYPES = ['clinic', 'company', 'solo'] as const;

export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

export function isOrganizationType(value: unknown): value is OrganizationType {
  return typeof value === 'string' && ORGANIZATION_TYPES.includes(value as OrganizationType);
}

export function isProviderOrganizationType(type: OrganizationType): boolean {
  return type === 'solo' || type === 'clinic';
}

export function isConsumerOrganizationType(type: OrganizationType): boolean {
  return type === 'company';
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  createdAt: Date;
  updatedAt: Date;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createOrganization(
  org: Organization,
  trx?: Knex.Transaction
): Promise<Organization> {
  const db = getExecutor(trx);
  await db<Organization>('Organization').insert(org);
  return org;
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