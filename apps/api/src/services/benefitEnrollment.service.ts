import { randomUUID } from "crypto";
import type { Knex } from "knex";
import { getDb } from "../db/knex";
import { getBenefitProgramById } from "../models/benefitProgram.model";
import {
  clearSelectedBenefitEnrollmentsForMember,
  createEmployeeBenefitEnrollment,
  deleteEmployeeBenefitEnrollment,
  getBenefitEnrollmentSummaryById,
  getEmployeeBenefitEnrollmentByIdForUpdate,
  getEmployeeBenefitEnrollmentByMemberAndProgram,
  listBenefitEnrollmentSummariesByMemberMembershipId,
  listBenefitEnrollmentSummariesByOrg,
  updateEmployeeBenefitEnrollment,
} from "../models/employeeBenefitEnrollment.model";
import {
  getMembershipById,
  listOrgMembersByRole,
  type OrgMemberDirectoryItem,
} from "../models/membership.model";
import { hasRole } from "../auth/roles";
import type {
  BenefitEnrollmentSummary,
  CurrentMemberBenefitSummary,
  EmployeeBenefitEnrollment,
} from "../types/benefits";
import { isBenefitEnrollmentBookable } from "../types/benefits";
import { writeAuditLog, type AuditActor } from "./auditLog.service";
import {
  assertConsumerOrganization,
  assertRolloverPolicy,
  DEFAULT_BENEFIT_SELECTION_STRATEGY,
  publishBenefitPlatformChange,
} from "./benefit.shared";
import { ensureCurrentQuotaWindowForEnrollment } from "./benefitQuota.service";

export type AssignBenefitEnrollmentInput = {
  memberMembershipId: string;
  programId: string;
  selected?: boolean;
};

export type SelectBenefitEnrollmentInput = {
  enrollmentId: string;
};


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

