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
  revokedAt?: Date | null;
  revokedByUserId?: string | null;
  lastSentAt?: Date | null;
  lastSentByUserId?: string | null;
  resendCount?: number;
  createdAt: Date;
  updatedAt: Date;
}

export type OrgInviteListItem = OrgInvite & {
  invitedByEmail: string | null;
  invitedByFullName: string | null;
  acceptedByEmail: string | null;
  acceptedByFullName: string | null;
};

export type OrgInviteListFilters = {
  status?: OrgInviteStatus | 'expired';
  page?: number;
  pageSize?: number;
};

export type OrgInviteListResult = {
  invites: OrgInviteListItem[];
  total: number;
  page: number;
  pageSize: number;
};

type OrgInviteRow = Omit<OrgInvite, 'roles'> & {
  roles: unknown;
};

type OrgInviteListRow = OrgInviteRow & {
  invitedByEmail: string | null;
  invitedByFullName: string | null;
  acceptedByEmail: string | null;
  acceptedByFullName: string | null;
};

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function serializeRoles(roles: readonly OrgRole[]) {
  return JSON.stringify(roles);
}

function normalizeDate(value: unknown): Date {
  if (value instanceof Date) return value;
  return new Date(String(value));
}

function normalizeNullableDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  return new Date(String(value));
}

function normalizeInvite(row: OrgInviteRow): OrgInvite {
  const roles = normalizeOrgRoles(row.roles);

  if (!roles.length) {
    throw new Error('INVALID_INVITE_ROLES');
  }

  return {
    ...row,
    roles,
    expiresAt: normalizeDate(row.expiresAt),
    acceptedAt: normalizeNullableDate(row.acceptedAt),
    revokedAt: normalizeNullableDate(row.revokedAt),
    revokedByUserId: row.revokedByUserId ?? null,
    lastSentAt: normalizeNullableDate(row.lastSentAt),
    lastSentByUserId: row.lastSentByUserId ?? null,
    resendCount: Number(row.resendCount ?? 0),
    createdAt: normalizeDate(row.createdAt),
    updatedAt: normalizeDate(row.updatedAt),
  };
}

function normalizeInviteListItem(row: OrgInviteListRow): OrgInviteListItem {
  return {
    ...normalizeInvite(row),
    invitedByEmail: row.invitedByEmail ?? null,
    invitedByFullName: row.invitedByFullName ?? null,
    acceptedByEmail: row.acceptedByEmail ?? null,
    acceptedByFullName: row.acceptedByFullName ?? null,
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

  const normalizedInvite: OrgInvite = {
    ...invite,
    roles,
    revokedAt: invite.revokedAt ?? null,
    revokedByUserId: invite.revokedByUserId ?? null,
    lastSentAt: invite.lastSentAt ?? null,
    lastSentByUserId: invite.lastSentByUserId ?? null,
    resendCount: invite.resendCount ?? 0,
  };

  await db('OrgInvite').insert({
    ...normalizedInvite,
    roles: serializeRoles(roles),
  });

  return normalizedInvite;
}

export async function findOrgInviteById(
  id: string,
  trx?: Knex.Transaction
): Promise<OrgInvite | null> {
  const db = getExecutor(trx);

  const row =
    (await db<OrgInviteRow>('OrgInvite')
      .where({ id })
      .first()) ?? null;

  return row ? normalizeInvite(row) : null;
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

export async function listOrgInvitesForOrg(
  orgId: string,
  filters: OrgInviteListFilters = {},
  trx?: Knex.Transaction
): Promise<OrgInviteListResult> {
  const db = getExecutor(trx);
  const page = Math.max(filters.page ?? 1, 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 20, 1), 50);
  const offset = (page - 1) * pageSize;
  const now = new Date();

  const applyFilters = (query: Knex.QueryBuilder) => {
    query.where('OrgInvite.orgId', orgId);

    if (filters.status === 'expired') {
      query
        .where('OrgInvite.status', 'pending')
        .andWhere('OrgInvite.expiresAt', '<', now);
      return;
    }

    if (filters.status) {
      query.where('OrgInvite.status', filters.status);
    }
  };

  const countQuery = db('OrgInvite').count<{ count: string | number }>({
    count: '*',
  });
  applyFilters(countQuery);

  const countRow = await countQuery.first();

  const rows = await db<OrgInviteListRow>('OrgInvite')
    .leftJoin({ invitedBy: 'User' }, 'OrgInvite.invitedByUserId', 'invitedBy.id')
    .leftJoin({ acceptedBy: 'User' }, 'OrgInvite.acceptedByUserId', 'acceptedBy.id')
    .select(
      'OrgInvite.*',
      'invitedBy.email as invitedByEmail',
      'invitedBy.fullName as invitedByFullName',
      'acceptedBy.email as acceptedByEmail',
      'acceptedBy.fullName as acceptedByFullName'
    )
    .modify(applyFilters)
    .orderBy('OrgInvite.createdAt', 'desc')
    .limit(pageSize)
    .offset(offset);

  return {
    invites: rows.map(normalizeInviteListItem),
    total: Number(countRow?.count ?? 0),
    page,
    pageSize,
  };
}

export async function listOrgInvites(
  input: {
    orgId: string;
    limit?: number;
    offset?: number;
  },
  trx?: Knex.Transaction
): Promise<{ invites: OrgInvite[]; total: number }> {
  const db = getExecutor(trx);
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const offset = Math.max(input.offset ?? 0, 0);

  const countRow = await db('OrgInvite')
    .where({ orgId: input.orgId })
    .count<{ count: string | number }>({ count: '*' })
    .first();

  const rows = await db<OrgInviteRow>('OrgInvite')
    .where({ orgId: input.orgId })
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .offset(offset);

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