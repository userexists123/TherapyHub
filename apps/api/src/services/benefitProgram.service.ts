import { randomUUID } from "crypto";
import {
  createBenefitProgram,
  getBenefitProgramById,
  listBenefitProgramsByOrg,
  updateBenefitProgram,
} from "../models/benefitProgram.model";
import type {
  BenefitProgram,
  BenefitQuotaPeriodUnit,
  BenefitRolloverPolicy,
} from "../types/benefits";
import { writeAuditLog, type AuditActor } from "./auditLog.service";
import {
  assertConsumerOrganization,
  assertRolloverPolicy,
  publishBenefitPlatformChange,
} from "./benefit.shared";

export type CreateBenefitProgramInput = {
  name: string;
  description: string | null;
  sessionsAllowed: number;
  priority?: number;
  validFrom: Date;
  validUntil: Date;
  quotaPeriodUnit?: BenefitQuotaPeriodUnit;
  quotaPeriodAnchorMonth?: number | null;
  quotaPeriodAnchorDay?: number | null;
  rolloverPolicy?: BenefitRolloverPolicy;
  isActive?: boolean;
};

export type UpdateBenefitProgramInput = {
  name?: string;
  description?: string | null;
  sessionsAllowed?: number;
  priority?: number;
  validFrom?: Date;
  validUntil?: Date;
  quotaPeriodUnit?: BenefitQuotaPeriodUnit;
  quotaPeriodAnchorMonth?: number | null;
  quotaPeriodAnchorDay?: number | null;
  rolloverPolicy?: BenefitRolloverPolicy;
  isActive?: boolean;
};

function assertSessionsAllowed(sessionsAllowed: number) {
  if (!Number.isInteger(sessionsAllowed) || sessionsAllowed <= 0) {
    throw new Error("BENEFIT_SESSIONS_ALLOWED_INVALID");
  }
}

function assertBenefitProgramDateRange(validFrom: Date, validUntil: Date) {
  if (validUntil <= validFrom) {
    throw new Error("BENEFIT_PROGRAM_DATE_RANGE_INVALID");
  }
}

function assertBenefitProgramPriority(priority: number | undefined) {
  if (
    priority !== undefined &&
    (!Number.isInteger(priority) || priority < 0 || priority > 100000)
  ) {
    throw new Error("BENEFIT_PROGRAM_PRIORITY_INVALID");
  }
}

function assertQuotaPeriodUnit(quotaPeriodUnit: BenefitQuotaPeriodUnit) {
  if (!["ANNUAL", "MONTHLY", "QUARTERLY"].includes(quotaPeriodUnit)) {
    throw new Error("BENEFIT_QUOTA_PERIOD_UNIT_INVALID");
  }
}


function assertQuotaAnchorMonth(anchorMonth: number | null | undefined) {
  if (
    anchorMonth !== null &&
    anchorMonth !== undefined &&
    (!Number.isInteger(anchorMonth) || anchorMonth < 1 || anchorMonth > 12)
  ) {
    throw new Error("BENEFIT_QUOTA_ANCHOR_MONTH_INVALID");
  }
}

function assertQuotaAnchorDay(anchorDay: number | null | undefined) {
  if (
    anchorDay !== null &&
    anchorDay !== undefined &&
    (!Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31)
  ) {
    throw new Error("BENEFIT_QUOTA_ANCHOR_DAY_INVALID");
  }
}


function normalizeProgramQuotaSettings(input: {
  validFrom: Date;
  quotaPeriodUnit?: BenefitQuotaPeriodUnit;
  quotaPeriodAnchorMonth?: number | null;
  quotaPeriodAnchorDay?: number | null;
  rolloverPolicy?: BenefitRolloverPolicy;
}) {
  const quotaPeriodUnit = input.quotaPeriodUnit ?? "ANNUAL";
  const quotaPeriodAnchorMonth =
    input.quotaPeriodAnchorMonth ?? input.validFrom.getUTCMonth() + 1;
  const quotaPeriodAnchorDay =
    input.quotaPeriodAnchorDay ?? input.validFrom.getUTCDate();
  const rolloverPolicy = input.rolloverPolicy ?? "NO_ROLLOVER";

  assertQuotaPeriodUnit(quotaPeriodUnit);
  assertQuotaAnchorMonth(quotaPeriodAnchorMonth);
  assertQuotaAnchorDay(quotaPeriodAnchorDay);
  assertRolloverPolicy(rolloverPolicy);

  return {
    quotaPeriodUnit,
    quotaPeriodAnchorMonth,
    quotaPeriodAnchorDay,
    rolloverPolicy,
  };
}


export async function listBenefitProgramsForOrg(
  orgId: string,
): Promise<BenefitProgram[]> {
  await assertConsumerOrganization(orgId);
  return listBenefitProgramsByOrg(orgId);
}

export async function createBenefitProgramForOrg(
  orgId: string,
  input: CreateBenefitProgramInput,
  actor?: AuditActor,
): Promise<BenefitProgram> {
  await assertConsumerOrganization(orgId);
  assertSessionsAllowed(input.sessionsAllowed);
  assertBenefitProgramDateRange(input.validFrom, input.validUntil);
  assertBenefitProgramPriority(input.priority);

  const quotaSettings = normalizeProgramQuotaSettings({
    validFrom: input.validFrom,
    quotaPeriodUnit: input.quotaPeriodUnit,
    quotaPeriodAnchorMonth: input.quotaPeriodAnchorMonth,
    quotaPeriodAnchorDay: input.quotaPeriodAnchorDay,
    rolloverPolicy: input.rolloverPolicy,
  });

  const now = new Date();

  const program = await createBenefitProgram({
    id: randomUUID(),
    orgId,
    name: input.name,
    description: input.description,
    sessionsAllowed: input.sessionsAllowed,
    priority: input.priority ?? 0,
    validFrom: input.validFrom,
    validUntil: input.validUntil,
    quotaPeriodUnit: quotaSettings.quotaPeriodUnit,
    quotaPeriodAnchorMonth: quotaSettings.quotaPeriodAnchorMonth,
    quotaPeriodAnchorDay: quotaSettings.quotaPeriodAnchorDay,
    rolloverPolicy: quotaSettings.rolloverPolicy,
    isActive: input.isActive ?? true,
    metadata: {},
    createdAt: now,
    updatedAt: now,
  });

  await writeAuditLog({
    orgId,
    actor: actor ?? null,
    action: "benefit_program.created",
    targetType: "BenefitProgram",
    targetId: program.id,
    metadata: {
      name: program.name,
      sessionsAllowed: program.sessionsAllowed,
      priority: program.priority,
      validFrom: program.validFrom.toISOString(),
      validUntil: program.validUntil.toISOString(),
      quotaPeriodUnit: program.quotaPeriodUnit,
      quotaPeriodAnchorMonth: program.quotaPeriodAnchorMonth,
      quotaPeriodAnchorDay: program.quotaPeriodAnchorDay,
      rolloverPolicy: program.rolloverPolicy,
      isActive: program.isActive,
    },
  });

  publishBenefitPlatformChange({
    orgId,
    programId: program.id,
    eventType: "program_changed",
    actor: actor ?? null,
  });

  return program;
}

export async function updateBenefitProgramForOrg(
  orgId: string,
  programId: string,
  input: UpdateBenefitProgramInput,
  actor?: AuditActor,
): Promise<BenefitProgram> {
  await assertConsumerOrganization(orgId);

  if (input.sessionsAllowed !== undefined) {
    assertSessionsAllowed(input.sessionsAllowed);
  }

  assertBenefitProgramPriority(input.priority);

  const existing = await getBenefitProgramById(orgId, programId);
  if (!existing) {
    throw new Error("BENEFIT_PROGRAM_NOT_FOUND");
  }

  const validFrom = input.validFrom ?? existing.validFrom;
  const validUntil = input.validUntil ?? existing.validUntil;

  assertBenefitProgramDateRange(validFrom, validUntil);

  const quotaSettings = normalizeProgramQuotaSettings({
    validFrom,
    quotaPeriodUnit: input.quotaPeriodUnit ?? existing.quotaPeriodUnit,
    quotaPeriodAnchorMonth:
      input.quotaPeriodAnchorMonth ?? existing.quotaPeriodAnchorMonth,
    quotaPeriodAnchorDay:
      input.quotaPeriodAnchorDay ?? existing.quotaPeriodAnchorDay,
    rolloverPolicy: input.rolloverPolicy ?? existing.rolloverPolicy,
  });

  const updated = await updateBenefitProgram(orgId, programId, {
    ...input,
    quotaPeriodUnit: quotaSettings.quotaPeriodUnit,
    quotaPeriodAnchorMonth: quotaSettings.quotaPeriodAnchorMonth,
    quotaPeriodAnchorDay: quotaSettings.quotaPeriodAnchorDay,
    rolloverPolicy: quotaSettings.rolloverPolicy,
  });

  if (!updated) {
    throw new Error("BENEFIT_PROGRAM_NOT_FOUND");
  }

  await writeAuditLog({
    orgId,
    actor: actor ?? null,
    action: "benefit_program.updated",
    targetType: "BenefitProgram",
    targetId: updated.id,
    metadata: {
      previousName: existing.name,
      name: updated.name,
      previousSessionsAllowed: existing.sessionsAllowed,
      sessionsAllowed: updated.sessionsAllowed,
      previousPriority: existing.priority,
      priority: updated.priority,
      previousValidFrom: existing.validFrom.toISOString(),
      validFrom: updated.validFrom.toISOString(),
      previousValidUntil: existing.validUntil.toISOString(),
      validUntil: updated.validUntil.toISOString(),
      previousQuotaPeriodUnit: existing.quotaPeriodUnit,
      quotaPeriodUnit: updated.quotaPeriodUnit,
      previousQuotaPeriodAnchorMonth: existing.quotaPeriodAnchorMonth,
      quotaPeriodAnchorMonth: updated.quotaPeriodAnchorMonth,
      previousQuotaPeriodAnchorDay: existing.quotaPeriodAnchorDay,
      quotaPeriodAnchorDay: updated.quotaPeriodAnchorDay,
      previousRolloverPolicy: existing.rolloverPolicy,
      rolloverPolicy: updated.rolloverPolicy,
      previousIsActive: existing.isActive,
      isActive: updated.isActive,
    },
  });

  publishBenefitPlatformChange({
    orgId,
    programId: updated.id,
    eventType: "program_changed",
    actor: actor ?? null,
  });

  return updated;
}

