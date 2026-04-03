import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { scopedToOrg } from '../utils/orgScope';
import type { SessionMode } from '../types/booking';

export interface Therapist {
  id: string;
  orgId: string;
  membershipId: string;
  fullName: string;
  bio: string | null;
  specialties: string[];
  languages: string[];
  sessionMode: SessionMode;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface TherapistProfilePatch {
  fullName?: string;
  bio?: string | null;
  specialties?: string[];
  languages?: string[];
  sessionMode?: SessionMode;
  isActive?: boolean;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createTherapist(
  therapist: Therapist,
  trx?: Knex.Transaction
): Promise<Therapist> {
  const db = getExecutor(trx);
  await db<Therapist>('Therapist').insert(therapist);
  return therapist;
}

export async function getTherapistById(
  orgId: string,
  therapistId: string,
  trx?: Knex.Transaction
): Promise<Therapist | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<Therapist>(db, 'Therapist', orgId)
      .andWhere({ id: therapistId })
      .first()) ?? null
  );
}

export async function getTherapistByMembershipId(
  orgId: string,
  membershipId: string,
  trx?: Knex.Transaction
): Promise<Therapist | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<Therapist>(db, 'Therapist', orgId)
      .andWhere({ membershipId })
      .first()) ?? null
  );
}

export async function listTherapistsByOrg(
  orgId: string,
  trx?: Knex.Transaction
): Promise<Therapist[]> {
  const db = getExecutor(trx);

  return scopedToOrg<Therapist>(db, 'Therapist', orgId).orderBy('fullName', 'asc');
}

export async function updateTherapist(
  orgId: string,
  therapistId: string,
  patch: TherapistProfilePatch,
  trx?: Knex.Transaction
): Promise<Therapist | null> {
  const db = getExecutor(trx);

  await scopedToOrg<Therapist>(db, 'Therapist', orgId)
    .andWhere({ id: therapistId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getTherapistById(orgId, therapistId, trx);
}