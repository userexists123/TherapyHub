import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import { scopedToOrg } from '../utils/orgScope';
import type { SessionMode } from '../types/booking';

export type AvailabilityExceptionType = 'cancelled' | 'edited';

export interface AvailabilityRule {
  id: string;
  orgId: string;
  therapistId: string;
  weekdays: number[];
  startTime: string;
  endTime: string;
  timezone: string;
  validFrom: string;
  validUntil: string | null;
  sessionMode: SessionMode;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AvailabilityRuleException {
  id: string;
  ruleId: string;
  orgId: string;
  therapistId: string;
  occurrenceDate: string;
  exceptionType: AvailabilityExceptionType;
  replacementStartsAt: Date | null;
  replacementEndsAt: Date | null;
  replacementSessionMode: SessionMode | null;
  replacementAvailabilitySlotId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type AvailabilityRulePatch = Partial<
  Pick<
    AvailabilityRule,
    | 'weekdays'
    | 'startTime'
    | 'endTime'
    | 'timezone'
    | 'validFrom'
    | 'validUntil'
    | 'sessionMode'
    | 'isActive'
  >
>;

export type AvailabilityRuleExceptionUpsert = {
  id: string;
  ruleId: string;
  orgId: string;
  therapistId: string;
  occurrenceDate: string;
  exceptionType: AvailabilityExceptionType;
  replacementStartsAt: Date | null;
  replacementEndsAt: Date | null;
  replacementSessionMode: SessionMode | null;
  replacementAvailabilitySlotId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createAvailabilityRule(
  rule: AvailabilityRule,
  trx?: Knex.Transaction,
): Promise<AvailabilityRule> {
  const db = getExecutor(trx);
  const [created] = await db<AvailabilityRule>('AvailabilityRule').insert(rule).returning('*');
  return created;
}

export async function getAvailabilityRuleById(
  orgId: string,
  ruleId: string,
  trx?: Knex.Transaction,
): Promise<AvailabilityRule | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<AvailabilityRule>(db, 'AvailabilityRule', orgId)
      .andWhere({ id: ruleId })
      .first()) ?? null
  );
}

export async function getAvailabilityRuleByIdForUpdate(
  orgId: string,
  ruleId: string,
  trx: Knex.Transaction,
): Promise<AvailabilityRule | null> {
  return (
    (await scopedToOrg<AvailabilityRule>(trx, 'AvailabilityRule', orgId)
      .andWhere({ id: ruleId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function getAvailabilityRuleByIdGlobalForUpdate(
  ruleId: string,
  trx: Knex.Transaction,
): Promise<AvailabilityRule | null> {
  return (
    (await trx<AvailabilityRule>('AvailabilityRule')
      .where({ id: ruleId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function listAvailabilityRulesForTherapist(
  orgId: string,
  therapistId: string,
  range: { startsAt?: Date; endsAt?: Date } = {},
  trx?: Knex.Transaction,
): Promise<AvailabilityRule[]> {
  const db = getExecutor(trx);
  const query = scopedToOrg<AvailabilityRule>(db, 'AvailabilityRule', orgId)
    .andWhere({ therapistId })
    .orderBy('validFrom', 'asc')
    .orderBy('startTime', 'asc');

  if (range.endsAt) {
    query.andWhere('validFrom', '<=', range.endsAt.toISOString().slice(0, 10));
  }

  if (range.startsAt) {
    query.andWhere((builder) => {
      builder.whereNull('validUntil').orWhere('validUntil', '>=', range.startsAt!.toISOString().slice(0, 10));
    });
  }

  return query;
}

export async function listAvailabilityRulesForTherapistsGlobal(
  therapistIds: string[],
  range: { startsAt?: Date; endsAt?: Date } = {},
  trx?: Knex.Transaction,
): Promise<AvailabilityRule[]> {
  if (therapistIds.length === 0) {
    return [];
  }

  const db = getExecutor(trx);
  const query = db<AvailabilityRule>('AvailabilityRule')
    .whereIn('therapistId', therapistIds)
    .andWhere({ isActive: true })
    .orderBy('validFrom', 'asc')
    .orderBy('startTime', 'asc');

  if (range.endsAt) {
    query.andWhere('validFrom', '<=', range.endsAt.toISOString().slice(0, 10));
  }

  if (range.startsAt) {
    query.andWhere((builder) => {
      builder.whereNull('validUntil').orWhere('validUntil', '>=', range.startsAt!.toISOString().slice(0, 10));
    });
  }

  return query;
}

export async function updateAvailabilityRule(
  orgId: string,
  ruleId: string,
  patch: AvailabilityRulePatch,
  trx?: Knex.Transaction,
): Promise<AvailabilityRule | null> {
  const db = getExecutor(trx);
  const [updated] = await scopedToOrg<AvailabilityRule>(db, 'AvailabilityRule', orgId)
    .andWhere({ id: ruleId })
    .update({ ...patch, updatedAt: new Date() })
    .returning('*');

  return updated ?? null;
}

export async function deleteAvailabilityRule(
  orgId: string,
  ruleId: string,
  trx?: Knex.Transaction,
): Promise<number> {
  const db = getExecutor(trx);

  return scopedToOrg<AvailabilityRule>(db, 'AvailabilityRule', orgId)
    .andWhere({ id: ruleId })
    .del();
}

export async function listAvailabilityRuleExceptionsForRules(
  ruleIds: string[],
  range: { startsAt?: Date; endsAt?: Date } = {},
  trx?: Knex.Transaction,
): Promise<AvailabilityRuleException[]> {
  if (ruleIds.length === 0) {
    return [];
  }

  const db = getExecutor(trx);
  const query = db<AvailabilityRuleException>('AvailabilityRuleException').whereIn('ruleId', ruleIds);

  if (range.startsAt) {
    query.andWhere('occurrenceDate', '>=', range.startsAt.toISOString().slice(0, 10));
  }

  if (range.endsAt) {
    query.andWhere('occurrenceDate', '<=', range.endsAt.toISOString().slice(0, 10));
  }

  return query.orderBy('occurrenceDate', 'asc');
}

export async function getAvailabilityRuleExceptionByDateForUpdate(
  ruleId: string,
  occurrenceDate: string,
  trx: Knex.Transaction,
): Promise<AvailabilityRuleException | null> {
  return (
    (await trx<AvailabilityRuleException>('AvailabilityRuleException')
      .where({ ruleId, occurrenceDate })
      .forUpdate()
      .first()) ?? null
  );
}

export async function upsertAvailabilityRuleException(
  exception: AvailabilityRuleExceptionUpsert,
  trx?: Knex.Transaction,
): Promise<AvailabilityRuleException> {
  const db = getExecutor(trx);
  const [upserted] = await db<AvailabilityRuleException>('AvailabilityRuleException')
    .insert(exception)
    .onConflict(['ruleId', 'occurrenceDate'])
    .merge({
      exceptionType: exception.exceptionType,
      replacementStartsAt: exception.replacementStartsAt,
      replacementEndsAt: exception.replacementEndsAt,
      replacementSessionMode: exception.replacementSessionMode,
      replacementAvailabilitySlotId: exception.replacementAvailabilitySlotId,
      updatedAt: exception.updatedAt,
    })
    .returning('*');

  return upserted;
}