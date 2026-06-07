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

export type BenefitProgram = {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  sessionsAllowed: number;
  validFrom: string;
  validUntil: string;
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
  createdAt: string;
  updatedAt: string;
  programName: string;
  programDescription: string | null;
  memberUserId: string;
  memberEmail: string;
  memberFullName: string | null;
};

export type BenefitEnrollmentResponse = {
  ok: boolean;
  enrollment: BenefitEnrollment;
};

export type BenefitEnrollmentListResponse = {
  ok: boolean;
  enrollments: BenefitEnrollment[];
};

export type CurrentMemberBenefitSummary = {
  enrollment: BenefitEnrollment | null;
  sessionsRemaining: number;
  isCurrentlyActive: boolean;
};

export type CurrentMemberBenefitSummaryResponse = {
  ok: boolean;
  summary: CurrentMemberBenefitSummary;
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

export type ConsumerOrgAnalyticsResponse = {
  ok: boolean;
  analytics: ConsumerOrgPrivacySafeAnalytics;
};