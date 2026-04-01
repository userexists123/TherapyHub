import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import type { OrgRole } from '../auth/roles';
import { scopedToOrg } from '../utils/orgScope';

export interface OrgMembership {
  id: string;
  orgId: string;
  userId: string;
  role: OrgRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionOrgContext {
  orgId: string | null;
  role: OrgRole | null;
  membershipId: string | null;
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
    (await scopedToOrg<OrgMembership>(db, 'OrgMembership', orgId)
      .andWhere({ userId })
      .first()) ?? null
  );
}

export async function findMembershipsByUserId(
  userId: string,
  trx?: Knex.Transaction
): Promise<OrgMembership[]> {
  const db = getExecutor(trx);

  return db<OrgMembership>('OrgMembership')
    .where({ userId })
    .orderBy('createdAt', 'asc');
}

function pickDefaultMembership(memberships: OrgMembership[]): OrgMembership | null {
  if (!memberships.length) return null;
  return memberships[0];
}

export async function resolveDefaultOrgContextForUser(
  userId: string,
  trx?: Knex.Transaction
): Promise<SessionOrgContext> {
  const memberships = await findMembershipsByUserId(userId, trx);
  const membership = pickDefaultMembership(memberships);

  if (!membership) {
    return {
      orgId: null,
      role: null,
      membershipId: null,
    };
  }

  return {
    orgId: membership.orgId,
    role: membership.role,
    membershipId: membership.id,
  };
}