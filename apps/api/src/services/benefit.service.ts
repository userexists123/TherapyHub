import { randomUUID } from "crypto";
import type { Knex } from "knex";
import { getDb } from "../db/knex";
import {
  createBenefitProgram,
  getBenefitProgramById,
  listBenefitProgramsByOrg,
  updateBenefitProgram,
} from "../models/benefitProgram.model";
import {
  createBenefitQuotaWindow,
  findBenefitQuotaWindowForEnrollmentPeriodForUpdate,
  getActiveBenefitQuotaWindowForEnrollmentForUpdate,
  updateBenefitQuotaWindow,
} from "../models/benefitQuotaWindow.model";
import {
  clearSelectedBenefitEnrollmentsForMember,
  createEmployeeBenefitEnrollment,
  deleteEmployeeBenefitEnrollment,
  getBenefitEnrollmentSummaryById,
  getEmployeeBenefitEnrollmentByIdForUpdate,
  getEmployeeBenefitEnrollmentByMemberAndProgram,
  getSelectedBookableEmployeeBenefitEnrollmentForUpdate,
  listBenefitEnrollmentSummariesByMemberMembershipId,
  listBenefitEnrollmentSummariesByOrg,
  updateEmployeeBenefitEnrollment,
} from "../models/employeeBenefitEnrollment.model";
import {
  createBenefitUsageLedgerEntry,
  listBenefitUsageLedgerEntriesForEnrollment,
} from "../models/benefitUsageLedger.model";
import {
  getMembershipById,
  listOrgMembersByRole,
  type OrgMemberDirectoryItem,
} from "../models/membership.model";
import {
  getOrganizationById,
  isConsumerOrganizationType,
} from "../models/organization.model";
import { hasRole } from "../auth/roles";
import type {
  BenefitEnrollmentSummary,
  BenefitProgram,
  BenefitProgramSelectionStrategy,
  BenefitQuotaPeriodUnit,
  BenefitQuotaWindow,
  BenefitRolloverPolicy,
  BenefitUsageLedger,
  CurrentMemberBenefitSummary,
  EmployeeBenefitEnrollment,
} from "../types/benefits";
import {
  getBenefitQuotaWindowSessionsRemaining,
  isBenefitEnrollmentBookable,
} from "../types/benefits";
import { writeAuditLog, type AuditActor } from "./auditLog.service";
import { publishBenefitChanged } from "../realtime/publishers";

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

export type AssignBenefitEnrollmentInput = {
  memberMembershipId: string;
  programId: string;
  selected?: boolean;
};

export type SelectBenefitEnrollmentInput = {
  enrollmentId: string;
};

export type ConsumerOrgPrivacySafeAnalytics = {
  members: {
    totalMembers: number;
    enrolledMembers: number;
    activeUsers: number;
    activeEnrollments: number;
    inactiveEnrollments: number;
  };
  benefits: {
    totalPrograms: number;
    activePrograms: number;
    totalSessionsAllowed: number;
    totalSessionsUsed: number;
    totalSessionsRemaining: number;
    utilizationRate: number;
  };
  appointments: {
    totalAppointments: number;
    pendingAppointments: number;
    confirmedAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    declinedAppointments: number;
    noShowAppointments: number;
    benefitBackedAppointments: number;
    personalOrUnfundedAppointments: number;
    uniqueMembersWithBookings: number;
    upcomingAppointments: number;
    cancelledVsCompletedRate: number;
  };
  programUsage: ProgramUsageAnalytics[];
  monthlyTrend: MonthlyUsageTrend[];
  anonymizedCategoryTrends: AnonymizedCategoryTrend[];
};

export type ProgramUsageAnalytics = {
  programId: string;
  programName: string;
  programPriority: number;
  activeEnrollments: number;
  totalSessionsAllowed: number;
  totalSessionsUsed: number;
  totalSessionsRemaining: number;
  utilizationRate: number;
};

export type MonthlyUsageTrend = {
  month: string;
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  benefitBackedAppointments: number;
  personalOrUnfundedAppointments: number;
};

export type AnonymizedCategoryTrend = {
  category: string;
  value: string;
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
};

type AppointmentAggregateStats = {
  totalAppointments: number;
  pendingAppointments: number;
  confirmedAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  declinedAppointments: number;
  noShowAppointments: number;
  benefitBackedAppointments: number;
  uniqueMembersWithBookings: number;
  upcomingAppointments: number;
};

const DEFAULT_BENEFIT_SELECTION_STRATEGY: BenefitProgramSelectionStrategy =
  "USER_SELECTED";

const BENEFIT_QUOTA_PERIOD_MONTHS: Record<BenefitQuotaPeriodUnit, number> = {
  ANNUAL: 12,
  QUARTERLY: 3,
  MONTHLY: 1,
};

function publishBenefitPlatformChange(input: {
  orgId: string;
  enrollmentId?: string;
  programId?: string;
  memberMembershipId?: string;
  appointmentId?: string | null;
  eventType:
    | "program_changed"
    | "enrollment_changed"
    | "quota_consumed"
    | "quota_released";
  actor?: AuditActor | null;
}) {
  publishBenefitChanged({
    orgId: input.orgId,
    enrollmentId: input.enrollmentId,
    programId: input.programId,
    memberMembershipId: input.memberMembershipId,
    appointmentId: input.appointmentId,
    eventType: input.eventType,
    actor: {
      userId: input.actor?.userId ?? null,
      membershipId: input.actor?.membershipId ?? null,
      orgId: input.orgId,
    },
  });
}

async function assertConsumerOrganization(
  orgId: string,
  trx?: Knex.Transaction,
) {
  const org = await getOrganizationById(orgId, trx);

  if (!org || !isConsumerOrganizationType(org.type)) {
    throw new Error("CONSUMER_ORG_REQUIRED");
  }

  return org;
}

async function getOrganizationIfPresent(orgId: string, trx?: Knex.Transaction) {
  const org = await getOrganizationById(orgId, trx);

  if (!org) {
    throw new Error("ACTIVE_ORG_CONTEXT_REQUIRED");
  }

  return org;
}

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

function assertRolloverPolicy(rolloverPolicy: BenefitRolloverPolicy) {
  if (rolloverPolicy !== "NO_ROLLOVER") {
    throw new Error("BENEFIT_ROLLOVER_POLICY_UNSUPPORTED");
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

function toSafeNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toUtilizationRate(used: number, allowed: number): number {
  if (allowed <= 0) {
    return 0;
  }

  return Math.round((used / allowed) * 1000) / 10;
}

function toMonthKey(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function getUtcMonthStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function getRecentMonthKeys(now: Date, count: number): string[] {
  const months: string[] = [];
  const cursor = getUtcMonthStart(now);
  cursor.setUTCMonth(cursor.getUTCMonth() - (count - 1));

  for (let index = 0; index < count; index += 1) {
    months.push(toMonthKey(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return months;
}

function isEnrollmentInCurrentQuotaWindow(
  enrollment: BenefitEnrollmentSummary,
) {
  return (
    !!enrollment.currentQuotaWindowId &&
    !!enrollment.currentWindowStartsAt &&
    !!enrollment.currentWindowEndsAt
  );
}

function compareBenefitEnrollmentSelection(
  left: BenefitEnrollmentSummary,
  right: BenefitEnrollmentSummary,
) {
  const leftSelectedAt = left.selectedAt?.getTime() ?? 0;
  const rightSelectedAt = right.selectedAt?.getTime() ?? 0;

  if (leftSelectedAt !== rightSelectedAt) {
    return rightSelectedAt - leftSelectedAt;
  }

  if (left.programPriority !== right.programPriority) {
    return right.programPriority - left.programPriority;
  }

  const leftWindowEnd =
    left.currentWindowEndsAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const rightWindowEnd =
    right.currentWindowEndsAt?.getTime() ?? Number.MAX_SAFE_INTEGER;

  if (leftWindowEnd !== rightWindowEnd) {
    return leftWindowEnd - rightWindowEnd;
  }

  return left.programName.localeCompare(right.programName);
}

function buildBenefitFundingChoices(input: {
  enrollments: BenefitEnrollmentSummary[];
  selectedEnrollment: BenefitEnrollmentSummary | null;
}) {
  const hasAnyEnrollment = input.enrollments.length > 0;
  const hasCurrentWindow = input.enrollments.some(
    isEnrollmentInCurrentQuotaWindow,
  );
  const hasBookableEnrollment = !!input.selectedEnrollment;

  let orgBenefitReason: string | null = null;

  if (!hasAnyEnrollment) {
    orgBenefitReason = "No active benefit program is assigned to this account.";
  } else if (!hasCurrentWindow) {
    orgBenefitReason = "No current benefit quota window is available.";
  } else if (!hasBookableEnrollment) {
    orgBenefitReason =
      "Your available benefit sessions are exhausted or inactive.";
  }

  return [
    {
      type: "ORG_BENEFIT" as const,
      label: input.selectedEnrollment
        ? `Use ${input.selectedEnrollment.programName}`
        : "Use organization benefit",
      available: hasBookableEnrollment,
      reason: orgBenefitReason,
      enrollmentId: input.selectedEnrollment?.id ?? null,
      programId: input.selectedEnrollment?.programId ?? null,
      programName: input.selectedEnrollment?.programName ?? null,
      sessionsRemaining:
        input.selectedEnrollment?.currentWindowSessionsRemaining ?? null,
      windowStartsAt: input.selectedEnrollment?.currentWindowStartsAt ?? null,
      windowEndsAt: input.selectedEnrollment?.currentWindowEndsAt ?? null,
    },
    {
      type: "PERSONAL" as const,
      label: "Book personally / self-pay",
      available: true,
      reason: null,
      enrollmentId: null,
      programId: null,
      programName: null,
      sessionsRemaining: null,
      windowStartsAt: null,
      windowEndsAt: null,
    },
  ];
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

async function ensureCurrentQuotaWindowForEnrollment(input: {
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

export async function listConsumerOrgMembers(
  orgId: string,
): Promise<OrgMemberDirectoryItem[]> {
  await assertConsumerOrganization(orgId);
  return listOrgMembersByRole(orgId, "Member");
}

export async function listBenefitEnrollmentsForOrg(
  orgId: string,
): Promise<BenefitEnrollmentSummary[]> {
  await assertConsumerOrganization(orgId);
  return listBenefitEnrollmentSummariesByOrg(orgId);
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

async function getConsumerOrgAppointmentAggregateStatsForAnalytics(
  orgId: string,
): Promise<AppointmentAggregateStats> {
  const db = getDb();
  const now = new Date();

  const row = await db("Appointment as appointment")
    .join(
      "OrgMembership as recipientMembership",
      "recipientMembership.id",
      "appointment.recipientMembershipId",
    )
    .where("recipientMembership.orgId", orgId)
    .first({
      totalAppointments: db.raw("count(appointment.id)"),
      pendingAppointments: db.raw(
        "sum(case when appointment.status = 'pending' then 1 else 0 end)",
      ),
      confirmedAppointments: db.raw(
        "sum(case when appointment.status = 'confirmed' then 1 else 0 end)",
      ),
      completedAppointments: db.raw(
        "sum(case when appointment.status = 'completed' then 1 else 0 end)",
      ),
      cancelledAppointments: db.raw(
        "sum(case when appointment.status = 'cancelled' then 1 else 0 end)",
      ),
      declinedAppointments: db.raw(
        "sum(case when appointment.status = 'declined' then 1 else 0 end)",
      ),
      noShowAppointments: db.raw(
        "sum(case when appointment.status = 'no_show' then 1 else 0 end)",
      ),
      benefitBackedAppointments: db.raw(
        "sum(case when appointment.\"bookingFundingType\" = 'ORG_BENEFIT' then 1 else 0 end)",
      ),
      uniqueMembersWithBookings: db.raw(
        'count(distinct appointment."recipientMembershipId")',
      ),
      upcomingAppointments: db.raw(
        `sum(
          case
            when appointment.status in ('pending', 'confirmed')
             and appointment."startsAt" >= ?
            then 1
            else 0
          end
        )`,
        [now],
      ),
    });

  return {
    totalAppointments: toSafeNumber(row?.totalAppointments),
    pendingAppointments: toSafeNumber(row?.pendingAppointments),
    confirmedAppointments: toSafeNumber(row?.confirmedAppointments),
    completedAppointments: toSafeNumber(row?.completedAppointments),
    cancelledAppointments: toSafeNumber(row?.cancelledAppointments),
    declinedAppointments: toSafeNumber(row?.declinedAppointments),
    noShowAppointments: toSafeNumber(row?.noShowAppointments),
    benefitBackedAppointments: toSafeNumber(row?.benefitBackedAppointments),
    uniqueMembersWithBookings: toSafeNumber(row?.uniqueMembersWithBookings),
    upcomingAppointments: toSafeNumber(row?.upcomingAppointments),
  };
}

async function getProgramUsageAnalytics(
  orgId: string,
  now: Date,
): Promise<ProgramUsageAnalytics[]> {
  const db = getDb();

  const rows = await db("BenefitProgram as program")
    .leftJoin(
      "EmployeeBenefitEnrollment as enrollment",
      function joinEnrollment(this: Knex.JoinClause) {
        this.on("enrollment.programId", "=", "program.id").andOn(
          "enrollment.orgId",
          "=",
          "program.orgId",
        );
      },
    )
    .leftJoin(
      "BenefitQuotaWindow as quotaWindow",
      function joinQuotaWindow(this: Knex.JoinClause) {
        this.on("quotaWindow.programId", "=", "program.id")
          .andOn("quotaWindow.orgId", "=", "program.orgId")
          .andOn("quotaWindow.enrollmentId", "=", "enrollment.id")
          .andOnVal("quotaWindow.status", "=", "ACTIVE")
          .andOn("quotaWindow.windowStartsAt", "<=", db.raw("?", [now]))
          .andOn("quotaWindow.windowEndsAt", ">=", db.raw("?", [now]));
      },
    )
    .where("program.orgId", orgId)
    .groupBy("program.id", "program.name", "program.priority")
    .orderBy("program.priority", "desc")
    .orderBy("program.name", "asc")
    .select({
      programId: "program.id",
      programName: "program.name",
      programPriority: "program.priority",
      activeEnrollments: db.raw(
        `count(
          distinct case
            when enrollment."isActive" = true
             and enrollment."validFrom" <= ?
             and enrollment."validUntil" >= ?
            then enrollment.id
            else null
          end
        )`,
        [now, now],
      ),
      totalSessionsAllowed: db.raw(
        'coalesce(sum(quotaWindow."sessionsAllowed"), 0)',
      ),
      totalSessionsUsed: db.raw('coalesce(sum(quotaWindow."sessionsUsed"), 0)'),
    });

  return rows.map((row) => {
    const totalSessionsAllowed = toSafeNumber(row.totalSessionsAllowed);
    const totalSessionsUsed = toSafeNumber(row.totalSessionsUsed);

    return {
      programId: String(row.programId),
      programName: String(row.programName),
      programPriority: toSafeNumber(row.programPriority),
      activeEnrollments: toSafeNumber(row.activeEnrollments),
      totalSessionsAllowed,
      totalSessionsUsed,
      totalSessionsRemaining: Math.max(
        totalSessionsAllowed - totalSessionsUsed,
        0,
      ),
      utilizationRate: toUtilizationRate(
        totalSessionsUsed,
        totalSessionsAllowed,
      ),
    };
  });
}

async function getMonthlyUsageTrend(
  orgId: string,
  now: Date,
): Promise<MonthlyUsageTrend[]> {
  const db = getDb();
  const monthKeys = getRecentMonthKeys(now, 12);
  const start = getUtcMonthStart(now);
  start.setUTCMonth(start.getUTCMonth() - 11);

  const rows = await db("Appointment as appointment")
    .join(
      "OrgMembership as recipientMembership",
      "recipientMembership.id",
      "appointment.recipientMembershipId",
    )
    .where("recipientMembership.orgId", orgId)
    .andWhere("appointment.startsAt", ">=", start)
    .groupByRaw("date_trunc('month', appointment.\"startsAt\")")
    .orderByRaw("date_trunc('month', appointment.\"startsAt\") asc")
    .select({
      month: db.raw("date_trunc('month', appointment.\"startsAt\")"),
      totalAppointments: db.raw("count(appointment.id)"),
      completedAppointments: db.raw(
        "sum(case when appointment.status = 'completed' then 1 else 0 end)",
      ),
      cancelledAppointments: db.raw(
        "sum(case when appointment.status = 'cancelled' then 1 else 0 end)",
      ),
      benefitBackedAppointments: db.raw(
        "sum(case when appointment.\"bookingFundingType\" = 'ORG_BENEFIT' then 1 else 0 end)",
      ),
      personalOrUnfundedAppointments: db.raw(
        "sum(case when appointment.\"bookingFundingType\" <> 'ORG_BENEFIT' then 1 else 0 end)",
      ),
    });

  const rowsByMonth = new Map(
    rows.map((row) => [
      toMonthKey(row.month as Date | string),
      {
        month: toMonthKey(row.month as Date | string),
        totalAppointments: toSafeNumber(row.totalAppointments),
        completedAppointments: toSafeNumber(row.completedAppointments),
        cancelledAppointments: toSafeNumber(row.cancelledAppointments),
        benefitBackedAppointments: toSafeNumber(row.benefitBackedAppointments),
        personalOrUnfundedAppointments: toSafeNumber(
          row.personalOrUnfundedAppointments,
        ),
      },
    ]),
  );

  return monthKeys.map(
    (month) =>
      rowsByMonth.get(month) ?? {
        month,
        totalAppointments: 0,
        completedAppointments: 0,
        cancelledAppointments: 0,
        benefitBackedAppointments: 0,
        personalOrUnfundedAppointments: 0,
      },
  );
}

type ConsumerOrgMemberAggregateStats = {
  totalMembers: number;
};

type ConsumerOrgBenefitProgramAggregateStats = {
  totalPrograms: number;
  activePrograms: number;
};

type ConsumerOrgBenefitEnrollmentAggregateStats = {
  enrolledMembers: number;
  activeEnrollments: number;
  inactiveEnrollments: number;
};

type ConsumerOrgBenefitQuotaAggregateStats = {
  totalSessionsAllowed: number;
  totalSessionsUsed: number;
};

async function getConsumerOrgMemberAggregateStatsForAnalytics(
  orgId: string,
): Promise<ConsumerOrgMemberAggregateStats> {
  const db = getDb();

  const row = await db("OrgMembership as membership")
    .where("membership.orgId", orgId)
    .first({
      totalMembers: db.raw("count(membership.id)"),
    });

  return {
    totalMembers: toSafeNumber(row?.totalMembers),
  };
}

async function getConsumerOrgBenefitProgramAggregateStatsForAnalytics(
  orgId: string,
): Promise<ConsumerOrgBenefitProgramAggregateStats> {
  const db = getDb();

  const row = await db("BenefitProgram as program")
    .where("program.orgId", orgId)
    .first({
      totalPrograms: db.raw("count(program.id)"),
      activePrograms: db.raw(
        "sum(case when program.\"isActive\" = true then 1 else 0 end)",
      ),
    });

  return {
    totalPrograms: toSafeNumber(row?.totalPrograms),
    activePrograms: toSafeNumber(row?.activePrograms),
  };
}

async function getConsumerOrgBenefitEnrollmentAggregateStatsForAnalytics(
  orgId: string,
): Promise<ConsumerOrgBenefitEnrollmentAggregateStats> {
  const db = getDb();
  const now = new Date();

  const row = await db("EmployeeBenefitEnrollment as enrollment")
    .where("enrollment.orgId", orgId)
    .first({
      enrolledMembers: db.raw(
        'count(distinct enrollment."memberMembershipId")',
      ),
      activeEnrollments: db.raw(
        `sum(
          case
            when enrollment."isActive" = true
             and enrollment."validFrom" <= ?
             and enrollment."validUntil" >= ?
            then 1
            else 0
          end
        )`,
        [now, now],
      ),
      inactiveEnrollments: db.raw(
        `sum(
          case
            when enrollment."isActive" = false
              or enrollment."validFrom" > ?
              or enrollment."validUntil" < ?
            then 1
            else 0
          end
        )`,
        [now, now],
      ),
    });

  return {
    enrolledMembers: toSafeNumber(row?.enrolledMembers),
    activeEnrollments: toSafeNumber(row?.activeEnrollments),
    inactiveEnrollments: toSafeNumber(row?.inactiveEnrollments),
  };
}

async function getConsumerOrgBenefitQuotaAggregateStatsForAnalytics(
  orgId: string,
): Promise<ConsumerOrgBenefitQuotaAggregateStats> {
  const db = getDb();
  const now = new Date();

  const row = await db("BenefitQuotaWindow as quotaWindow")
    .where("quotaWindow.orgId", orgId)
    .andWhere("quotaWindow.status", "ACTIVE")
    .andWhere("quotaWindow.windowStartsAt", "<=", now)
    .andWhere("quotaWindow.windowEndsAt", ">=", now)
    .first({
      totalSessionsAllowed: db.raw(
        'coalesce(sum(quotaWindow."sessionsAllowed"), 0)',
      ),
      totalSessionsUsed: db.raw(
        'coalesce(sum(quotaWindow."sessionsUsed"), 0)',
      ),
    });

  return {
    totalSessionsAllowed: toSafeNumber(row?.totalSessionsAllowed),
    totalSessionsUsed: toSafeNumber(row?.totalSessionsUsed),
  };
}

async function getAnonymizedCategoryTrends(
  orgId: string,
): Promise<AnonymizedCategoryTrend[]> {
  const db = getDb();

  async function getTrendRows(input: {
    category: AnonymizedCategoryTrend["category"];
    groupByRaw: string;
    valueExpression: string;
    joinProviderOrg?: boolean;
  }): Promise<AnonymizedCategoryTrend[]> {
    let query = db("Appointment as appointment")
      .join(
        "OrgMembership as recipientMembership",
        "recipientMembership.id",
        "appointment.recipientMembershipId",
      )
      .where("recipientMembership.orgId", orgId);

    if (input.joinProviderOrg) {
      query = query.join(
        "Organization as providerOrg",
        "providerOrg.id",
        "appointment.providerOrgId",
      );
    }

    const rows = await query
      .groupByRaw(input.groupByRaw)
      .select({
        value: db.raw(input.valueExpression),
        totalAppointments: db.raw("count(appointment.id)"),
        completedAppointments: db.raw(
          "sum(case when appointment.status = 'completed' then 1 else 0 end)",
        ),
        cancelledAppointments: db.raw(
          "sum(case when appointment.status = 'cancelled' then 1 else 0 end)",
        ),
      });

    return rows.map((row) => ({
      category: input.category,
      value: String(row.value),
      totalAppointments: toSafeNumber(row.totalAppointments),
      completedAppointments: toSafeNumber(row.completedAppointments),
      cancelledAppointments: toSafeNumber(row.cancelledAppointments),
    }));
  }

  const [sessionModeRows, fundingTypeRows, providerTypeRows] =
    await Promise.all([
      getTrendRows({
        category: "session_mode",
        groupByRaw: 'appointment."sessionMode"',
        valueExpression: 'appointment."sessionMode"',
      }),
      getTrendRows({
        category: "funding_type",
        groupByRaw: 'appointment."bookingFundingType"',
        valueExpression: 'appointment."bookingFundingType"',
      }),
      getTrendRows({
        category: "provider_type",
        groupByRaw: "providerOrg.type",
        valueExpression: "providerOrg.type",
        joinProviderOrg: true,
      }),
    ]);

  return [...sessionModeRows, ...fundingTypeRows, ...providerTypeRows];
}

export async function getConsumerOrgPrivacySafeAnalytics(
  orgId: string,
): Promise<ConsumerOrgPrivacySafeAnalytics> {
  await assertConsumerOrganization(orgId);

  const now = new Date();

  const [
    memberStats,
    enrollmentStats,
    programStats,
    quotaStats,
    appointmentStats,
    programUsage,
    monthlyTrend,
    anonymizedCategoryTrends,
  ] = await Promise.all([
    getConsumerOrgMemberAggregateStatsForAnalytics(orgId),
    getConsumerOrgBenefitEnrollmentAggregateStatsForAnalytics(orgId),
    getConsumerOrgBenefitProgramAggregateStatsForAnalytics(orgId),
    getConsumerOrgBenefitQuotaAggregateStatsForAnalytics(orgId),
    getConsumerOrgAppointmentAggregateStatsForAnalytics(orgId),
    getProgramUsageAnalytics(orgId, now),
    getMonthlyUsageTrend(orgId, now),
    getAnonymizedCategoryTrends(orgId),
  ]);

  const totalSessionsRemaining = Math.max(
    quotaStats.totalSessionsAllowed - quotaStats.totalSessionsUsed,
    0,
  );

  const personalOrUnfundedAppointments = Math.max(
    appointmentStats.totalAppointments - appointmentStats.benefitBackedAppointments,
    0,
  );

  return {
    members: {
      totalMembers: memberStats.totalMembers,
      enrolledMembers: enrollmentStats.enrolledMembers,
      activeUsers: appointmentStats.uniqueMembersWithBookings,
      activeEnrollments: enrollmentStats.activeEnrollments,
      inactiveEnrollments: enrollmentStats.inactiveEnrollments,
    },
    benefits: {
      totalPrograms: programStats.totalPrograms,
      activePrograms: programStats.activePrograms,
      totalSessionsAllowed: quotaStats.totalSessionsAllowed,
      totalSessionsUsed: quotaStats.totalSessionsUsed,
      totalSessionsRemaining,
      utilizationRate: toUtilizationRate(
        quotaStats.totalSessionsUsed,
        quotaStats.totalSessionsAllowed,
      ),
    },
    appointments: {
      totalAppointments: appointmentStats.totalAppointments,
      pendingAppointments: appointmentStats.pendingAppointments,
      confirmedAppointments: appointmentStats.confirmedAppointments,
      completedAppointments: appointmentStats.completedAppointments,
      cancelledAppointments: appointmentStats.cancelledAppointments,
      declinedAppointments: appointmentStats.declinedAppointments,
      noShowAppointments: appointmentStats.noShowAppointments,
      benefitBackedAppointments: appointmentStats.benefitBackedAppointments,
      personalOrUnfundedAppointments,
      uniqueMembersWithBookings: appointmentStats.uniqueMembersWithBookings,
      upcomingAppointments: appointmentStats.upcomingAppointments,
      cancelledVsCompletedRate: toUtilizationRate(
        appointmentStats.cancelledAppointments,
        appointmentStats.completedAppointments +
          appointmentStats.cancelledAppointments,
      ),
    },
    programUsage,
    monthlyTrend,
    anonymizedCategoryTrends,
  };
}

export async function assignBenefitEnrollmentForOrg(
  orgId: string,
  input: AssignBenefitEnrollmentInput,
  actor?: AuditActor,
): Promise<BenefitEnrollmentSummary> {
  const assignedSummary = await getDb().transaction(
    async (trx: Knex.Transaction) => {
      await assertConsumerOrganization(orgId, trx);

      const memberMembership = await getMembershipById(
        orgId,
        input.memberMembershipId,
        trx,
      );

      if (!memberMembership) {
        throw new Error("MEMBER_MEMBERSHIP_NOT_FOUND");
      }

      if (!hasRole(memberMembership.roles, "Member")) {
        throw new Error("MEMBER_MEMBERSHIP_ROLE_INVALID");
      }

      const program = await getBenefitProgramById(orgId, input.programId, trx);

      if (!program) {
        throw new Error("BENEFIT_PROGRAM_NOT_FOUND");
      }

      if (!program.isActive) {
        throw new Error("BENEFIT_PROGRAM_INACTIVE");
      }

      assertRolloverPolicy(program.rolloverPolicy);

      const existing = await getEmployeeBenefitEnrollmentByMemberAndProgram(
        orgId,
        input.memberMembershipId,
        program.id,
        trx,
      );

      const now = new Date();
      let enrollment: EmployeeBenefitEnrollment;

      if (!existing) {
        enrollment = await createEmployeeBenefitEnrollment(
          {
            id: randomUUID(),
            orgId,
            programId: program.id,
            memberMembershipId: input.memberMembershipId,
            sessionsAllowed: program.sessionsAllowed,
            sessionsUsed: 0,
            validFrom: program.validFrom,
            validUntil: program.validUntil,
            isActive: true,
            selectedAt: input.selected ? now : null,
            createdAt: now,
            updatedAt: now,
          },
          trx,
        );
      } else {
        const updated = await updateEmployeeBenefitEnrollment(
          orgId,
          existing.id,
          {
            sessionsAllowed: program.sessionsAllowed,
            validFrom: program.validFrom,
            validUntil: program.validUntil,
            isActive: true,
            selectedAt: input.selected ? now : existing.selectedAt,
          },
          trx,
        );

        if (!updated) {
          throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
        }

        enrollment = updated;
      }

      if (input.selected) {
        await clearSelectedBenefitEnrollmentsForMember(
          orgId,
          input.memberMembershipId,
          trx,
        );

        const selected = await updateEmployeeBenefitEnrollment(
          orgId,
          enrollment.id,
          {
            selectedAt: now,
          },
          trx,
        );

        if (!selected) {
          throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
        }

        enrollment = selected;
      }

      if (enrollment.validFrom <= now && enrollment.validUntil >= now) {
        await ensureCurrentQuotaWindowForEnrollment({
          orgId,
          enrollment,
          program,
          now,
          trx,
        });
      }

      const summary = await getBenefitEnrollmentSummaryById(
        orgId,
        enrollment.id,
        trx,
      );

      if (!summary) {
        throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
      }

      await writeAuditLog(
        {
          orgId,
          actor: actor ?? null,
          action: "benefit_enrollment.assigned",
          targetType: "EmployeeBenefitEnrollment",
          targetId: summary.id,
          metadata: {
            programId: summary.programId,
            programPriority: summary.programPriority,
            memberMembershipId: summary.memberMembershipId,
            sessionsAllowed: summary.sessionsAllowed,
            sessionsUsed: summary.sessionsUsed,
            selectedAt: summary.selectedAt?.toISOString() ?? null,
            validFrom: summary.validFrom.toISOString(),
            validUntil: summary.validUntil.toISOString(),
            quotaPeriodUnit: summary.quotaPeriodUnit,
            currentQuotaWindowId: summary.currentQuotaWindowId,
            currentWindowStartsAt:
              summary.currentWindowStartsAt?.toISOString() ?? null,
            currentWindowEndsAt:
              summary.currentWindowEndsAt?.toISOString() ?? null,
            currentWindowSessionsAllowed: summary.currentWindowSessionsAllowed,
            currentWindowSessionsUsed: summary.currentWindowSessionsUsed,
            currentWindowSessionsRemaining:
              summary.currentWindowSessionsRemaining,
            rolloverPolicy: summary.rolloverPolicy,
            isActive: summary.isActive,
          },
        },
        trx,
      );

      return summary;
    },
  );

  publishBenefitPlatformChange({
    orgId,
    enrollmentId: assignedSummary.id,
    programId: assignedSummary.programId,
    memberMembershipId: assignedSummary.memberMembershipId,
    eventType: "enrollment_changed",
    actor: actor ?? null,
  });

  return assignedSummary;
}

export async function selectBenefitEnrollmentForOrg(
  orgId: string,
  input: SelectBenefitEnrollmentInput,
  actor?: AuditActor,
): Promise<BenefitEnrollmentSummary> {
  const selectedSummary = await getDb().transaction(
    async (trx: Knex.Transaction) => {
      await assertConsumerOrganization(orgId, trx);

      const enrollment = await getEmployeeBenefitEnrollmentByIdForUpdate(
        orgId,
        input.enrollmentId,
        trx,
      );

      if (!enrollment) {
        throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
      }

      await clearSelectedBenefitEnrollmentsForMember(
        orgId,
        enrollment.memberMembershipId,
        trx,
      );

      const selectedAt = new Date();

      const updated = await updateEmployeeBenefitEnrollment(
        orgId,
        enrollment.id,
        {
          selectedAt,
        },
        trx,
      );

      if (!updated) {
        throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
      }

      const program = await getBenefitProgramById(orgId, updated.programId, trx);

      if (!program) {
        throw new Error("BENEFIT_PROGRAM_NOT_FOUND");
      }

      if (updated.validFrom <= selectedAt && updated.validUntil >= selectedAt) {
        await ensureCurrentQuotaWindowForEnrollment({
          orgId,
          enrollment: updated,
          program,
          now: selectedAt,
          trx,
        });
      }

      const summary = await getBenefitEnrollmentSummaryById(
        orgId,
        enrollment.id,
        trx,
      );

      if (!summary) {
        throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
      }

      await writeAuditLog(
        {
          orgId,
          actor: actor ?? null,
          action: "benefit_enrollment.selected",
          targetType: "EmployeeBenefitEnrollment",
          targetId: summary.id,
          metadata: {
            programId: summary.programId,
            memberMembershipId: summary.memberMembershipId,
            selectedAt: selectedAt.toISOString(),
            currentQuotaWindowId: summary.currentQuotaWindowId,
          },
        },
        trx,
      );

      return summary;
    },
  );

  publishBenefitPlatformChange({
    orgId,
    enrollmentId: selectedSummary.id,
    programId: selectedSummary.programId,
    memberMembershipId: selectedSummary.memberMembershipId,
    eventType: "enrollment_changed",
    actor: actor ?? null,
  });

  return selectedSummary;
}

export async function unassignBenefitEnrollmentForOrg(
  orgId: string,
  enrollmentId: string,
  actor?: AuditActor,
): Promise<void> {
  const removedEnrollment = await getDb().transaction(
    async (trx: Knex.Transaction) => {
      await assertConsumerOrganization(orgId, trx);

      const enrollment = await getBenefitEnrollmentSummaryById(
        orgId,
        enrollmentId,
        trx,
      );

      if (!enrollment) {
        throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
      }

      const sessionsUsed =
        enrollment.currentWindowSessionsUsed ?? enrollment.sessionsUsed;

      if (sessionsUsed > 0 || enrollment.sessionsUsed > 0) {
        throw new Error("BENEFIT_ENROLLMENT_HAS_USAGE");
      }

      const deletedCount = await deleteEmployeeBenefitEnrollment(
        orgId,
        enrollmentId,
        trx,
      );

      if (!deletedCount) {
        throw new Error("BENEFIT_ENROLLMENT_NOT_FOUND");
      }

      await writeAuditLog(
        {
          orgId,
          actor: actor ?? null,
          action: "benefit_enrollment.unassigned",
          targetType: "EmployeeBenefitEnrollment",
          targetId: enrollment.id,
          metadata: {
            programId: enrollment.programId,
            memberMembershipId: enrollment.memberMembershipId,
            sessionsAllowed: enrollment.sessionsAllowed,
            sessionsUsed: enrollment.sessionsUsed,
            selectedAt: enrollment.selectedAt?.toISOString() ?? null,
            validFrom: enrollment.validFrom.toISOString(),
            validUntil: enrollment.validUntil.toISOString(),
            currentQuotaWindowId: enrollment.currentQuotaWindowId,
            currentWindowSessionsUsed: enrollment.currentWindowSessionsUsed,
            isActive: enrollment.isActive,
          },
        },
        trx,
      );

      return enrollment;
    },
  );

  publishBenefitPlatformChange({
    orgId,
    enrollmentId: removedEnrollment.id,
    programId: removedEnrollment.programId,
    memberMembershipId: removedEnrollment.memberMembershipId,
    eventType: "enrollment_changed",
    actor: actor ?? null,
  });
}

export async function getCurrentMemberBenefitSummary(
  orgId: string,
  memberMembershipId: string,
): Promise<CurrentMemberBenefitSummary> {
  await assertConsumerOrganization(orgId);

  const enrollments = await listBenefitEnrollmentSummariesByMemberMembershipId(
    orgId,
    memberMembershipId,
  );

  const currentWindows = enrollments.filter(isEnrollmentInCurrentQuotaWindow);
  const bookableEnrollments = enrollments
    .filter((enrollment) => isBenefitEnrollmentBookable(enrollment))
    .sort(compareBenefitEnrollmentSelection);
  const selectedEnrollment = bookableEnrollments[0] ?? null;
  const fundingChoices = buildBenefitFundingChoices({
    enrollments,
    selectedEnrollment,
  });

  return {
    enrollment: selectedEnrollment,
    enrollments,
    currentWindows,
    selectedEnrollment,
    sessionsRemaining:
      selectedEnrollment?.currentWindowSessionsRemaining ??
      selectedEnrollment?.sessionsRemaining ??
      0,
    isCurrentlyActive: selectedEnrollment
      ? isBenefitEnrollmentBookable(selectedEnrollment)
      : false,
    selectionStrategy: DEFAULT_BENEFIT_SELECTION_STRATEGY,
    fundingChoices,
  };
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