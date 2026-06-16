export type BenefitProgramMetadata = Record<string, unknown>;

export type BenefitProgramSelectionStrategy =
  | 'USER_SELECTED'
  | 'HIGHEST_PRIORITY'
  | 'SOONEST_EXPIRY';

export type BenefitUsageLedgerEventType =
  | 'CONSUME'
  | 'RELEASE'
  | 'ADJUST'
  | 'RESET';

export interface BenefitProgram {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  sessionsAllowed: number;
  priority: number;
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
  selectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BenefitEnrollmentSummary extends EmployeeBenefitEnrollment {
  programName: string;
  programDescription: string | null;
  programPriority: number;
  memberUserId: string;
  memberEmail: string;
  memberFullName: string | null;
  sessionsRemaining: number;
  isCurrentlyActive: boolean;
}

export interface CurrentMemberBenefitSummary {
  enrollment: BenefitEnrollmentSummary | null;
  enrollments: BenefitEnrollmentSummary[];
  selectedEnrollment: BenefitEnrollmentSummary | null;
  sessionsRemaining: number;
  isCurrentlyActive: boolean;
  selectionStrategy: BenefitProgramSelectionStrategy;
}

export interface BenefitUsageLedger {
  id: string;
  orgId: string;
  enrollmentId: string;
  programId: string;
  memberMembershipId: string;
  appointmentId: string | null;
  eventType: BenefitUsageLedgerEventType;
  quantity: number;
  balanceAfter: number;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  createdByUserId: string | null;
  createdByMembershipId: string | null;
}

export function isBenefitWindowActive(
  validFrom: Date,
  validUntil: Date,
  at = new Date()
) {
  return validFrom <= at && validUntil >= at;
}

export function getBenefitSessionsRemaining(
  enrollment: Pick<EmployeeBenefitEnrollment, 'sessionsAllowed' | 'sessionsUsed'>
) {
  return Math.max(enrollment.sessionsAllowed - enrollment.sessionsUsed, 0);
}

export function isBenefitEnrollmentBookable(
  enrollment: Pick<
    EmployeeBenefitEnrollment,
    'isActive' | 'validFrom' | 'validUntil' | 'sessionsUsed' | 'sessionsAllowed'
  >,
  at = new Date()
) {
  return (
    enrollment.isActive &&
    isBenefitWindowActive(enrollment.validFrom, enrollment.validUntil, at) &&
    getBenefitSessionsRemaining(enrollment) > 0
  );
}