import type {
  BenefitEnrollment,
  BenefitProgram,
  BenefitQuotaWindow,
  BenefitUsageLedger,
  CurrentMemberBenefitSummary,
} from '@/types/benefits';

describe('benefit phase 13 frontend types', () => {
  it('supports overlapping programs, selected enrollment, quota windows, funding choices, and ledger entries', () => {
    const program: BenefitProgram = {
      id: 'program_1',
      orgId: 'org_1',
      name: 'Priority Benefit',
      description: null,
      sessionsAllowed: 6,
      priority: 100,
      validFrom: '2026-01-01T00:00:00.000Z',
      validUntil: '2026-12-31T23:59:59.999Z',
      quotaPeriodUnit: 'ANNUAL',
      quotaPeriodAnchorMonth: 1,
      quotaPeriodAnchorDay: 1,
      rolloverPolicy: 'NO_ROLLOVER',
      isActive: true,
      metadata: {},
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const quotaWindow: BenefitQuotaWindow = {
      id: 'window_1',
      orgId: 'org_1',
      programId: program.id,
      enrollmentId: 'enrollment_1',
      memberMembershipId: 'membership_1',
      windowStartsAt: '2026-01-01T00:00:00.000Z',
      windowEndsAt: '2026-12-31T23:59:59.999Z',
      sessionsAllowed: 6,
      sessionsUsed: 1,
      rolloverPolicy: 'NO_ROLLOVER',
      rolloverSessions: 0,
      rolloverFromWindowId: null,
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-06-30T00:00:00.000Z',
    };

    const enrollment: BenefitEnrollment = {
      id: quotaWindow.enrollmentId,
      orgId: 'org_1',
      programId: program.id,
      memberMembershipId: quotaWindow.memberMembershipId,
      sessionsAllowed: 6,
      sessionsUsed: 1,
      validFrom: program.validFrom,
      validUntil: program.validUntil,
      isActive: true,
      selectedAt: '2026-06-28T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-06-30T00:00:00.000Z',
      programName: program.name,
      programDescription: program.description,
      programPriority: program.priority,
      quotaPeriodUnit: program.quotaPeriodUnit,
      quotaPeriodAnchorMonth: program.quotaPeriodAnchorMonth,
      quotaPeriodAnchorDay: program.quotaPeriodAnchorDay,
      rolloverPolicy: program.rolloverPolicy,
      currentQuotaWindowId: quotaWindow.id,
      currentWindowStartsAt: quotaWindow.windowStartsAt,
      currentWindowEndsAt: quotaWindow.windowEndsAt,
      currentWindowSessionsAllowed: quotaWindow.sessionsAllowed,
      currentWindowSessionsUsed: quotaWindow.sessionsUsed,
      currentWindowSessionsRemaining: 5,
      memberUserId: 'user_1',
      memberEmail: 'member@example.com',
      memberFullName: 'Member User',
      sessionsRemaining: 5,
      isCurrentlyActive: true,
    };

    const ledgerEntry: BenefitUsageLedger = {
      id: 'ledger_1',
      orgId: 'org_1',
      enrollmentId: enrollment.id,
      quotaWindowId: quotaWindow.id,
      programId: program.id,
      memberMembershipId: enrollment.memberMembershipId,
      appointmentId: 'appointment_1',
      eventType: 'CONSUME',
      quantity: 1,
      balanceAfter: 5,
      reason: 'booking.consume',
      metadata: {
        windowStartsAt: quotaWindow.windowStartsAt,
        windowEndsAt: quotaWindow.windowEndsAt,
      },
      createdAt: '2026-06-30T00:00:00.000Z',
      createdByUserId: null,
      createdByMembershipId: enrollment.memberMembershipId,
    };

    const summary: CurrentMemberBenefitSummary = {
      enrollment,
      enrollments: [enrollment],
      currentWindows: [enrollment],
      selectedEnrollment: enrollment,
      sessionsRemaining: enrollment.currentWindowSessionsRemaining ?? 0,
      isCurrentlyActive: true,
      selectionStrategy: 'USER_SELECTED',
      fundingChoices: [
        {
          type: 'ORG_BENEFIT',
          label: 'Use Priority Benefit',
          available: true,
          reason: null,
          enrollmentId: enrollment.id,
          programId: program.id,
          programName: program.name,
          sessionsRemaining: enrollment.currentWindowSessionsRemaining,
          windowStartsAt: quotaWindow.windowStartsAt,
          windowEndsAt: quotaWindow.windowEndsAt,
        },
        {
          type: 'PERSONAL',
          label: 'Book personally / self-pay',
          available: true,
          reason: null,
          enrollmentId: null,
          programId: null,
          programName: null,
          sessionsRemaining: null,
          windowStartsAt: null,
          windowEndsAt: null,
        },
      ],
    };

    expect(summary.enrollments).toHaveLength(1);
    expect(summary.currentWindows).toHaveLength(1);
    expect(summary.fundingChoices).toHaveLength(2);
    expect(summary.fundingChoices[0]?.type).toBe('ORG_BENEFIT');
    expect(summary.fundingChoices[0]?.available).toBe(true);
    expect(summary.fundingChoices[1]?.type).toBe('PERSONAL');
    expect(summary.fundingChoices[1]?.available).toBe(true);
    expect(summary.selectedEnrollment?.programPriority).toBe(100);
    expect(summary.selectedEnrollment?.currentQuotaWindowId).toBe('window_1');
    expect(program.rolloverPolicy).toBe('NO_ROLLOVER');
    expect(ledgerEntry.quotaWindowId).toBe('window_1');
    expect(ledgerEntry.eventType).toBe('CONSUME');
    expect(ledgerEntry.balanceAfter).toBe(5);
  });
});