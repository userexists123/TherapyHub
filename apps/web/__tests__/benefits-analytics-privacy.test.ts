import type {
  AnonymizedCategoryTrend,
  ConsumerOrgPrivacySafeAnalytics,
  MonthlyUsageTrend,
  ProgramUsageAnalytics,
} from '@/types/benefits';

describe('benefit analytics frontend privacy contract', () => {
  it('supports the aggregate-only HR analytics dashboard payload', () => {
    const programUsage: ProgramUsageAnalytics[] = [
      {
        programId: 'program_1',
        programName: 'Core Wellness',
        programPriority: 100,
        activeEnrollments: 8,
        totalSessionsAllowed: 48,
        totalSessionsUsed: 18,
        totalSessionsRemaining: 30,
        utilizationRate: 37.5,
      },
    ];

    const monthlyTrend: MonthlyUsageTrend[] = [
      {
        month: '2026-07',
        totalAppointments: 12,
        completedAppointments: 7,
        cancelledAppointments: 2,
        benefitBackedAppointments: 9,
        personalOrUnfundedAppointments: 3,
      },
    ];

    const anonymizedCategoryTrends: AnonymizedCategoryTrend[] = [
      {
        category: 'session_mode',
        value: 'online',
        totalAppointments: 8,
        completedAppointments: 5,
        cancelledAppointments: 1,
      },
      {
        category: 'funding_type',
        value: 'ORG_BENEFIT',
        totalAppointments: 9,
        completedAppointments: 6,
        cancelledAppointments: 1,
      },
      {
        category: 'provider_type',
        value: 'clinic',
        totalAppointments: 10,
        completedAppointments: 7,
        cancelledAppointments: 2,
      },
    ];

    const analytics: ConsumerOrgPrivacySafeAnalytics = {
      members: {
        totalMembers: 20,
        enrolledMembers: 16,
        activeUsers: 9,
        activeEnrollments: 15,
        inactiveEnrollments: 1,
      },
      benefits: {
        totalPrograms: 3,
        activePrograms: 2,
        totalSessionsAllowed: 96,
        totalSessionsUsed: 31,
        totalSessionsRemaining: 65,
        utilizationRate: 32.29,
      },
      appointments: {
        totalAppointments: 22,
        pendingAppointments: 3,
        confirmedAppointments: 6,
        completedAppointments: 9,
        cancelledAppointments: 3,
        declinedAppointments: 1,
        noShowAppointments: 0,
        benefitBackedAppointments: 15,
        personalOrUnfundedAppointments: 7,
        uniqueMembersWithBookings: 9,
        upcomingAppointments: 6,
        cancelledVsCompletedRate: 25,
      },
      programUsage,
      monthlyTrend,
      anonymizedCategoryTrends,
    };

    expect(analytics.members.totalMembers).toBe(20);
    expect(analytics.members.activeUsers).toBe(9);
    expect(analytics.benefits.totalSessionsRemaining).toBe(65);
    expect(analytics.appointments.completedAppointments).toBe(9);
    expect(analytics.programUsage[0]?.programName).toBe('Core Wellness');
    expect(analytics.monthlyTrend[0]?.month).toBe('2026-07');
    expect(analytics.anonymizedCategoryTrends).toHaveLength(3);
  });

  it('does not include member appointment lists, notes, outcomes, therapist names, or direct member identifiers', () => {
    const analytics: ConsumerOrgPrivacySafeAnalytics = {
      members: {
        totalMembers: 4,
        enrolledMembers: 3,
        activeUsers: 2,
        activeEnrollments: 3,
        inactiveEnrollments: 0,
      },
      benefits: {
        totalPrograms: 1,
        activePrograms: 1,
        totalSessionsAllowed: 18,
        totalSessionsUsed: 5,
        totalSessionsRemaining: 13,
        utilizationRate: 27.78,
      },
      appointments: {
        totalAppointments: 5,
        pendingAppointments: 0,
        confirmedAppointments: 1,
        completedAppointments: 3,
        cancelledAppointments: 1,
        declinedAppointments: 0,
        noShowAppointments: 0,
        benefitBackedAppointments: 4,
        personalOrUnfundedAppointments: 1,
        uniqueMembersWithBookings: 2,
        upcomingAppointments: 1,
        cancelledVsCompletedRate: 25,
      },
      programUsage: [],
      monthlyTrend: [],
      anonymizedCategoryTrends: [],
    };

    const serialized = JSON.stringify(analytics).toLowerCase();

    expect(serialized).not.toContain('appointmentslist');
    expect(serialized).not.toContain('memberemail');
    expect(serialized).not.toContain('memberfullname');
    expect(serialized).not.toContain('memberuserid');
    expect(serialized).not.toContain('therapistname');
    expect(serialized).not.toContain('therapistemail');
    expect(serialized).not.toContain('note');
    expect(serialized).not.toContain('outcome');
  });

  it('supports privacy-safe empty dashboard states without requiring individual rows', () => {
    const emptyAnalytics: ConsumerOrgPrivacySafeAnalytics = {
      members: {
        totalMembers: 0,
        enrolledMembers: 0,
        activeUsers: 0,
        activeEnrollments: 0,
        inactiveEnrollments: 0,
      },
      benefits: {
        totalPrograms: 0,
        activePrograms: 0,
        totalSessionsAllowed: 0,
        totalSessionsUsed: 0,
        totalSessionsRemaining: 0,
        utilizationRate: 0,
      },
      appointments: {
        totalAppointments: 0,
        pendingAppointments: 0,
        confirmedAppointments: 0,
        completedAppointments: 0,
        cancelledAppointments: 0,
        declinedAppointments: 0,
        noShowAppointments: 0,
        benefitBackedAppointments: 0,
        personalOrUnfundedAppointments: 0,
        uniqueMembersWithBookings: 0,
        upcomingAppointments: 0,
        cancelledVsCompletedRate: 0,
      },
      programUsage: [],
      monthlyTrend: [],
      anonymizedCategoryTrends: [],
    };

    expect(emptyAnalytics.programUsage).toEqual([]);
    expect(emptyAnalytics.monthlyTrend).toEqual([]);
    expect(emptyAnalytics.anonymizedCategoryTrends).toEqual([]);
    expect(emptyAnalytics.appointments.totalAppointments).toBe(0);
  });
});