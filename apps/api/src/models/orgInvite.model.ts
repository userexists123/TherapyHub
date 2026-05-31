import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import type { OrgRole } from '../auth/roles';
import { normalizeOrgRoles } from '../auth/roles';

export type OrgInviteStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

export interface OrgInvite {
  id: string;
  orgId: string;
  email: string;
  roles: OrgRole[];
  tokenHash: string;
  invitedByUserId: string;
  status: OrgInviteStatus;
  expiresAt: Date;
  acceptedAt: Date | null;
  acceptedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrgInviteListResult {
  invites: OrgInvite[];
  total: number;
}

type OrgInviteRow = Omit<OrgInvite, 'roles'> & {
  roles: unknown;
};

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function serializeRoles(roles: readonly OrgRole[]) {
  return JSON.stringify(roles);
}

function normalizeInvite(row: OrgInviteRow): OrgInvite {
  const roles = normalizeOrgRoles(row.roles);

  if (!roles.length) {
    throw new Error('INVALID_INVITE_ROLES');
  }

  return {
    ...row,
    roles,
  };
}

export async function createOrgInvite(
  invite: OrgInvite,
  trx?: Knex.Transaction
): Promise<OrgInvite> {
  const db = getExecutor(trx);
  const roles = normalizeOrgRoles(invite.roles);

  if (!roles.length) {
    throw new Error('INVALID_INVITE_ROLES');
  }

  await db('OrgInvite').insert({
    ...invite,
    roles: serializeRoles(roles),
  });

  return {
    ...invite,
    roles,
  };
}

export async function findOrgInviteByTokenHash(
  tokenHash: string,
  trx?: Knex.Transaction
): Promise<OrgInvite | null> {
  const db = getExecutor(trx);

  const row =
    (await db<OrgInviteRow>('OrgInvite')
      .where({ tokenHash })
      .first()) ?? null;

  return row ? normalizeInvite(row) : null;
}

export async function findPendingInviteByOrgAndEmail(
  orgId: string,
  email: string,
  trx?: Knex.Transaction
): Promise<OrgInvite | null> {
  const db = getExecutor(trx);

  const row =
    (await db<OrgInviteRow>('OrgInvite')
      .where({
        orgId,
        email,
        status: 'pending',
      })
      .orderBy('createdAt', 'desc')
      .first()) ?? null;

  return row ? normalizeInvite(row) : null;
}

export async function listOrgInvites(input: {
  orgId: string;
  limit: number;
  offset: number;
  trx?: Knex.Transaction;
}): Promise<OrgInviteListResult> {
  const db = getExecutor(input.trx);

  const rows = await db<OrgInviteRow>('OrgInvite')
    .where({ orgId: input.orgId })
    .orderBy('createdAt', 'desc')
    .limit(input.limit)
    .offset(input.offset);

  const countRow = await db('OrgInvite')
    .where({ orgId: input.orgId })
    .count<{ count: string | number }>({ count: '*' })
    .first();

  return {
    invites: rows.map(normalizeInvite),
    total: Number(countRow?.count ?? 0),
  };
}

export async function updateOrgInvite(
  id: string,
  patch: Partial<OrgInvite>,
  trx?: Knex.Transaction
): Promise<void> {
  const db = getExecutor(trx);
  const serializedPatch: Record<string, unknown> = {
    ...patch,
    updatedAt: new Date(),
  };

  if (patch.roles !== undefined) {
    const roles = normalizeOrgRoles(patch.roles);

    if (!roles.length) {
      throw new Error('INVALID_INVITE_ROLES');
    }

    serializedPatch.roles = serializeRoles(roles);
  }

  await db('OrgInvite')
    .where({ id })
    .update(serializedPatch);
}

export async function markInviteAccepted(
  id: string,
  acceptedByUserId: string,
  trx?: Knex.Transaction
): Promise<void> {
  const db = getExecutor(trx);
  const now = new Date();

  await db('OrgInvite')
    .where({
      id,
      status: 'pending',
    })
    .update({
      status: 'accepted',
      acceptedAt: now,
      acceptedByUserId,
      updatedAt: now,
    });
}