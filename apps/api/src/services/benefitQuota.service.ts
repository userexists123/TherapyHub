import { randomUUID } from "crypto";
import type { Knex } from "knex";
import {
  getBenefitProgramById,
} from "../models/benefitProgram.model";
import {
  createBenefitQuotaWindow,
  findBenefitQuotaWindowForEnrollmentPeriodForUpdate,
  getActiveBenefitQuotaWindowForEnrollmentForUpdate,
  updateBenefitQuotaWindow,
} from "../models/benefitQuotaWindow.model";
import {
  getBenefitEnrollmentSummaryById,
  getSelectedBookableEmployeeBenefitEnrollmentForUpdate,
  updateEmployeeBenefitEnrollment,
} from "../models/employeeBenefitEnrollment.model";
import {
  createBenefitUsageLedgerEntry,
  listBenefitUsageLedgerEntriesForEnrollment,
} from "../models/benefitUsageLedger.model";
import {
  getOrganizationById,
  isConsumerOrganizationType,
} from "../models/organization.model";
import type {
  BenefitEnrollmentSummary,
  BenefitProgram,
  BenefitQuotaPeriodUnit,
  BenefitQuotaWindow,
  BenefitUsageLedger,
  EmployeeBenefitEnrollment,
} from "../types/benefits";
import { getBenefitQuotaWindowSessionsRemaining } from "../types/benefits";
import { writeAuditLog, type AuditActor } from "./auditLog.service";
import {
  assertConsumerOrganization,
  assertRolloverPolicy,
  DEFAULT_BENEFIT_SELECTION_STRATEGY,
  publishBenefitPlatformChange,
} from "./benefit.shared";

const BENEFIT_QUOTA_PERIOD_MONTHS: Record<BenefitQuotaPeriodUnit, number> = {
  ANNUAL: 12,
  QUARTERLY: 3,
  MONTHLY: 1,
};

async function getOrganizationIfPresent(
  orgId: string,
  trx?: Knex.Transaction,
) {
  const org = await getOrganizationById(orgId, trx);

  if (!org) {
    throw new Error("ACTIVE_ORG_CONTEXT_REQUIRED");
  }

  return org;
}

function getBenefitUsageAuditAction(
  eventType: BenefitUsageLedger["eventType"],
) {
  if (eventType === "CONSUME") {
    return "benefit_usage.consume" as const;
  }

  if (eventType === "RELEASE") {
    return "benefit_usage.release" as const;
  }

  if (eventType === "ADJUST") {
    return "benefit_usage.adjust" as const;
  }

  return "benefit_usage.reset" as const;
}

function addMonthsUtc(date: Date, months: number) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const seconds = date.getUTCSeconds();
  const milliseconds = date.getUTCMilliseconds();

  const targetFirstDay = new Date(
    Date.UTC(year, month + months, 1, hours, minutes, seconds, milliseconds),
  );

  const lastDayOfTargetMonth = new Date(
    Date.UTC(
      targetFirstDay.getUTCFullYear(),
      targetFirstDay.getUTCMonth() + 1,
      0,
    ),
  ).getUTCDate();

  targetFirstDay.setUTCDate(Math.min(day, lastDayOfTargetMonth));

  return targetFirstDay;
}

function getQuotaWindowPeriod(input: {
  enrollment: Pick<EmployeeBenefitEnrollment, "validFrom" | "validUntil">;
  program: Pick<BenefitProgram, "quotaPeriodUnit">;
  at: Date;
}) {
  const { enrollment, program, at } = input;
  const periodMonths = BENEFIT_QUOTA_PERIOD_MONTHS[program.quotaPeriodUnit];

  if (at < enrollment.validFrom || at > enrollment.validUntil) {
    throw new Error("BENEFIT_ENROLLMENT_INACTIVE");
  }

  let windowStartsAt = enrollment.validFrom;
  let windowEndsAt = addMonthsUtc(windowStartsAt, periodMonths);

  while (windowEndsAt <= at && windowEndsAt < enrollment.validUntil) {
    windowStartsAt = windowEndsAt;
    windowEndsAt = addMonthsUtc(windowStartsAt, periodMonths);
  }

  if (windowEndsAt > enrollment.validUntil) {
    windowEndsAt = enrollment.validUntil;
  }

  if (windowEndsAt <= windowStartsAt) {
    throw new Error("BENEFIT_QUOTA_WINDOW_RANGE_INVALID");
  }

  return {
    windowStartsAt,
    windowEndsAt,
  };
}

async function closeExpiredQuotaWindowsForEnrollment(input: {
  orgId: string;
  enrollmentId: string;
  now: Date;
  trx: Knex.Transaction;
}) {
  await input
    .trx("BenefitQuotaWindow")
    .where({
      orgId: input.orgId,
      enrollmentId: input.enrollmentId,
      status: "ACTIVE",
    })
    .andWhere("windowEndsAt", "<", input.now)
    .update({
      status: "CLOSED",
      updatedAt: input.now,
    });
}

export async function ensureCurrentQuotaWindowForEnrollment(input: {
  orgId: string;
  enrollment: EmployeeBenefitEnrollment;
  program: BenefitProgram;
  now: Date;
  trx: Knex.Transaction;
}): Promise<BenefitQuotaWindow> {
  await closeExpiredQuotaWindowsForEnrollment({
    orgId: input.orgId,
    enrollmentId: input.enrollment.id,
    now: input.now,
    trx: input.trx,
  });

  const activeWindow = await getActiveBenefitQuotaWindowForEnrollmentForUpdate(
    input.orgId,
    input.enrollment.id,
    input.now,
    input.trx,
  );

  if (activeWindow) {
    return activeWindow;
  }

  const period = getQuotaWindowPeriod({
    enrollment: input.enrollment,
    program: input.program,
    at: input.now,
  });

  const existingWindow =
    await findBenefitQuotaWindowForEnrollmentPeriodForUpdate(
      input.orgId,
      input.enrollment.id,
      period.windowStartsAt,
      period.windowEndsAt,
      input.trx,
    );

  if (existingWindow) {
    if (existingWindow.status !== "ACTIVE") {
      const reopened = await updateBenefitQuotaWindow(
        input.orgId,
        existingWindow.id,
        {
          status: "ACTIVE",
        },
        input.trx,
      );

      if (!reopened) {
        throw new Error("BENEFIT_QUOTA_WINDOW_NOT_FOUND");
      }

      return reopened;
    }

    return existingWindow;
  }

  const now = new Date();

  return createBenefitQuotaWindow(
    {
      id: randomUUID(),
      orgId: input.orgId,
      programId: input.program.id,
      enrollmentId: input.enrollment.id,
      memberMembershipId: input.enrollment.memberMembershipId,
      windowStartsAt: period.windowStartsAt,
      windowEndsAt: period.windowEndsAt,
      sessionsAllowed: input.program.sessionsAllowed,
      sessionsUsed: 0,
      rolloverPolicy: input.program.rolloverPolicy,
      rolloverSessions: 0,
      rolloverFromWindowId: null,
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    },
    input.trx,
  );
}

async function writeBenefitUsageLedger(input: {
  orgId: string;
  enrollment: EmployeeBenefitEnrollment;
  quotaWindowId: string | null;
  appointmentId: string | null;
  eventType: BenefitUsageLedger["eventType"];
  quantity: number;
  balanceAfter: number;
  reason: string | null;
  metadata: Record<string, unknown>;
  actor?: AuditActor | null;
  trx: Knex.Transaction;
}): Promise<BenefitUsageLedger> {
  const now = new Date();

  const entry = await createBenefitUsageLedgerEntry(
    {
      id: randomUUID(),
      orgId: input.orgId,
      enrollmentId: input.enrollment.id,
      quotaWindowId: input.quotaWindowId,
      programId: input.enrollment.programId,
      memberMembershipId: input.enrollment.memberMembershipId,
      appointmentId: input.appointmentId,
      eventType: input.eventType,
      quantity: input.quantity,
      balanceAfter: input.balanceAfter,
      reason: input.reason,
      metadata: input.metadata,
      createdAt: now,
      createdByUserId: input.actor?.userId ?? null,
      createdByMembershipId: input.actor?.membershipId ?? null,
    },
    input.trx,
  );

  await writeAuditLog(
    {
      orgId: input.orgId,
      actor: input.actor ?? null,
      action: getBenefitUsageAuditAction(input.eventType),
      targetType: "BenefitUsageLedger",
      targetId: entry.id,
      metadata: {
        enrollmentId: entry.enrollmentId,
        quotaWindowId: entry.quotaWindowId,
        programId: entry.programId,
        memberMembershipId: entry.memberMembershipId,
        appointmentId: entry.appointmentId,
        eventType: entry.eventType,
        quantity: entry.quantity,
        balanceAfter: entry.balanceAfter,
        reason: entry.reason,
      },
    },
    input.trx,
  );

  return entry;
}


export async function listBenefitUsageLedgerForEnrollment(
  orgId: string,
  enrollmentId: string,
): Promise<BenefitUsageLedger[]> {
  await assertConsumerOrganization(orgId);

  const enrollment = await getBenefitEnrollmentSummaryById(orgId, enrollmentId);

  if (!enrollment) {
    throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
  }

  return listBenefitUsageLedgerEntriesForEnrollment(orgId, enrollmentId);
}


export async function consumeBenefitEnrollmentForBooking(
  orgId: string,
  memberMembershipId: string,
  trx: Knex.Transaction,
  appointmentId?: string | null,
): Promise<BenefitEnrollmentSummary | null> {
  const org = await getOrganizationIfPresent(orgId, trx);

  if (!isConsumerOrganizationType(org.type)) {
    return null;
  }

  const enrollment =
    await getSelectedBookableEmployeeBenefitEnrollmentForUpdate(
      orgId,
      memberMembershipId,
      DEFAULT_BENEFIT_SELECTION_STRATEGY,
      trx,
    );

  if (!enrollment) {
    throw new Error("BENEFIT_ENROLLMENT_REQUIRED");
  }

  if (!enrollment.isActive) {
    throw new Error("BENEFIT_ENROLLMENT_INACTIVE");
  }

  const program = await getBenefitProgramById(orgId, enrollment.programId, trx);

  if (!program || !program.isActive) {
    throw new Error("BENEFIT_PROGRAM_INACTIVE");
  }

  assertRolloverPolicy(program.rolloverPolicy);

  const now = new Date();

  if (enrollment.validFrom > now || enrollment.validUntil < now) {
    throw new Error("BENEFIT_ENROLLMENT_INACTIVE");
  }

  const quotaWindow = await ensureCurrentQuotaWindowForEnrollment({
    orgId,
    enrollment,
    program,
    now,
    trx,
  });

  if (quotaWindow.status !== "ACTIVE") {
    throw new Error("BENEFIT_QUOTA_WINDOW_INACTIVE");
  }

  if (quotaWindow.windowStartsAt > now || quotaWindow.windowEndsAt < now) {
    throw new Error("BENEFIT_QUOTA_WINDOW_INACTIVE");
  }

  if (quotaWindow.sessionsUsed >= quotaWindow.sessionsAllowed) {
    throw new Error("BENEFIT_ENROLLMENT_EXHAUSTED");
  }

  const nextWindowSessionsUsed = quotaWindow.sessionsUsed + 1;
  const windowBalanceAfter = Math.max(
    quotaWindow.sessionsAllowed - nextWindowSessionsUsed,
    0,
  );

  const updatedWindow = await updateBenefitQuotaWindow(
    orgId,
    quotaWindow.id,
    {
      sessionsUsed: nextWindowSessionsUsed,
    },
    trx,
  );

  if (!updatedWindow) {
    throw new Error("BENEFIT_QUOTA_WINDOW_NOT_FOUND");
  }

  const nextEnrollmentSessionsUsed = enrollment.sessionsUsed + 1;

  const updatedEnrollment = await updateEmployeeBenefitEnrollment(
    orgId,
    enrollment.id,
    {
      sessionsUsed: nextEnrollmentSessionsUsed,
    },
    trx,
  );

  if (!updatedEnrollment) {
    throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
  }

  await writeBenefitUsageLedger({
    orgId,
    enrollment,
    quotaWindowId: quotaWindow.id,
    appointmentId: appointmentId ?? null,
    eventType: "CONSUME",
    quantity: 1,
    balanceAfter: windowBalanceAfter,
    reason: "booking.consume",
    metadata: {
      selectionStrategy: DEFAULT_BENEFIT_SELECTION_STRATEGY,
      quotaPeriodUnit: program.quotaPeriodUnit,
      windowStartsAt: quotaWindow.windowStartsAt.toISOString(),
      windowEndsAt: quotaWindow.windowEndsAt.toISOString(),
      previousWindowSessionsUsed: quotaWindow.sessionsUsed,
      windowSessionsUsed: nextWindowSessionsUsed,
      previousEnrollmentSessionsUsed: enrollment.sessionsUsed,
      enrollmentSessionsUsed: nextEnrollmentSessionsUsed,
      rolloverPolicy: quotaWindow.rolloverPolicy,
      rolloverSessions: quotaWindow.rolloverSessions,
    },
    actor: {
      userId: null,
      membershipId: memberMembershipId,
    },
    trx,
  });

  const summary = await getBenefitEnrollmentSummaryById(
    orgId,
    enrollment.id,
    trx,
  );

  if (!summary) {
    throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
  }

  publishBenefitPlatformChange({
    orgId,
    enrollmentId: summary.id,
    programId: summary.programId,
    memberMembershipId: summary.memberMembershipId,
    appointmentId: appointmentId ?? null,
    eventType: "quota_consumed",
    actor: { userId: null, membershipId: memberMembershipId },
  });

  return summary;
}

async function findConsumableLedgerForRelease(input: {
  benefitEnrollmentId: string;
  appointmentId?: string | null;
  trx: Knex.Transaction;
}): Promise<BenefitUsageLedger | null> {
  const consumeQuery = input
    .trx<BenefitUsageLedger>("BenefitUsageLedger")
    .where({
      enrollmentId: input.benefitEnrollmentId,
      eventType: "CONSUME",
    })
    .orderBy("createdAt", "desc")
    .orderBy("id", "desc");

  if (input.appointmentId) {
    consumeQuery.andWhere({ appointmentId: input.appointmentId });
  }

  const consumeEntries = await consumeQuery;

  for (const consumeEntry of consumeEntries) {
    const releaseQuery = input
      .trx<BenefitUsageLedger>("BenefitUsageLedger")
      .where({
        enrollmentId: input.benefitEnrollmentId,
        eventType: "RELEASE",
      })
      .andWhere("createdAt", ">=", consumeEntry.createdAt);

    if (input.appointmentId) {
      releaseQuery.andWhere({ appointmentId: input.appointmentId });
    } else if (consumeEntry.appointmentId) {
      releaseQuery.andWhere({ appointmentId: consumeEntry.appointmentId });
    }

    const releaseEntry = await releaseQuery.first();

    if (!releaseEntry) {
      return consumeEntry;
    }
  }

  return null;
}

export async function releaseConsumedBenefitEnrollmentById(
  benefitEnrollmentId: string | null,
  trx: Knex.Transaction,
  appointmentId?: string | null,
): Promise<void> {
  if (!benefitEnrollmentId) {
    return;
  }

  const enrollment = await trx<EmployeeBenefitEnrollment>(
    "EmployeeBenefitEnrollment",
  )
    .where({ id: benefitEnrollmentId })
    .forUpdate()
    .first();

  if (!enrollment) {
    return;
  }

  const consumeLedger = await findConsumableLedgerForRelease({
    benefitEnrollmentId,
    appointmentId: appointmentId ?? null,
    trx,
  });

  if (!consumeLedger) {
    return;
  }

  let quotaWindow: BenefitQuotaWindow | null = null;

  if (consumeLedger.quotaWindowId) {
    quotaWindow =
      (await trx<BenefitQuotaWindow>("BenefitQuotaWindow")
        .where({
          id: consumeLedger.quotaWindowId,
          orgId: enrollment.orgId,
        })
        .forUpdate()
        .first()) ?? null;
  }

  if (!quotaWindow) {
    quotaWindow = await getActiveBenefitQuotaWindowForEnrollmentForUpdate(
      enrollment.orgId,
      enrollment.id,
      new Date(),
      trx,
    );
  }

  if (!quotaWindow || quotaWindow.sessionsUsed <= 0) {
    return;
  }

  const nextWindowSessionsUsed = quotaWindow.sessionsUsed - 1;
  const windowBalanceAfter = getBenefitQuotaWindowSessionsRemaining({
    sessionsAllowed: quotaWindow.sessionsAllowed,
    sessionsUsed: nextWindowSessionsUsed,
  });

  await updateBenefitQuotaWindow(
    enrollment.orgId,
    quotaWindow.id,
    {
      sessionsUsed: nextWindowSessionsUsed,
    },
    trx,
  );

  const nextEnrollmentSessionsUsed = Math.max(enrollment.sessionsUsed - 1, 0);

  await updateEmployeeBenefitEnrollment(
    enrollment.orgId,
    enrollment.id,
    {
      sessionsUsed: nextEnrollmentSessionsUsed,
    },
    trx,
  );

  await writeBenefitUsageLedger({
    orgId: enrollment.orgId,
    enrollment,
    quotaWindowId: quotaWindow.id,
    appointmentId: appointmentId ?? consumeLedger.appointmentId ?? null,
    eventType: "RELEASE",
    quantity: -1,
    balanceAfter: windowBalanceAfter,
    reason: "booking.release",
    metadata: {
      consumeLedgerId: consumeLedger.id,
      previousWindowSessionsUsed: quotaWindow.sessionsUsed,
      windowSessionsUsed: nextWindowSessionsUsed,
      previousEnrollmentSessionsUsed: enrollment.sessionsUsed,
      enrollmentSessionsUsed: nextEnrollmentSessionsUsed,
      windowStartsAt: quotaWindow.windowStartsAt.toISOString(),
      windowEndsAt: quotaWindow.windowEndsAt.toISOString(),
    },
    actor: null,
    trx,
  });

  publishBenefitPlatformChange({
    orgId: enrollment.orgId,
    enrollmentId: enrollment.id,
    programId: enrollment.programId,
    memberMembershipId: enrollment.memberMembershipId,
    appointmentId: appointmentId ?? consumeLedger.appointmentId ?? null,
    eventType: "quota_released",
    actor: null,
  });
}
