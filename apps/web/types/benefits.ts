export type OrganizationType = 'solo' | 'clinic' | 'company';

export type Organization = {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  createdAt: string;
  updatedAt: string;
};

export type CurrentOrgResponse = {
  ok: boolean;
  org: Organization;
};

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

export type BenefitProgram = {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  sessionsAllowed: number;
  priority: number;
  validFrom: string;
  validUntil: string;
  quotaPeriodUnit: BenefitQuotaPeriodUnit;
  quotaPeriodAnchorMonth: number | null;
  quotaPeriodAnchorDay: number | null;
  rolloverPolicy: BenefitRolloverPolicy;
  isActive: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type BenefitProgramResponse = {
  ok: boolean;
  program: BenefitProgram;
};

export type BenefitProgramListResponse = {
  ok: boolean;
  programs: BenefitProgram[];
};

export type OrgBenefitMember = {
  membershipId: string;
  userId: string;
  role: 'Member';
  email: string;
  fullName: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BenefitMemberListResponse = {
  ok: boolean;
  members: OrgBenefitMember[];
};

export type BenefitQuotaWindow = {
  id: string;
  orgId: string;
  programId: string;
  enrollmentId: string;
  memberMembershipId: string;
  windowStartsAt: string;
  windowEndsAt: string;
  sessionsAllowed: number;
  sessionsUsed: number;
  rolloverPolicy: BenefitRolloverPolicy;
  rolloverSessions: number;
  rolloverFromWindowId: string | null;
  status: BenefitQuotaWindowStatus;
  createdAt: string;
  updatedAt: string;
};

export type BenefitEnrollment = {
  id: string;
  orgId: string;
  programId: string;
  memberMembershipId: string;
  sessionsAllowed: number;
  sessionsUsed: number;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
  selectedAt: string | null;
  createdAt: string;
  updatedAt: string;
  programName: string;
  programDescription: string | null;
  programPriority: number;
  quotaPeriodUnit: BenefitQuotaPeriodUnit;
  quotaPeriodAnchorMonth: number | null;
  quotaPeriodAnchorDay: number | null;
  rolloverPolicy: BenefitRolloverPolicy;
  currentQuotaWindowId: string | null;
  currentWindowStartsAt: string | null;
  currentWindowEndsAt: string | null;
  currentWindowSessionsAllowed: number | null;
  currentWindowSessionsUsed: number | null;
  currentWindowSessionsRemaining: number | null;
  memberUserId: string;
  memberEmail: string;
  memberFullName: string | null;
  sessionsRemaining: number;
  isCurrentlyActive: boolean;
};

export type BenefitEnrollmentResponse = {
  ok: boolean;
  enrollment: BenefitEnrollment;
};

export type BenefitEnrollmentListResponse = {
  ok: boolean;
  enrollments: BenefitEnrollment[];
};

export type BenefitFundingChoiceType = 'ORG_BENEFIT' | 'PERSONAL';

export type BenefitFundingChoice = {
  type: BenefitFundingChoiceType;
  label: string;
  available: boolean;
  reason: string | null;
  enrollmentId: string | null;
  programId: string | null;
  programName: string | null;
  sessionsRemaining: number | null;
  windowStartsAt: string | null;
  windowEndsAt: string | null;
};

export type CurrentMemberBenefitSummary = {
  enrollment: BenefitEnrollment | null;
  enrollments: BenefitEnrollment[];
  currentWindows: BenefitEnrollment[];
  selectedEnrollment: BenefitEnrollment | null;
  sessionsRemaining: number;
  isCurrentlyActive: boolean;
  selectionStrategy: BenefitProgramSelectionStrategy;
  fundingChoices: BenefitFundingChoice[];
};

export type CurrentMemberBenefitSummaryResponse = {
  ok: boolean;
  summary: CurrentMemberBenefitSummary;
};

export type BenefitUsageLedger = {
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
  createdAt: string;
  createdByUserId: string | null;
  createdByMembershipId: string | null;
};

export type BenefitUsageLedgerResponse = {
  ok: boolean;
  ledger: BenefitUsageLedger[];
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

export type ConsumerOrgAnalyticsResponse = {
  ok: boolean;
  analytics: ConsumerOrgPrivacySafeAnalytics;
};