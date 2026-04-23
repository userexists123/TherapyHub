import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { scopedToOrg } from '../utils/orgScope';
import type { SessionMode } from '../types/booking';

export interface AvailabilitySlot {
  id: string;
  orgId: string;
  therapistId: string;
  startsAt: Date;
  endsAt: Date;
  sessionMode: SessionMode;
  createdAt: Date;
  updatedAt: Date;
}

export interface AvailabilitySlotPatch {
  startsAt?: Date;
  endsAt?: Date;
  sessionMode?: SessionMode;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function applyAvailabilityRangeOverlap(
  query: Knex.QueryBuilder,
  range: {
    startsAt?: Date;
    endsAt?: Date;
  }
) {
  if (range.startsAt && range.endsAt) {
    query.andWhere('startsAt', '<', range.endsAt).andWhere('endsAt', '>', range.startsAt);
    return;
  }

  if (range.startsAt) {
    query.andWhere('endsAt', '>', range.startsAt);
  }

  if (range.endsAt) {
    query.andWhere('startsAt', '<', range.endsAt);
  }
}

export async function createAvailabilitySlot(
  slot: AvailabilitySlot,
  trx?: Knex.Transaction
): Promise<AvailabilitySlot> {
  const db = getExecutor(trx);
  await db<AvailabilitySlot>('AvailabilitySlot').insert(slot);
  return slot;
}

export async function getAvailabilitySlotById(
  orgId: string,
  slotId: string,
  trx?: Knex.Transaction
): Promise<AvailabilitySlot | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<AvailabilitySlot>(db, 'AvailabilitySlot', orgId)
      .andWhere({ id: slotId })
      .first()) ?? null
  );
}

export async function getAvailabilitySlotByIdGlobal(
  slotId: string,
  trx?: Knex.Transaction
): Promise<AvailabilitySlot | null> {
  const db = getExecutor(trx);

  return (await db<AvailabilitySlot>('AvailabilitySlot').where({ id: slotId }).first()) ?? null;
}

export async function getAvailabilitySlotByIdGlobalForUpdate(
  slotId: string,
  trx: Knex.Transaction
): Promise<AvailabilitySlot | null> {
  return (
    (await trx<AvailabilitySlot>('AvailabilitySlot')
      .where({ id: slotId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function listAvailabilitySlotsForTherapist(
  orgId: string,
  therapistId: string,
  range: {
    startsAt?: Date;
    endsAt?: Date;
  } = {},
  trx?: Knex.Transaction
): Promise<AvailabilitySlot[]> {
  const db = getExecutor(trx);
  const query = scopedToOrg<AvailabilitySlot>(db, 'AvailabilitySlot', orgId).andWhere({
    therapistId,
  });

  applyAvailabilityRangeOverlap(query, range);

  return query.orderBy('startsAt', 'asc');
}

export async function listAvailabilitySlotsForTherapists(
  orgId: string,
  therapistIds: string[],
  range: {
    startsAt?: Date;
    endsAt?: Date;
  } = {},
  trx?: Knex.Transaction
): Promise<AvailabilitySlot[]> {
  if (therapistIds.length === 0) {
    return [];
  }

  const db = getExecutor(trx);
  const query = scopedToOrg<AvailabilitySlot>(db, 'AvailabilitySlot', orgId).whereIn(
    'therapistId',
    therapistIds
  );

  applyAvailabilityRangeOverlap(query, range);

  return query.orderBy('startsAt', 'asc');
}

export async function listAvailabilitySlotsForTherapistsGlobal(
  therapistIds: string[],
  range: {
    startsAt?: Date;
    endsAt?: Date;
  } = {},
  trx?: Knex.Transaction
): Promise<AvailabilitySlot[]> {
  if (therapistIds.length === 0) {
    return [];
  }

  const db = getExecutor(trx);
  const query = db<AvailabilitySlot>('AvailabilitySlot').whereIn('therapistId', therapistIds);

  applyAvailabilityRangeOverlap(query, range);

  return query.orderBy('startsAt', 'asc');
}

export async function findOverlappingAvailabilitySlot(
  orgId: string,
  therapistId: string,
  startsAt: Date,
  endsAt: Date,
  excludeSlotId?: string,
  trx?: Knex.Transaction
): Promise<AvailabilitySlot | null> {
  const db = getExecutor(trx);
  const query = scopedToOrg<AvailabilitySlot>(db, 'AvailabilitySlot', orgId)
    .andWhere({ therapistId })
    .andWhere('startsAt', '<', endsAt)
    .andWhere('endsAt', '>', startsAt);

  if (excludeSlotId) {
    query.andWhereNot({ id: excludeSlotId });
  }

  return (await query.first()) ?? null;
}

export async function updateAvailabilitySlot(
  orgId: string,
  slotId: string,
  patch: AvailabilitySlotPatch,
  trx?: Knex.Transaction
): Promise<AvailabilitySlot | null> {
  const db = getExecutor(trx);

  await scopedToOrg<AvailabilitySlot>(db, 'AvailabilitySlot', orgId)
    .andWhere({ id: slotId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getAvailabilitySlotById(orgId, slotId, trx);
}

export async function deleteAvailabilitySlot(
  orgId: string,
  slotId: string,
  trx?: Knex.Transaction
): Promise<number> {
  const db = getExecutor(trx);

  return scopedToOrg<AvailabilitySlot>(db, 'AvailabilitySlot', orgId)
    .andWhere({ id: slotId })
    .del();
}