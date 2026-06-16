import { randomUUID } from 'crypto';
import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import { getConsumerOrgAppointmentAggregateStats } from '../models/appointment.model';
import {
  createBenefitProgram,
  getBenefitProgramById,
  listBenefitProgramsByOrg,
  updateBenefitProgram,
} from '../models/benefitProgram.model';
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
} from '../models/employeeBenefitEnrollment.model';
import {
  createBenefitUsageLedgerEntry,
  listBenefitUsageLedgerEntriesForEnrollment,
} from '../models/benefitUsageLedger.model';
import {
  getMembershipById,
  listOrgMembersByRole,
  type OrgMemberDirectoryItem,
} from '../models/membership.model';
import {
  getOrganizationById,
  isConsumerOrganizationType,
} from '../models/organization.model';
import type {
  BenefitEnrollmentSummary,
  BenefitProgram,
  BenefitProgramSelectionStrategy,
  BenefitUsageLedger,
  CurrentMemberBenefitSummary,
  EmployeeBenefitEnrollment,
} from '../types/benefits';
import { isBenefitEnrollmentBookable } from '../types/benefits';
import { hasRole } from '../auth/roles';
import { writeAuditLog, type AuditActor } from './auditLog.service';

export type CreateBenefitProgramInput = {
  name: string;
  description: string | null;
  sessionsAllowed: number;
  priority?: number;
  validFrom: Date;
  validUntil: Date;
  isActive?: boolean;
};

export type UpdateBenefitProgramInput = {
  name?: string;
  description?: string | null;
  sessionsAllowed?: number;
  priority?: number;
  validFrom?: Date;
  validUntil?: Date;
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
  };
};

const DEFAULT_BENEFIT_SELECTION_STRATEGY: BenefitProgramSelectionStrategy =
  'USER_SELECTED';

async function assertConsumerOrganization(orgId: string, trx?: Knex.Transaction) {
  const org = await getOrganizationById(orgId, trx);

  if (!org || !isConsumerOrganizationType(org.type)) {
    throw new Error('CONSUMER_ORG_REQUIRED');
  }

  return org;
}

async function getOrganizationIfPresent(orgId: string, trx?: Knex.Transaction) {
  const org = await getOrganizationById(orgId, trx);

  if (!org) {
    throw new Error('ACTIVE_ORG_CONTEXT_REQUIRED');
  }

  return org;
}

function assertBenefitProgramDateRange(validFrom: Date, validUntil: Date) {
  if (validUntil <= validFrom) {
    throw new Error('BENEFIT_PROGRAM_DATE_RANGE_INVALID');
  }
}

function assertBenefitProgramPriority(priority: number | undefined) {
  if (
    priority !== undefined &&
    (!Number.isInteger(priority) || priority < 0 || priority > 100000)
  ) {
    throw new Error('BENEFIT_PROGRAM_PRIORITY_INVALID');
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

function getSessionsRemaining(
  enrollment: Pick<EmployeeBenefitEnrollment, 'sessionsAllowed' | 'sessionsUsed'>
) {
  return Math.max(enrollment.sessionsAllowed - enrollment.sessionsUsed, 0);
}

function getBenefitUsageAuditAction(eventType: BenefitUsageLedger['eventType']) {
  if (eventType === 'CONSUME') {
    return 'benefit_usage.consume' as const;
  }

  if (eventType === 'RELEASE') {
    return 'benefit_usage.release' as const;
  }

  if (eventType === 'ADJUST') {
    return 'benefit_usage.adjust' as const;
  }

  return 'benefit_usage.reset' as const;
}

async function writeBenefitUsageLedger(input: {
  orgId: string;
  enrollment: EmployeeBenefitEnrollment;
  appointmentId: string | null;
  eventType: BenefitUsageLedger['eventType'];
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
    input.trx
  );

  await writeAuditLog(
    {
      orgId: input.orgId,
      actor: input.actor ?? null,
      action: getBenefitUsageAuditAction(input.eventType),
      targetType: 'BenefitUsageLedger',
      targetId: entry.id,
      metadata: {
        enrollmentId: entry.enrollmentId,
        programId: entry.programId,
        memberMembershipId: entry.memberMembershipId,
        appointmentId: entry.appointmentId,
        eventType: entry.eventType,
        quantity: entry.quantity,
        balanceAfter: entry.balanceAfter,
        reason: entry.reason,
      },
    },
    input.trx
  );

  return entry;
}

export async function listBenefitProgramsForOrg(
  orgId: string
): Promise<BenefitProgram[]> {
  await assertConsumerOrganization(orgId);
  return listBenefitProgramsByOrg(orgId);
}

export async function createBenefitProgramForOrg(
  orgId: string,
  input: CreateBenefitProgramInput,
  actor?: AuditActor
): Promise<BenefitProgram> {
  await assertConsumerOrganization(orgId);
  assertBenefitProgramDateRange(input.validFrom, input.validUntil);
  assertBenefitProgramPriority(input.priority);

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
    isActive: input.isActive ?? true,
    metadata: {},
    createdAt: now,
    updatedAt: now,
  });

  await writeAuditLog({
    orgId,
    actor: actor ?? null,
    action: 'benefit_program.created',
    targetType: 'BenefitProgram',
    targetId: program.id,
    metadata: {
      name: program.name,
      sessionsAllowed: program.sessionsAllowed,
      priority: program.priority,
      validFrom: program.validFrom.toISOString(),
      validUntil: program.validUntil.toISOString(),
      isActive: program.isActive,
    },
  });

  return program;
}

export async function updateBenefitProgramForOrg(
  orgId: string,
  programId: string,
  input: UpdateBenefitProgramInput,
  actor?: AuditActor
): Promise<BenefitProgram> {
  await assertConsumerOrganization(orgId);
  assertBenefitProgramPriority(input.priority);

  const existing = await getBenefitProgramById(orgId, programId);
  if (!existing) {
    throw new Error('BENEFIT_PROGRAM_NOT_FOUND');
  }

  assertBenefitProgramDateRange(
    input.validFrom ?? existing.validFrom,
    input.validUntil ?? existing.validUntil
  );

  const updated = await updateBenefitProgram(orgId, programId, input);

  if (!updated) {
    throw new Error('BENEFIT_PROGRAM_NOT_FOUND');
  }

  await writeAuditLog({
    orgId,
    actor: actor ?? null,
    action: 'benefit_program.updated',
    targetType: 'BenefitProgram',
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
      previousIsActive: existing.isActive,
      isActive: updated.isActive,
    },
  });

  return updated;
}

export async function listConsumerOrgMembers(
  orgId: string
): Promise<OrgMemberDirectoryItem[]> {
  await assertConsumerOrganization(orgId);
  return listOrgMembersByRole(orgId, 'Member');
}

export async function listBenefitEnrollmentsForOrg(
  orgId: string
): Promise<BenefitEnrollmentSummary[]> {
  await assertConsumerOrganization(orgId);
  return listBenefitEnrollmentSummariesByOrg(orgId);
}

export async function listBenefitUsageLedgerForEnrollment(
  orgId: string,
  enrollmentId: string
): Promise<BenefitUsageLedger[]> {
  await assertConsumerOrganization(orgId);

  const enrollment = await getBenefitEnrollmentSummaryById(orgId, enrollmentId);

  if (!enrollment) {
    throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
  }

  return listBenefitUsageLedgerEntriesForEnrollment(orgId, enrollmentId);
}

export async function getConsumerOrgPrivacySafeAnalytics(
  orgId: string
): Promise<ConsumerOrgPrivacySafeAnalytics> {
  await assertConsumerOrganization(orgId);

  const db = getDb();
  const now = new Date();

  const [memberRow, programRow, enrollmentRow, appointmentStats] =
    await Promise.all([
      db('OrgMembership as membership')
        .where('membership.orgId', orgId)
        .whereRaw('membership.roles ? ?', ['Member'])
        .first({
          totalMembers: db.raw('count(membership.id)'),
        }),

      db('BenefitProgram as program')
        .where('program.orgId', orgId)
        .first({
          totalPrograms: db.raw('count(program.id)'),
          activePrograms: db.raw(
            `sum(
              case
                when program."isActive" = true
                 and program."validFrom" <= ?
                 and program."validUntil" >= ?
                then 1
                else 0
              end
            )`,
            [now, now]
          ),
        }),

      db('EmployeeBenefitEnrollment as enrollment')
        .where('enrollment.orgId', orgId)
        .first({
          enrolledMembers: db.raw(
            'count(distinct enrollment."memberMembershipId")'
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
            [now, now]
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
            [now, now]
          ),
          totalSessionsAllowed: db.raw(
            'coalesce(sum(enrollment."sessionsAllowed"), 0)'
          ),
          totalSessionsUsed: db.raw(
            'coalesce(sum(enrollment."sessionsUsed"), 0)'
          ),
        }),

      getConsumerOrgAppointmentAggregateStats(orgId),
    ]);

  const totalSessionsAllowed = toSafeNumber(
    enrollmentRow?.totalSessionsAllowed
  );
  const totalSessionsUsed = toSafeNumber(enrollmentRow?.totalSessionsUsed);
  const totalSessionsRemaining = Math.max(
    totalSessionsAllowed - totalSessionsUsed,
    0
  );

  return {
    members: {
      totalMembers: toSafeNumber(memberRow?.totalMembers),
      enrolledMembers: toSafeNumber(enrollmentRow?.enrolledMembers),
      activeEnrollments: toSafeNumber(enrollmentRow?.activeEnrollments),
      inactiveEnrollments: toSafeNumber(enrollmentRow?.inactiveEnrollments),
    },
    benefits: {
      totalPrograms: toSafeNumber(programRow?.totalPrograms),
      activePrograms: toSafeNumber(programRow?.activePrograms),
      totalSessionsAllowed,
      totalSessionsUsed,
      totalSessionsRemaining,
      utilizationRate: toUtilizationRate(
        totalSessionsUsed,
        totalSessionsAllowed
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
      personalOrUnfundedAppointments: Math.max(
        appointmentStats.totalAppointments -
          appointmentStats.benefitBackedAppointments,
        0
      ),
      uniqueMembersWithBookings: appointmentStats.uniqueMembersWithBookings,
      upcomingAppointments: appointmentStats.upcomingAppointments,
    },
  };
}

export async function assignBenefitEnrollmentForOrg(
  orgId: string,
  input: AssignBenefitEnrollmentInput,
  actor?: AuditActor
): Promise<BenefitEnrollmentSummary> {
  return getDb().transaction(async (trx: Knex.Transaction) => {
    await assertConsumerOrganization(orgId, trx);

    const memberMembership = await getMembershipById(
      orgId,
      input.memberMembershipId,
      trx
    );

    if (!memberMembership) {
      throw new Error('MEMBER_MEMBERSHIP_NOT_FOUND');
    }

    if (!hasRole(memberMembership.roles, 'Member')) {
      throw new Error('MEMBER_MEMBERSHIP_ROLE_INVALID');
    }

    const program = await getBenefitProgramById(orgId, input.programId, trx);

    if (!program) {
      throw new Error('BENEFIT_PROGRAM_NOT_FOUND');
    }

    if (!program.isActive) {
      throw new Error('BENEFIT_PROGRAM_INACTIVE');
    }

    const existing = await getEmployeeBenefitEnrollmentByMemberAndProgram(
      orgId,
      input.memberMembershipId,
      program.id,
      trx
    );

    const now = new Date();
    let enrollmentId: string;

    if (!existing) {
      const created = await createEmployeeBenefitEnrollment(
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
        trx
      );

      enrollmentId = created.id;
    } else {
      const nextSessionsUsed = Math.min(
        existing.sessionsUsed,
        program.sessionsAllowed
      );

      const updated = await updateEmployeeBenefitEnrollment(
        orgId,
        existing.id,
        {
          sessionsAllowed: program.sessionsAllowed,
          sessionsUsed: nextSessionsUsed,
          validFrom: program.validFrom,
          validUntil: program.validUntil,
          isActive: true,
          selectedAt: input.selected ? now : existing.selectedAt,
        },
        trx
      );

      if (!updated) {
        throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
      }

      enrollmentId = updated.id;
    }

    if (input.selected) {
      await clearSelectedBenefitEnrollmentsForMember(
        orgId,
        input.memberMembershipId,
        trx
      );

      await updateEmployeeBenefitEnrollment(
        orgId,
        enrollmentId,
        {
          selectedAt: now,
        },
        trx
      );
    }

    const summary = await getBenefitEnrollmentSummaryById(
      orgId,
      enrollmentId,
      trx
    );

    if (!summary) {
      throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
    }

    await writeAuditLog(
      {
        orgId,
        actor: actor ?? null,
        action: 'benefit_enrollment.assigned',
        targetType: 'EmployeeBenefitEnrollment',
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
          isActive: summary.isActive,
        },
      },
      trx
    );

    return summary;
  });
}

export async function selectBenefitEnrollmentForOrg(
  orgId: string,
  input: SelectBenefitEnrollmentInput,
  actor?: AuditActor
): Promise<BenefitEnrollmentSummary> {
  return getDb().transaction(async (trx: Knex.Transaction) => {
    await assertConsumerOrganization(orgId, trx);

    const enrollment = await getEmployeeBenefitEnrollmentByIdForUpdate(
      orgId,
      input.enrollmentId,
      trx
    );

    if (!enrollment) {
      throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
    }

    await clearSelectedBenefitEnrollmentsForMember(
      orgId,
      enrollment.memberMembershipId,
      trx
    );

    const selectedAt = new Date();

    const updated = await updateEmployeeBenefitEnrollment(
      orgId,
      enrollment.id,
      {
        selectedAt,
      },
      trx
    );

    if (!updated) {
      throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
    }

    const summary = await getBenefitEnrollmentSummaryById(
      orgId,
      enrollment.id,
      trx
    );

    if (!summary) {
      throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
    }

    await writeAuditLog(
      {
        orgId,
        actor: actor ?? null,
        action: 'benefit_enrollment.selected',
        targetType: 'EmployeeBenefitEnrollment',
        targetId: summary.id,
        metadata: {
          programId: summary.programId,
          memberMembershipId: summary.memberMembershipId,
          selectedAt: selectedAt.toISOString(),
        },
      },
      trx
    );

    return summary;
  });
}

export async function unassignBenefitEnrollmentForOrg(
  orgId: string,
  enrollmentId: string,
  actor?: AuditActor
): Promise<void> {
  await getDb().transaction(async (trx: Knex.Transaction) => {
    await assertConsumerOrganization(orgId, trx);

    const enrollment = await getBenefitEnrollmentSummaryById(
      orgId,
      enrollmentId,
      trx
    );

    if (!enrollment) {
      throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
    }

    if (enrollment.sessionsUsed > 0) {
      throw new Error('BENEFIT_ENROLLMENT_HAS_USAGE');
    }

    const deletedCount = await deleteEmployeeBenefitEnrollment(
      orgId,
      enrollmentId,
      trx
    );

    if (!deletedCount) {
      throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
    }

    await writeAuditLog(
      {
        orgId,
        actor: actor ?? null,
        action: 'benefit_enrollment.unassigned',
        targetType: 'EmployeeBenefitEnrollment',
        targetId: enrollment.id,
        metadata: {
          programId: enrollment.programId,
          memberMembershipId: enrollment.memberMembershipId,
          sessionsAllowed: enrollment.sessionsAllowed,
          sessionsUsed: enrollment.sessionsUsed,
          selectedAt: enrollment.selectedAt?.toISOString() ?? null,
          validFrom: enrollment.validFrom.toISOString(),
          validUntil: enrollment.validUntil.toISOString(),
          isActive: enrollment.isActive,
        },
      },
      trx
    );
  });
}

export async function getCurrentMemberBenefitSummary(
  orgId: string,
  memberMembershipId: string
): Promise<CurrentMemberBenefitSummary> {
  await assertConsumerOrganization(orgId);

  const enrollments = await listBenefitEnrollmentSummariesByMemberMembershipId(
    orgId,
    memberMembershipId
  );

  const selectedEnrollment =
    enrollments.find((enrollment) => isBenefitEnrollmentBookable(enrollment)) ??
    null;

  return {
    enrollment: selectedEnrollment,
    enrollments,
    selectedEnrollment,
    sessionsRemaining: selectedEnrollment?.sessionsRemaining ?? 0,
    isCurrentlyActive: selectedEnrollment
      ? isBenefitEnrollmentBookable(selectedEnrollment)
      : false,
    selectionStrategy: DEFAULT_BENEFIT_SELECTION_STRATEGY,
  };
}

export async function consumeBenefitEnrollmentForBooking(
  orgId: string,
  memberMembershipId: string,
  trx: Knex.Transaction
): Promise<BenefitEnrollmentSummary | null> {
  const org = await getOrganizationIfPresent(orgId, trx);

  if (!isConsumerOrganizationType(org.type)) {
    return null;
  }

  const enrollment = await getSelectedBookableEmployeeBenefitEnrollmentForUpdate(
    orgId,
    memberMembershipId,
    DEFAULT_BENEFIT_SELECTION_STRATEGY,
    trx
  );

  if (!enrollment) {
    throw new Error('BENEFIT_ENROLLMENT_REQUIRED');
  }

  if (!enrollment.isActive) {
    throw new Error('BENEFIT_ENROLLMENT_INACTIVE');
  }

  const now = new Date();

  if (enrollment.validFrom > now || enrollment.validUntil < now) {
    throw new Error('BENEFIT_ENROLLMENT_INACTIVE');
  }

  if (enrollment.sessionsUsed >= enrollment.sessionsAllowed) {
    throw new Error('BENEFIT_ENROLLMENT_EXHAUSTED');
  }

  const nextSessionsUsed = enrollment.sessionsUsed + 1;
  const balanceAfter = Math.max(enrollment.sessionsAllowed - nextSessionsUsed, 0);

  const updated = await updateEmployeeBenefitEnrollment(
    orgId,
    enrollment.id,
    {
      sessionsUsed: nextSessionsUsed,
    },
    trx
  );

  if (!updated) {
    throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
  }

  await writeBenefitUsageLedger({
    orgId,
    enrollment,
    appointmentId: null,
    eventType: 'CONSUME',
    quantity: 1,
    balanceAfter,
    reason: 'booking.consume',
    metadata: {
      selectionStrategy: DEFAULT_BENEFIT_SELECTION_STRATEGY,
      previousSessionsUsed: enrollment.sessionsUsed,
      sessionsUsed: nextSessionsUsed,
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
    trx
  );

  if (!summary) {
    throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
  }

  return summary;
}

export async function releaseConsumedBenefitEnrollmentById(
  benefitEnrollmentId: string | null,
  trx: Knex.Transaction
): Promise<void> {
  if (!benefitEnrollmentId) {
    return;
  }

  const enrollment = await trx<EmployeeBenefitEnrollment>('EmployeeBenefitEnrollment')
    .where({ id: benefitEnrollmentId })
    .forUpdate()
    .first();

  if (!enrollment || enrollment.sessionsUsed <= 0) {
    return;
  }

  const nextSessionsUsed = enrollment.sessionsUsed - 1;
  const balanceAfter = getSessionsRemaining({
    sessionsAllowed: enrollment.sessionsAllowed,
    sessionsUsed: nextSessionsUsed,
  });

  await updateEmployeeBenefitEnrollment(
    enrollment.orgId,
    enrollment.id,
    {
      sessionsUsed: nextSessionsUsed,
    },
    trx
  );

  await writeBenefitUsageLedger({
    orgId: enrollment.orgId,
    enrollment,
    appointmentId: null,
    eventType: 'RELEASE',
    quantity: -1,
    balanceAfter,
    reason: 'booking.release',
    metadata: {
      previousSessionsUsed: enrollment.sessionsUsed,
      sessionsUsed: nextSessionsUsed,
    },
    actor: null,
    trx,
  });
}