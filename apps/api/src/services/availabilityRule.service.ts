import { randomUUID } from "crypto";
import type { Knex } from "knex";
import { getDb } from "../db/knex";
import {
  createAvailabilityRule,
  deleteAvailabilityRule,
  getAvailabilityRuleByIdForUpdate,
  getAvailabilityRuleByIdGlobalForUpdate,
  getAvailabilityRuleExceptionByDateForUpdate,
  listAvailabilityRuleExceptionsForRules,
  listAvailabilityRulesForTherapist,
  listAvailabilityRulesForTherapistsGlobal,
  updateAvailabilityRule,
  upsertAvailabilityRuleException,
  type AvailabilityRule,
  type AvailabilityRuleException,
} from "../models/availabilityRule.model";
import {
  createAvailabilitySlot,
  findOverlappingAvailabilitySlot,
  type AvailabilitySlot,
} from "../models/availabilitySlot.model";
import { findOverlappingBlockingAppointmentForTherapist } from "../models/appointment.model";
import type { SessionMode } from "../types/booking";
import { writeAuditLog } from "./auditLog.service";
import { deleteCacheByPattern } from "../lib/cache";
import { publishAvailabilityChanged } from "../realtime/publishers";

export type AvailabilityRuleInput = {
  weekdays: number[];
  startTime: string;
  endTime: string;
  timezone: string;
  validFrom: string;
  validUntil: string | null;
  sessionMode: SessionMode;
  isActive?: boolean;
};

export type AvailabilityRuleExceptionInput = {
  occurrenceDate: string;
  exceptionType: "cancelled" | "edited";
  replacementStartsAt?: Date;
  replacementEndsAt?: Date;
  replacementSessionMode?: SessionMode;
};

export type GeneratedAvailabilitySlot = AvailabilitySlot & {
  isGenerated: true;
  availabilityRuleId: string;
  occurrenceDate: string;
};

export type AvailabilityOccurrenceSlot =
  | AvailabilitySlot
  | GeneratedAvailabilitySlot;

const GENERATED_SLOT_PREFIX = "recurring";
const THERAPIST_DISCOVERY_CACHE_PREFIX = "cache:therapist-discovery";
const DEFAULT_GENERATION_DAYS = 30;
const MAX_GENERATION_DAYS = 120;
const SAFETY_LOOKAHEAD_DAYS = 120;
const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const WEEKDAY_VALUES = new Set([0, 1, 2, 3, 4, 5, 6]);

async function invalidateTherapistDiscoveryCache(): Promise<void> {
  await deleteCacheByPattern(`${THERAPIST_DISCOVERY_CACHE_PREFIX}:*`);
}

function ymd(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function daysBetween(start: Date, end: Date) {
  return Math.ceil(
    (Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) -
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())) /
      86400000,
  );
}

function normalizeWeekdays(weekdays: number[]) {
  const uniqueWeekdays = [...new Set(weekdays)].sort((left, right) => left - right);

  if (uniqueWeekdays.length === 0) {
    throw new Error("AVAILABILITY_RULE_WEEKDAYS_REQUIRED");
  }

  for (const weekday of uniqueWeekdays) {
    if (!WEEKDAY_VALUES.has(weekday)) {
      throw new Error("AVAILABILITY_RULE_WEEKDAY_INVALID");
    }
  }

  return uniqueWeekdays;
}

function assertTime(value: string, field: string) {
  if (!TIME_PATTERN.test(value)) {
    throw new Error(`${field}_INVALID`);
  }
}

function assertValidTimezone(timezone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
  } catch {
    throw new Error("AVAILABILITY_RULE_TIMEZONE_INVALID");
  }
}

function normalizeDateOnly(value: string, field: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${field}_INVALID`);
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime()) || ymd(parsed) !== value) {
    throw new Error(`${field}_INVALID`);
  }

  return value;
}

function normalizeRuleInput(input: AvailabilityRuleInput): Required<AvailabilityRuleInput> {
  const weekdays = normalizeWeekdays(input.weekdays);

  assertTime(input.startTime, "START_TIME");
  assertTime(input.endTime, "END_TIME");

  if (input.endTime <= input.startTime) {
    throw new Error("INVALID_TIME_RANGE");
  }

  assertValidTimezone(input.timezone);

  const validFrom = normalizeDateOnly(input.validFrom, "VALID_FROM");
  const validUntil = input.validUntil
    ? normalizeDateOnly(input.validUntil, "VALID_UNTIL")
    : null;

  if (validUntil && validUntil < validFrom) {
    throw new Error("INVALID_VALIDITY_RANGE");
  }

  return {
    weekdays,
    startTime: input.startTime,
    endTime: input.endTime,
    timezone: input.timezone,
    validFrom,
    validUntil,
    sessionMode: input.sessionMode,
    isActive: input.isActive ?? true,
  };
}

function localDateTimeToUtc(localDate: string, localTime: string, timezone: string) {
  const [year, month, day] = localDate.split("-").map(Number);
  const [hour, minute] = localTime.split(":").map(Number);
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(utcGuess).map((part) => [part.type, part.value]),
  );

  const asUtcInZone = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour === "24" ? "0" : parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );

  const wantedUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  return new Date(utcGuess.getTime() + (wantedUtc - asUtcInZone));
}

function getUtcWeekdayForLocalDate(localDate: string) {
  return new Date(`${localDate}T00:00:00.000Z`).getUTCDay();
}

function createGeneratedSlotId(ruleId: string, occurrenceDate: string) {
  return `${GENERATED_SLOT_PREFIX}:${ruleId}:${occurrenceDate}`;
}

export function parseGeneratedAvailabilitySlotId(slotId: string) {
  const parts = slotId.split(":");

  if (parts.length !== 3 || parts[0] !== GENERATED_SLOT_PREFIX) {
    return null;
  }

  const [, ruleId, occurrenceDate] = parts;

  if (!ruleId || !/^\d{4}-\d{2}-\d{2}$/.test(occurrenceDate)) {
    return null;
  }

  return { ruleId, occurrenceDate };
}

function getGenerationRange(range: { startsAt?: Date; endsAt?: Date }) {
  const now = new Date();
  const startsAt = range.startsAt ?? now;
  const rawEndsAt = range.endsAt ?? addDays(startsAt, DEFAULT_GENERATION_DAYS);
  const limitedEndsAt =
    daysBetween(startsAt, rawEndsAt) > MAX_GENERATION_DAYS
      ? addDays(startsAt, MAX_GENERATION_DAYS)
      : rawEndsAt;

  return { startsAt, endsAt: limitedEndsAt };
}

function groupExceptionsByRuleAndDate(exceptions: AvailabilityRuleException[]) {
  const grouped = new Map<string, AvailabilityRuleException>();

  for (const exception of exceptions) {
    grouped.set(`${exception.ruleId}:${exception.occurrenceDate}`, exception);
  }

  return grouped;
}

export function generateAvailabilitySlotsFromRules(
  rules: AvailabilityRule[],
  exceptions: AvailabilityRuleException[],
  range: { startsAt?: Date; endsAt?: Date } = {},
): GeneratedAvailabilitySlot[] {
  const { startsAt, endsAt } = getGenerationRange(range);
  const exceptionsByRuleAndDate = groupExceptionsByRuleAndDate(exceptions);
  const generatedSlots: GeneratedAvailabilitySlot[] = [];

  for (const rule of rules) {
    if (!rule.isActive) {
      continue;
    }

    const firstDate = new Date(`${rule.validFrom}T00:00:00.000Z`);
    const lastDate = rule.validUntil
      ? new Date(`${rule.validUntil}T00:00:00.000Z`)
      : endsAt;

    const cursor = new Date(
      Math.max(
        Date.UTC(
          startsAt.getUTCFullYear(),
          startsAt.getUTCMonth(),
          startsAt.getUTCDate(),
        ),
        firstDate.getTime(),
      ),
    );

    const maxDate = new Date(
      Math.min(
        Date.UTC(
          endsAt.getUTCFullYear(),
          endsAt.getUTCMonth(),
          endsAt.getUTCDate(),
        ),
        lastDate.getTime(),
      ),
    );

    while (cursor <= maxDate) {
      const occurrenceDate = ymd(cursor);
      const localWeekday = getUtcWeekdayForLocalDate(occurrenceDate);

      if (!rule.weekdays.includes(localWeekday)) {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        continue;
      }

      const exception = exceptionsByRuleAndDate.get(
        `${rule.id}:${occurrenceDate}`,
      );

      if (exception?.exceptionType === "cancelled") {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        continue;
      }

      const startsAtForOccurrence =
        exception?.exceptionType === "edited" && exception.replacementStartsAt
          ? exception.replacementStartsAt
          : localDateTimeToUtc(occurrenceDate, rule.startTime, rule.timezone);

      const endsAtForOccurrence =
        exception?.exceptionType === "edited" && exception.replacementEndsAt
          ? exception.replacementEndsAt
          : localDateTimeToUtc(occurrenceDate, rule.endTime, rule.timezone);

      const sessionMode =
        exception?.exceptionType === "edited" && exception.replacementSessionMode
          ? exception.replacementSessionMode
          : rule.sessionMode;

      if (startsAtForOccurrence < endsAt && endsAtForOccurrence > startsAt) {
        generatedSlots.push({
          id:
            exception?.replacementAvailabilitySlotId ??
            createGeneratedSlotId(rule.id, occurrenceDate),
          orgId: rule.orgId,
          therapistId: rule.therapistId,
          startsAt: startsAtForOccurrence,
          endsAt: endsAtForOccurrence,
          sessionMode,
          createdAt: rule.createdAt,
          updatedAt: exception?.updatedAt ?? rule.updatedAt,
          isGenerated: true,
          availabilityRuleId: rule.id,
          occurrenceDate,
        });
      }

      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  return generatedSlots.sort(
    (left, right) => left.startsAt.getTime() - right.startsAt.getTime(),
  );
}

function rangesOverlap(
  leftStartsAt: Date,
  leftEndsAt: Date,
  rightStartsAt: Date,
  rightEndsAt: Date,
) {
  return leftStartsAt < rightEndsAt && leftEndsAt > rightStartsAt;
}

async function ensureRuleDoesNotOverlapExistingRules(
  orgId: string,
  therapistId: string,
  input: Required<AvailabilityRuleInput>,
  excludeRuleId?: string,
  trx?: Knex.Transaction,
) {
  const existingRules = await listAvailabilityRulesForTherapist(
    orgId,
    therapistId,
    {
      startsAt: new Date(`${input.validFrom}T00:00:00.000Z`),
      endsAt: addDays(
        new Date(`${input.validFrom}T00:00:00.000Z`),
        SAFETY_LOOKAHEAD_DAYS,
      ),
    },
    trx,
  );

  const candidateRule: AvailabilityRule = {
    id: "candidate-rule",
    orgId,
    therapistId,
    weekdays: input.weekdays,
    startTime: input.startTime,
    endTime: input.endTime,
    timezone: input.timezone,
    validFrom: input.validFrom,
    validUntil: input.validUntil,
    sessionMode: input.sessionMode,
    isActive: input.isActive,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const candidateSlots = generateAvailabilitySlotsFromRules(
    [candidateRule],
    [],
    {
      startsAt: new Date(`${input.validFrom}T00:00:00.000Z`),
      endsAt: addDays(
        new Date(`${input.validFrom}T00:00:00.000Z`),
        SAFETY_LOOKAHEAD_DAYS,
      ),
    },
  );

  const comparableRules = existingRules.filter(
    (rule) => rule.id !== excludeRuleId,
  );

  const existingSlots = generateAvailabilitySlotsFromRules(comparableRules, [], {
    startsAt: new Date(`${input.validFrom}T00:00:00.000Z`),
    endsAt: addDays(
      new Date(`${input.validFrom}T00:00:00.000Z`),
      SAFETY_LOOKAHEAD_DAYS,
    ),
  });

  for (const candidateSlot of candidateSlots) {
    const overlappingRuleSlot = existingSlots.find((existingSlot) =>
      rangesOverlap(
        candidateSlot.startsAt,
        candidateSlot.endsAt,
        existingSlot.startsAt,
        existingSlot.endsAt,
      ),
    );

    if (overlappingRuleSlot) {
      throw new Error("AVAILABILITY_RULE_OVERLAP");
    }
  }
}

async function ensureConcreteRangeIsFree(
  orgId: string,
  therapistId: string,
  startsAt: Date,
  endsAt: Date,
  excludeSlotId?: string,
  trx?: Knex.Transaction,
) {
  const overlappingSlot = await findOverlappingAvailabilitySlot(
    orgId,
    therapistId,
    startsAt,
    endsAt,
    excludeSlotId,
    trx,
  );

  if (overlappingSlot) {
    throw new Error("AVAILABILITY_SLOT_OVERLAP");
  }

  const overlappingAppointment =
    await findOverlappingBlockingAppointmentForTherapist(
      orgId,
      therapistId,
      startsAt,
      endsAt,
      trx,
    );

  if (overlappingAppointment) {
    throw new Error("AVAILABILITY_APPOINTMENT_OVERLAP");
  }
}

async function ensureRuleDoesNotOverlapConcreteAvailability(
  orgId: string,
  therapistId: string,
  input: Required<AvailabilityRuleInput>,
  trx?: Knex.Transaction,
) {
  const safetyRange = {
    startsAt: new Date(`${input.validFrom}T00:00:00.000Z`),
    endsAt: addDays(
      new Date(`${input.validFrom}T00:00:00.000Z`),
      SAFETY_LOOKAHEAD_DAYS,
    ),
  };
  const syntheticRule: AvailabilityRule = {
    id: "candidate-rule",
    orgId,
    therapistId,
    weekdays: input.weekdays,
    startTime: input.startTime,
    endTime: input.endTime,
    timezone: input.timezone,
    validFrom: input.validFrom,
    validUntil: input.validUntil,
    sessionMode: input.sessionMode,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const candidateSlots = generateAvailabilitySlotsFromRules(
    [syntheticRule],
    [],
    safetyRange,
  );

  for (const slot of candidateSlots) {
    await ensureConcreteRangeIsFree(
      orgId,
      therapistId,
      slot.startsAt,
      slot.endsAt,
      undefined,
      trx,
    );
  }
}

export async function createRecurringAvailabilityRule(
  orgId: string,
  therapistId: string,
  actorMembershipId: string,
  input: AvailabilityRuleInput,
): Promise<AvailabilityRule> {
  const normalized = normalizeRuleInput(input);

  const rule = await getDb().transaction(async (trx) => {
    await ensureRuleDoesNotOverlapExistingRules(
      orgId,
      therapistId,
      normalized,
      undefined,
      trx,
    );
    await ensureRuleDoesNotOverlapConcreteAvailability(
      orgId,
      therapistId,
      normalized,
      trx,
    );

    const now = new Date();
    const createdRule = await createAvailabilityRule(
      {
        id: randomUUID(),
        orgId,
        therapistId,
        ...normalized,
        createdAt: now,
        updatedAt: now,
      },
      trx,
    );

    await writeAuditLog(
      {
        orgId,
        actor: { userId: null, membershipId: actorMembershipId },
        action: "availability_rule.created",
        targetType: "AvailabilityRule",
        targetId: createdRule.id,
        metadata: {
          therapistId,
          weekdays: createdRule.weekdays,
          startTime: createdRule.startTime,
          endTime: createdRule.endTime,
          timezone: createdRule.timezone,
          validFrom: createdRule.validFrom,
          validUntil: createdRule.validUntil,
          sessionMode: createdRule.sessionMode,
        },
      },
      trx,
    );

    return createdRule;
  });

  await invalidateTherapistDiscoveryCache();

  publishAvailabilityChanged({
    providerOrgId: orgId,
    therapistId,
    availabilityRuleId: rule.id,
    change: "created",
    actor: { membershipId: actorMembershipId, orgId },
  });

  return rule;
}

export async function listRecurringAvailabilityRules(
  orgId: string,
  therapistId: string,
): Promise<AvailabilityRule[]> {
  return listAvailabilityRulesForTherapist(orgId, therapistId);
}

export async function updateRecurringAvailabilityRule(
  orgId: string,
  therapistId: string,
  actorMembershipId: string,
  ruleId: string,
  input: AvailabilityRuleInput,
): Promise<AvailabilityRule> {
  const normalized = normalizeRuleInput(input);

  const rule = await getDb().transaction(async (trx) => {
    const existing = await getAvailabilityRuleByIdForUpdate(orgId, ruleId, trx);

    if (!existing || existing.therapistId !== therapistId) {
      throw new Error("AVAILABILITY_RULE_NOT_FOUND");
    }

    await ensureRuleDoesNotOverlapExistingRules(
      orgId,
      therapistId,
      normalized,
      ruleId,
      trx,
    );

    const updated = await updateAvailabilityRule(orgId, ruleId, normalized, trx);

    if (!updated) {
      throw new Error("AVAILABILITY_RULE_NOT_FOUND");
    }

    await writeAuditLog(
      {
        orgId,
        actor: { userId: null, membershipId: actorMembershipId },
        action: "availability_rule.updated",
        targetType: "AvailabilityRule",
        targetId: updated.id,
        metadata: {
          therapistId,
          previous: existing,
          next: updated,
        },
      },
      trx,
    );

    return updated;
  });

  await invalidateTherapistDiscoveryCache();

  publishAvailabilityChanged({
    providerOrgId: orgId,
    therapistId,
    availabilityRuleId: rule.id,
    change: "updated",
    actor: { membershipId: actorMembershipId, orgId },
  });

  return rule;
}

export async function deleteRecurringAvailabilityRule(
  orgId: string,
  therapistId: string,
  actorMembershipId: string,
  ruleId: string,
): Promise<void> {
  await getDb().transaction(async (trx) => {
    const existing = await getAvailabilityRuleByIdForUpdate(orgId, ruleId, trx);

    if (!existing || existing.therapistId !== therapistId) {
      throw new Error("AVAILABILITY_RULE_NOT_FOUND");
    }

    const deletedCount = await deleteAvailabilityRule(orgId, ruleId, trx);

    if (!deletedCount) {
      throw new Error("AVAILABILITY_RULE_NOT_FOUND");
    }

    await writeAuditLog(
      {
        orgId,
        actor: { userId: null, membershipId: actorMembershipId },
        action: "availability_rule.deleted",
        targetType: "AvailabilityRule",
        targetId: existing.id,
        metadata: { therapistId, rule: existing },
      },
      trx,
    );
  });

  await invalidateTherapistDiscoveryCache();

  publishAvailabilityChanged({
    providerOrgId: orgId,
    therapistId,
    availabilityRuleId: ruleId,
    change: "deleted",
    actor: { membershipId: actorMembershipId, orgId },
  });
}

export async function listGeneratedAvailabilityForTherapist(
  orgId: string,
  therapistId: string,
  range: { startsAt?: Date; endsAt?: Date } = {},
  trx?: Knex.Transaction,
): Promise<GeneratedAvailabilitySlot[]> {
  const rules = await listAvailabilityRulesForTherapist(
    orgId,
    therapistId,
    range,
    trx,
  );
  const exceptions = await listAvailabilityRuleExceptionsForRules(
    rules.map((rule) => rule.id),
    range,
    trx,
  );
  return generateAvailabilitySlotsFromRules(rules, exceptions, range);
}

export async function listGeneratedAvailabilityForTherapistsGlobal(
  therapistIds: string[],
  range: { startsAt?: Date; endsAt?: Date } = {},
  trx?: Knex.Transaction,
): Promise<GeneratedAvailabilitySlot[]> {
  const rules = await listAvailabilityRulesForTherapistsGlobal(
    therapistIds,
    range,
    trx,
  );
  const exceptions = await listAvailabilityRuleExceptionsForRules(
    rules.map((rule) => rule.id),
    range,
    trx,
  );
  return generateAvailabilitySlotsFromRules(rules, exceptions, range);
}

export async function upsertRecurringAvailabilityException(
  orgId: string,
  therapistId: string,
  actorMembershipId: string,
  ruleId: string,
  input: AvailabilityRuleExceptionInput,
): Promise<AvailabilityRuleException> {
  const occurrenceDate = normalizeDateOnly(
    input.occurrenceDate,
    "OCCURRENCE_DATE",
  );

  const exception = await getDb().transaction(async (trx) => {
    const rule = await getAvailabilityRuleByIdForUpdate(orgId, ruleId, trx);

    if (!rule || rule.therapistId !== therapistId) {
      throw new Error("AVAILABILITY_RULE_NOT_FOUND");
    }

    if (!rule.weekdays.includes(getUtcWeekdayForLocalDate(occurrenceDate))) {
      throw new Error("AVAILABILITY_RULE_OCCURRENCE_NOT_FOUND");
    }

    if (input.exceptionType === "edited") {
      if (
        !input.replacementStartsAt ||
        !input.replacementEndsAt ||
        !input.replacementSessionMode
      ) {
        throw new Error("REPLACEMENT_SLOT_REQUIRED");
      }

      if (input.replacementEndsAt <= input.replacementStartsAt) {
        throw new Error("INVALID_TIME_RANGE");
      }

      await ensureConcreteRangeIsFree(
        orgId,
        therapistId,
        input.replacementStartsAt,
        input.replacementEndsAt,
        undefined,
        trx,
      );
    }

    const now = new Date();
    const existing = await getAvailabilityRuleExceptionByDateForUpdate(
      ruleId,
      occurrenceDate,
      trx,
    );
    const upserted = await upsertAvailabilityRuleException(
      {
        id: existing?.id ?? randomUUID(),
        ruleId,
        orgId,
        therapistId,
        occurrenceDate,
        exceptionType: input.exceptionType,
        replacementStartsAt:
          input.exceptionType === "edited" ? input.replacementStartsAt! : null,
        replacementEndsAt:
          input.exceptionType === "edited" ? input.replacementEndsAt! : null,
        replacementSessionMode:
          input.exceptionType === "edited"
            ? input.replacementSessionMode!
            : null,
        replacementAvailabilitySlotId:
          existing?.replacementAvailabilitySlotId ?? null,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      },
      trx,
    );

    await writeAuditLog(
      {
        orgId,
        actor: { userId: null, membershipId: actorMembershipId },
        action: "availability_rule_exception.upserted",
        targetType: "AvailabilityRuleException",
        targetId: upserted.id,
        metadata: {
          therapistId,
          ruleId,
          occurrenceDate,
          exceptionType: input.exceptionType,
        },
      },
      trx,
    );

    return upserted;
  });

  await invalidateTherapistDiscoveryCache();

  publishAvailabilityChanged({
    providerOrgId: orgId,
    therapistId,
    availabilityRuleId: ruleId,
    change: "exception_upserted",
    actor: { membershipId: actorMembershipId, orgId },
  });

  return exception;
}

export async function materializeGeneratedAvailabilitySlot(
  generatedSlotId: string,
  trx: Knex.Transaction,
): Promise<AvailabilitySlot | null> {
  const parsed = parseGeneratedAvailabilitySlotId(generatedSlotId);

  if (!parsed) {
    return null;
  }

  const rule = await getAvailabilityRuleByIdGlobalForUpdate(parsed.ruleId, trx);

  if (!rule || !rule.isActive) {
    return null;
  }

  const exceptions = await listAvailabilityRuleExceptionsForRules(
    [rule.id],
    {
      startsAt: new Date(`${parsed.occurrenceDate}T00:00:00.000Z`),
      endsAt: addDays(new Date(`${parsed.occurrenceDate}T00:00:00.000Z`), 1),
    },
    trx,
  );
  const [generated] = generateAvailabilitySlotsFromRules([rule], exceptions, {
    startsAt: new Date(`${parsed.occurrenceDate}T00:00:00.000Z`),
    endsAt: addDays(new Date(`${parsed.occurrenceDate}T00:00:00.000Z`), 1),
  });

  if (!generated || generated.id !== generatedSlotId || generated.endsAt <= new Date()) {
    return null;
  }

  await ensureConcreteRangeIsFree(
    generated.orgId,
    generated.therapistId,
    generated.startsAt,
    generated.endsAt,
    undefined,
    trx,
  );

  const now = new Date();
  const materialized = await createAvailabilitySlot(
    {
      id: generatedSlotId,
      orgId: generated.orgId,
      therapistId: generated.therapistId,
      startsAt: generated.startsAt,
      endsAt: generated.endsAt,
      sessionMode: generated.sessionMode,
      createdAt: now,
      updatedAt: now,
    },
    trx,
  );

  await upsertAvailabilityRuleException(
    {
      id: randomUUID(),
      ruleId: rule.id,
      orgId: rule.orgId,
      therapistId: rule.therapistId,
      occurrenceDate: parsed.occurrenceDate,
      exceptionType: "edited",
      replacementStartsAt: materialized.startsAt,
      replacementEndsAt: materialized.endsAt,
      replacementSessionMode: materialized.sessionMode,
      replacementAvailabilitySlotId: materialized.id,
      createdAt: now,
      updatedAt: now,
    },
    trx,
  );

  return materialized;
}