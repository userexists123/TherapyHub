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

export interface OrgMemberDirectoryItem {
  membershipId: string;
  userId: string;
  role: OrgRole;
  email: string;
  fullName: string | null;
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
    (await scopedToOrg<OrgMembership>(db, 'OrgMembership', orgId)
      .andWhere({ userId })
      .first()) ?? null
  );
}

export async function getMembershipById(
  orgId: string,
  membershipId: string,
  trx?: Knex.Transaction
): Promise<OrgMembership | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<OrgMembership>(db, 'OrgMembership', orgId)
      .andWhere({ id: membershipId })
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

export async function listOrgMembersByRole(
  orgId: string,
  role: OrgRole,
  trx?: Knex.Transaction
): Promise<OrgMemberDirectoryItem[]> {
  const db = getExecutor(trx);

  return db('OrgMembership as membership')
    .join('User as user', 'user.id', 'membership.userId')
    .where('membership.orgId', orgId)
    .andWhere('membership.role', role)
    .select(
      'membership.id as membershipId',
      'membership.userId as userId',
      'membership.role as role',
      'membership.createdAt as createdAt',
      'membership.updatedAt as updatedAt',
      'user.email as email',
      'user.fullName as fullName'
    )
    .orderBy('membership.createdAt', 'asc');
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