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
  createEmployeeBenefitEnrollment,
  deleteEmployeeBenefitEnrollment,
  getBenefitEnrollmentSummaryById,
  getBenefitEnrollmentSummaryByMemberMembershipId,
  getEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate,
  listBenefitEnrollmentSummariesByOrg,
  updateEmployeeBenefitEnrollment,
} from '../models/employeeBenefitEnrollment.model';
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
  BenefitProgram,
  BenefitEnrollmentSummary,
  CurrentMemberBenefitSummary,
} from '../types/benefits';
import { isBenefitEnrollmentBookable } from '../types/benefits';
import { hasRole } from '../auth/roles';
import { writeAuditLog, type AuditActor } from './auditLog.service';

export type CreateBenefitProgramInput = {
  name: string;
  description: string | null;
  sessionsAllowed: number;
  validFrom: Date;
  validUntil: Date;
  isActive?: boolean;
};

export type UpdateBenefitProgramInput = {
  name?: string;
  description?: string | null;
  sessionsAllowed?: number;
  validFrom?: Date;
  validUntil?: Date;
  isActive?: boolean;
};

export type AssignBenefitEnrollmentInput = {
  memberMembershipId: string;
  programId: string;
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

  const now = new Date();

  const program = await createBenefitProgram({
    id: randomUUID(),
    orgId,
    name: input.name,
    description: input.description,
    sessionsAllowed: input.sessionsAllowed,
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

    const existing = await getBenefitEnrollmentSummaryByMemberMembershipId(
      orgId,
      input.memberMembershipId,
      trx
    );

    if (!existing) {
      const now = new Date();

      await createEmployeeBenefitEnrollment(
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
          createdAt: now,
          updatedAt: now,
        },
        trx
      );
    } else {
      const sameProgram = existing.programId === program.id;
      const nextSessionsUsed = sameProgram
        ? Math.min(existing.sessionsUsed, program.sessionsAllowed)
        : 0;

      await updateEmployeeBenefitEnrollment(
        orgId,
        existing.id,
        {
          programId: program.id,
          sessionsAllowed: program.sessionsAllowed,
          sessionsUsed: nextSessionsUsed,
          validFrom: program.validFrom,
          validUntil: program.validUntil,
          isActive: true,
        },
        trx
      );
    }

    const summary = await getBenefitEnrollmentSummaryByMemberMembershipId(
      orgId,
      input.memberMembershipId,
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
          memberMembershipId: summary.memberMembershipId,
          sessionsAllowed: summary.sessionsAllowed,
          sessionsUsed: summary.sessionsUsed,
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

  const summary = await getBenefitEnrollmentSummaryByMemberMembershipId(
    orgId,
    memberMembershipId
  );

  if (!summary) {
    return {
      enrollment: null,
      sessionsRemaining: 0,
      isCurrentlyActive: false,
    };
  }

  return {
    enrollment: summary,
    sessionsRemaining: Math.max(
      summary.sessionsAllowed - summary.sessionsUsed,
      0
    ),
    isCurrentlyActive: isBenefitEnrollmentBookable(summary),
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

  const enrollment = await getEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate(
    orgId,
    memberMembershipId,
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

  const updated = await updateEmployeeBenefitEnrollment(
    orgId,
    enrollment.id,
    {
      sessionsUsed: enrollment.sessionsUsed + 1,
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

  return summary;
}

export async function releaseConsumedBenefitEnrollmentById(
  benefitEnrollmentId: string | null,
  trx: Knex.Transaction
): Promise<void> {
  if (!benefitEnrollmentId) {
    return;
  }

  const enrollment = await trx<{
    id: string;
    orgId: string;
    sessionsUsed: number;
  }>('EmployeeBenefitEnrollment')
    .where({ id: benefitEnrollmentId })
    .forUpdate()
    .first();

  if (!enrollment || enrollment.sessionsUsed <= 0) {
    return;
  }

  await updateEmployeeBenefitEnrollment(
    enrollment.orgId,
    enrollment.id,
    {
      sessionsUsed: enrollment.sessionsUsed - 1,
    },
    trx
  );
}