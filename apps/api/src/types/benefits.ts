export type BenefitProgramMetadata = Record<string, unknown>;

export type BenefitProgramSelectionStrategy =
  | 'USER_SELECTED'
  | 'HIGHEST_PRIORITY'
  | 'SOONEST_EXPIRY';

export type BenefitQuotaPeriodUnit = 'ANNUAL' | 'MONTHLY' | 'QUARTERLY';

export type BenefitRolloverPolicy = 'NO_ROLLOVER';

export type BenefitQuotaWindowStatus = 'ACTIVE' | 'CLOSED';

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
  quotaPeriodUnit: BenefitQuotaPeriodUnit;
  quotaPeriodAnchorMonth: number | null;
  quotaPeriodAnchorDay: number | null;
  rolloverPolicy: BenefitRolloverPolicy;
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

export interface BenefitQuotaWindow {
  id: string;
  orgId: string;
  programId: string;
  enrollmentId: string;
  memberMembershipId: string;
  windowStartsAt: Date;
  windowEndsAt: Date;
  sessionsAllowed: number;
  sessionsUsed: number;
  rolloverPolicy: BenefitRolloverPolicy;
  rolloverSessions: number;
  rolloverFromWindowId: string | null;
  status: BenefitQuotaWindowStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface BenefitEnrollmentSummary extends EmployeeBenefitEnrollment {
  programName: string;
  programDescription: string | null;
  programPriority: number;
  quotaPeriodUnit: BenefitQuotaPeriodUnit;
  quotaPeriodAnchorMonth: number | null;
  quotaPeriodAnchorDay: number | null;
  rolloverPolicy: BenefitRolloverPolicy;
  currentQuotaWindowId: string | null;
  currentWindowStartsAt: Date | null;
  currentWindowEndsAt: Date | null;
  currentWindowSessionsAllowed: number | null;
  currentWindowSessionsUsed: number | null;
  currentWindowSessionsRemaining: number | null;
  memberUserId: string;
  memberEmail: string;
  memberFullName: string | null;
  sessionsRemaining: number;
  isCurrentlyActive: boolean;
}

export type BenefitFundingChoiceType = 'ORG_BENEFIT' | 'PERSONAL';

export interface BenefitFundingChoice {
  type: BenefitFundingChoiceType;
  label: string;
  available: boolean;
  reason: string | null;
  enrollmentId: string | null;
  programId: string | null;
  programName: string | null;
  sessionsRemaining: number | null;
  windowStartsAt: Date | null;
  windowEndsAt: Date | null;
}

export interface CurrentMemberBenefitSummary {
  enrollment: BenefitEnrollmentSummary | null;
  enrollments: BenefitEnrollmentSummary[];
  currentWindows: BenefitEnrollmentSummary[];
  selectedEnrollment: BenefitEnrollmentSummary | null;
  sessionsRemaining: number;
  isCurrentlyActive: boolean;
  selectionStrategy: BenefitProgramSelectionStrategy;
  fundingChoices: BenefitFundingChoice[];
}

export interface BenefitUsageLedger {
  id: string;
  orgId: string;
  enrollmentId: string;
  quotaWindowId: string | null;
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

export function getBenefitQuotaWindowSessionsRemaining(
  window: Pick<BenefitQuotaWindow, 'sessionsAllowed' | 'sessionsUsed'>
) {
  return Math.max(window.sessionsAllowed - window.sessionsUsed, 0);
}

export function isBenefitEnrollmentBookable(
  enrollment: Pick<
    BenefitEnrollmentSummary,
    | 'isActive'
    | 'validFrom'
    | 'validUntil'
    | 'currentQuotaWindowId'
    | 'currentWindowStartsAt'
    | 'currentWindowEndsAt'
    | 'currentWindowSessionsRemaining'
  >,
  at = new Date()
) {
  return (
    enrollment.isActive &&
    isBenefitWindowActive(enrollment.validFrom, enrollment.validUntil, at) &&
    !!enrollment.currentQuotaWindowId &&
    !!enrollment.currentWindowStartsAt &&
    !!enrollment.currentWindowEndsAt &&
    isBenefitWindowActive(
      enrollment.currentWindowStartsAt,
      enrollment.currentWindowEndsAt,
      at
    ) &&
    (enrollment.currentWindowSessionsRemaining ?? 0) > 0
  );
}