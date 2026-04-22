import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { scopedToOrg } from '../utils/orgScope';
import { isProviderOrganizationType, type OrganizationType } from './organization.model';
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

export interface DiscoverableTherapistRecord extends Therapist {
  organizationName: string;
  organizationType: OrganizationType;
}

export interface TherapistProfilePatch {
  fullName?: string;
  bio?: string | null;
  specialties?: string[];
  languages?: string[];
  sessionMode?: SessionMode;
  isActive?: boolean;
}

type TherapistRow = Omit<Therapist, 'specialties' | 'languages'> & {
  specialties: string[] | string | null;
  languages: string[] | string | null;
};

type DiscoverableTherapistRow = TherapistRow & {
  organizationName: string;
  organizationType: OrganizationType;
};

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function toTherapistRow(therapist: Therapist): TherapistRow {
  return {
    ...therapist,
    specialties: JSON.stringify(therapist.specialties),
    languages: JSON.stringify(therapist.languages),
  };
}

function toTherapistPatchRow(patch: TherapistProfilePatch) {
  return {
    ...patch,
    ...(patch.specialties ? { specialties: JSON.stringify(patch.specialties) } : {}),
    ...(patch.languages ? { languages: JSON.stringify(patch.languages) } : {}),
  };
}

function parseJsonStringArray(value: TherapistRow['specialties']): string[] {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  }

  return [];
}

function toTherapist(row: TherapistRow): Therapist {
  return {
    ...row,
    specialties: parseJsonStringArray(row.specialties),
    languages: parseJsonStringArray(row.languages),
  };
}

function toDiscoverableTherapist(row: DiscoverableTherapistRow): DiscoverableTherapistRecord {
  const therapist = toTherapist(row);

  return {
    ...therapist,
    organizationName: row.organizationName,
    organizationType: row.organizationType,
  };
}

export async function createTherapist(
  therapist: Therapist,
  trx?: Knex.Transaction
): Promise<Therapist> {
  const db = getExecutor(trx);
  await db<TherapistRow>('Therapist').insert(toTherapistRow(therapist));
  return therapist;
}

export async function getTherapistById(
  orgId: string,
  therapistId: string,
  trx?: Knex.Transaction
): Promise<Therapist | null> {
  const db = getExecutor(trx);
  const row =
    (await scopedToOrg<TherapistRow>(db, 'Therapist', orgId)
      .andWhere({ id: therapistId })
      .first()) ?? null;

  return row ? toTherapist(row) : null;
}

export async function getTherapistByMembershipId(
  orgId: string,
  membershipId: string,
  trx?: Knex.Transaction
): Promise<Therapist | null> {
  const db = getExecutor(trx);
  const row =
    (await scopedToOrg<TherapistRow>(db, 'Therapist', orgId)
      .andWhere({ membershipId })
      .first()) ?? null;

  return row ? toTherapist(row) : null;
}

export async function listTherapistsByOrg(
  orgId: string,
  trx?: Knex.Transaction
): Promise<Therapist[]> {
  const db = getExecutor(trx);
  const rows = await scopedToOrg<TherapistRow>(db, 'Therapist', orgId).orderBy('fullName', 'asc');

  return rows.map(toTherapist);
}

export async function listDiscoverableTherapistsAcrossProviderOrgs(
  trx?: Knex.Transaction
): Promise<DiscoverableTherapistRecord[]> {
  const db = getExecutor(trx);

  const rows = await db('Therapist as therapist')
    .join('Organization as organization', 'organization.id', 'therapist.orgId')
    .where('therapist.isActive', true)
    .select(
      'therapist.id',
      'therapist.orgId',
      'therapist.membershipId',
      'therapist.fullName',
      'therapist.bio',
      'therapist.specialties',
      'therapist.languages',
      'therapist.sessionMode',
      'therapist.isActive',
      'therapist.createdAt',
      'therapist.updatedAt',
      'organization.name as organizationName',
      'organization.type as organizationType'
    )
    .orderBy('therapist.fullName', 'asc');

  return (rows as DiscoverableTherapistRow[])
    .map(toDiscoverableTherapist)
    .filter((therapist) => isProviderOrganizationType(therapist.organizationType));
}

export async function updateTherapist(
  orgId: string,
  therapistId: string,
  patch: TherapistProfilePatch,
  trx?: Knex.Transaction
): Promise<Therapist | null> {
  const db = getExecutor(trx);

  await scopedToOrg<TherapistRow>(db, 'Therapist', orgId)
    .andWhere({ id: therapistId })
    .update({
      ...toTherapistPatchRow(patch),
      updatedAt: new Date(),
    });

  return getTherapistById(orgId, therapistId, trx);
}