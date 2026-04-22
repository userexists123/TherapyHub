export type BenefitProgramMetadata = Record<string, unknown>;

export interface BenefitProgram {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  sessionsAllowed: number;
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
  metadata: BenefitProgramMetadata;
  createdAt: Date;
  updatedAt: Date;
}

export interface EmployeeBenefitEnrollment {
  id: string;
  orgId: string;
  programId: string;
  memberMembershipId: string;
  sessionsAllowed: number;
  sessionsUsed: number;
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface BenefitEnrollmentSummary extends EmployeeBenefitEnrollment {
  programName: string;
  programDescription: string | null;
  memberUserId: string;
  memberEmail: string;
  memberFullName: string | null;
}

export interface CurrentMemberBenefitSummary {
  enrollment: BenefitEnrollmentSummary | null;
  sessionsRemaining: number;
  isCurrentlyActive: boolean;
}

export function isBenefitWindowActive(
  validFrom: Date,
  validUntil: Date,
  at = new Date()
) {
  return validFrom <= at && validUntil >= at;
}

export function isBenefitEnrollmentBookable(
  enrollment: Pick<
    BenefitEnrollmentSummary,
    'isActive' | 'validFrom' | 'validUntil' | 'sessionsUsed' | 'sessionsAllowed'
  >,
  at = new Date()
) {
  return (
    enrollment.isActive &&
    isBenefitWindowActive(enrollment.validFrom, enrollment.validUntil, at) &&
    enrollment.sessionsUsed < enrollment.sessionsAllowed
  );
}