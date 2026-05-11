import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import type { OrgRole } from '../auth/roles';
import { getPrimaryRole, hasRole, normalizeOrgRoles } from '../auth/roles';
import type {
  OrganizationCategory,
  OrganizationKind,
} from './organization.model';
import { getOrganizationById } from './organization.model';
import { scopedToOrg } from '../utils/orgScope';

export interface OrgMembership {
  id: string;
  orgId: string;
  userId: string;
  roles: OrgRole[];
  createdAt: Date;
  updatedAt: Date;
}

type OrgMembershipRow = Omit<OrgMembership, 'roles'> & {
  roles: unknown;
};

export interface SessionActiveContext {
  orgId: string;
  membershipId: string;
  kind: OrganizationKind;
  category: OrganizationCategory;
  roles: OrgRole[];
}

export interface OrgMemberDirectoryItem {
  membershipId: string;
  userId: string;
  roles: OrgRole[];
  role: OrgRole | null;
  email: string;
  fullName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function serializeJsonb(value: unknown) {
  return JSON.stringify(value);
}

function normalizeMembership(row: OrgMembershipRow): OrgMembership {
  const roles = normalizeOrgRoles(row.roles);

  if (!roles.length) {
    throw new Error('INVALID_ORG_MEMBERSHIP_ROLES');
  }

  return {
    ...row,
    roles,
  };
}

function normalizeMemberships(rows: OrgMembershipRow[]): OrgMembership[] {
  return rows.map(normalizeMembership);
}

export async function createMembership(
  membership: OrgMembership,
  trx?: Knex.Transaction
): Promise<OrgMembership> {
  const db = getExecutor(trx);
  const roles = normalizeOrgRoles(membership.roles);

  if (!roles.length) {
    throw new Error('INVALID_ORG_MEMBERSHIP_ROLES');
  }

  await db('OrgMembership').insert({
    id: membership.id,
    orgId: membership.orgId,
    userId: membership.userId,
    roles: serializeJsonb(roles),
    createdAt: membership.createdAt,
    updatedAt: membership.updatedAt,
  });

  return {
    ...membership,
    roles,
  };
}

export async function findMembershipByUserId(
  userId: string,
  trx?: Knex.Transaction
): Promise<OrgMembership | null> {
  const db = getExecutor(trx);

  const row =
    (await db<OrgMembershipRow>('OrgMembership')
      .where({ userId })
      .orderBy('createdAt', 'asc')
      .first()) ?? null;

  return row ? normalizeMembership(row) : null;
}

export async function findMembershipByUserAndOrg(
  userId: string,
  orgId: string,
  trx?: Knex.Transaction
): Promise<OrgMembership | null> {
  const db = getExecutor(trx);

  const row =
    (await scopedToOrg<OrgMembershipRow>(db, 'OrgMembership', orgId)
      .andWhere({ userId })
      .first()) ?? null;

  return row ? normalizeMembership(row) : null;
}

export async function getMembershipById(
  orgId: string,
  membershipId: string,
  trx?: Knex.Transaction
): Promise<OrgMembership | null> {
  const db = getExecutor(trx);

  const row =
    (await scopedToOrg<OrgMembershipRow>(db, 'OrgMembership', orgId)
      .andWhere({ id: membershipId })
      .first()) ?? null;

  return row ? normalizeMembership(row) : null;
}

export async function findMembershipsByUserId(
  userId: string,
  trx?: Knex.Transaction
): Promise<OrgMembership[]> {
  const db = getExecutor(trx);

  const rows = await db<OrgMembershipRow>('OrgMembership')
    .where({ userId })
    .orderBy('createdAt', 'asc');

  return normalizeMemberships(rows);
}

export async function listOrgMembersByRole(
  orgId: string,
  role: OrgRole,
  trx?: Knex.Transaction
): Promise<OrgMemberDirectoryItem[]> {
  const db = getExecutor(trx);

  const rows = await db('OrgMembership as membership')
    .join('User as user', 'user.id', 'membership.userId')
    .where('membership.orgId', orgId)
    .andWhereRaw('membership."roles" @> ?::jsonb', [serializeJsonb([role])])
    .select(
      'membership.id as membershipId',
      'membership.userId as userId',
      'membership.roles as roles',
      'membership.createdAt as createdAt',
      'membership.updatedAt as updatedAt',
      'user.email as email',
      'user.fullName as fullName'
    )
    .orderBy('membership.createdAt', 'asc');

  return rows.map((row) => {
    const roles = normalizeOrgRoles(row.roles);

    if (!hasRole(roles, role)) {
      throw new Error('INVALID_ORG_MEMBERSHIP_ROLES');
    }

    return {
      membershipId: row.membershipId,
      userId: row.userId,
      roles,
      role: getPrimaryRole(roles),
      email: row.email,
      fullName: row.fullName,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });
}

function pickDefaultMembership(memberships: OrgMembership[]): OrgMembership | null {
  if (!memberships.length) return null;
  return memberships[0];
}

export async function resolveDefaultActiveContextForUser(
  userId: string,
  trx?: Knex.Transaction
): Promise<SessionActiveContext | null> {
  const memberships = await findMembershipsByUserId(userId, trx);
  const membership = pickDefaultMembership(memberships);

  if (!membership) {
    return null;
  }

  const organization = await getOrganizationById(membership.orgId, trx);

  if (!organization) {
    return null;
  }

  return {
    orgId: membership.orgId,
    membershipId: membership.id,
    kind: organization.kind,
    category: organization.category,
    roles: membership.roles,
  };
}

export const resolveDefaultOrgContextForUser = resolveDefaultActiveContextForUser;