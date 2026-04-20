import { randomUUID } from 'crypto';
import type { Knex } from 'knex';
import { getDb } from '../db/knex';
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
  getEmployeeBenefitEnrollmentByMemberMembershipId,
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

async function assertConsumerOrganization(orgId: string, trx?: Knex.Transaction) {
  const org = await getOrganizationById(orgId, trx);

  if (!org || !isConsumerOrganizationType(org.type)) {
    throw new Error('CONSUMER_ORG_REQUIRED');
  }

  return org;
}

function assertBenefitProgramDateRange(validFrom: Date, validUntil: Date) {
  if (validUntil <= validFrom) {
    throw new Error('BENEFIT_PROGRAM_DATE_RANGE_INVALID');
  }
}

export async function listBenefitProgramsForOrg(
  orgId: string
): Promise<BenefitProgram[]> {
  await assertConsumerOrganization(orgId);
  return listBenefitProgramsByOrg(orgId);
}

export async function createBenefitProgramForOrg(
  orgId: string,
  input: CreateBenefitProgramInput
): Promise<BenefitProgram> {
  await assertConsumerOrganization(orgId);
  assertBenefitProgramDateRange(input.validFrom, input.validUntil);

  const now = new Date();

  return createBenefitProgram({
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
}

export async function updateBenefitProgramForOrg(
  orgId: string,
  programId: string,
  input: UpdateBenefitProgramInput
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

export async function assignBenefitEnrollmentForOrg(
  orgId: string,
  input: AssignBenefitEnrollmentInput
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

    if (memberMembership.role !== 'Member') {
      throw new Error('MEMBER_MEMBERSHIP_ROLE_INVALID');
    }

    const program = await getBenefitProgramById(orgId, input.programId, trx);

    if (!program) {
      throw new Error('BENEFIT_PROGRAM_NOT_FOUND');
    }

    if (!program.isActive) {
      throw new Error('BENEFIT_PROGRAM_INACTIVE');
    }

    const existing = await getEmployeeBenefitEnrollmentByMemberMembershipId(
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

    return summary;
  });
}

export async function unassignBenefitEnrollmentForOrg(
  orgId: string,
  enrollmentId: string
): Promise<void> {
  await getDb().transaction(async (trx: Knex.Transaction) => {
    await assertConsumerOrganization(orgId, trx);

    const enrollment = await getBenefitEnrollmentSummaryById(orgId, enrollmentId, trx);

    if (!enrollment) {
      throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
    }

    const deletedCount = await deleteEmployeeBenefitEnrollment(orgId, enrollmentId, trx);

    if (!deletedCount) {
      throw new Error('BENEFIT_ENROLLMENT_NOT_FOUND');
    }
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

  const now = new Date();
  const isCurrentlyActive =
    summary.isActive &&
    summary.validFrom <= now &&
    summary.validUntil >= now &&
    summary.sessionsUsed < summary.sessionsAllowed;

  return {
    enrollment: summary,
    sessionsRemaining: Math.max(summary.sessionsAllowed - summary.sessionsUsed, 0),
    isCurrentlyActive,
  };
}