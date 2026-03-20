import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import type { OrgRole } from '../auth/roles';

export interface OrgMembership {
  id: string;
  orgId: string;
  userId: string;
  role: OrgRole;
  createdAt: Date;
  updatedAt: Date;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createMembership(
  membership: OrgMembership,
  trx?: Knex.Transaction
): Promise<OrgMembership> {
  const db = getExecutor(trx);
  await db<OrgMembership>('OrgMembership').insert(membership);
  return membership;
}

export async function findMembershipByUserId(
  userId: string,
  trx?: Knex.Transaction
): Promise<OrgMembership | null> {
  const db = getExecutor(trx);

  return (
    (await db<OrgMembership>('OrgMembership')
      .where({ userId })
      .orderBy('createdAt', 'asc')
      .first()) ?? null
  );
}

export async function findMembershipByUserAndOrg(
  userId: string,
  orgId: string,
  trx?: Knex.Transaction
): Promise<OrgMembership | null> {
  const db = getExecutor(trx);

  return (
    (await db<OrgMembership>('OrgMembership')
      .where({ userId, orgId })
      .first()) ?? null
  );
}