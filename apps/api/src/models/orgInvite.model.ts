import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import type { OrgRole } from '../auth/roles';

export type OrgInviteStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

export interface OrgInvite {
  id: string;
  orgId: string;
  email: string;
  role: OrgRole;
  tokenHash: string;
  invitedByUserId: string;
  status: OrgInviteStatus;
  expiresAt: Date;
  acceptedAt: Date | null;
  acceptedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createOrgInvite(
  invite: OrgInvite,
  trx?: Knex.Transaction
): Promise<OrgInvite> {
  const db = getExecutor(trx);
  await db<OrgInvite>('OrgInvite').insert(invite);
  return invite;
}

export async function findOrgInviteByTokenHash(
  tokenHash: string,
  trx?: Knex.Transaction
): Promise<OrgInvite | null> {
  const db = getExecutor(trx);

  return (
    (await db<OrgInvite>('OrgInvite')
      .where({ tokenHash })
      .first()) ?? null
  );
}

export async function findPendingInviteByOrgAndEmail(
  orgId: string,
  email: string,
  trx?: Knex.Transaction
): Promise<OrgInvite | null> {
  const db = getExecutor(trx);

  return (
    (await db<OrgInvite>('OrgInvite')
      .where({
        orgId,
        email,
        status: 'pending',
      })
      .orderBy('createdAt', 'desc')
      .first()) ?? null
  );
}

export async function updateOrgInvite(
  id: string,
  patch: Partial<OrgInvite>,
  trx?: Knex.Transaction
): Promise<void> {
  const db = getExecutor(trx);

  await db<OrgInvite>('OrgInvite')
    .where({ id })
    .update({
      ...patch,
      updatedAt: new Date(),
    });
}

export async function markInviteAccepted(
  id: string,
  acceptedByUserId: string,
  trx?: Knex.Transaction
): Promise<void> {
  const db = getExecutor(trx);
  const now = new Date();

  await db<OrgInvite>('OrgInvite')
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