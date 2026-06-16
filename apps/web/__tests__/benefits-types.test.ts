import type {
  BenefitEnrollment,
  BenefitProgram,
  BenefitUsageLedger,
  CurrentMemberBenefitSummary,
} from '@/types/benefits';

describe('benefit phase 13 frontend types', () => {
  it('supports overlapping programs, selected enrollment, priority, and ledger entries', () => {
    const program: BenefitProgram = {
      id: 'program_1',
      orgId: 'org_1',
      name: 'Priority Benefit',
      description: null,
      sessionsAllowed: 6,
      priority: 100,
      validFrom: '2026-01-01T00:00:00.000Z',
      validUntil: '2026-12-31T23:59:59.999Z',
      isActive: true,
      metadata: {},
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const enrollment: BenefitEnrollment = {
      id: 'enrollment_1',
      orgId: 'org_1',
      programId: program.id,
      memberMembershipId: 'membership_1',
      sessionsAllowed: 6,
      sessionsUsed: 1,
      validFrom: program.validFrom,
      validUntil: program.validUntil,
      isActive: true,
      selectedAt: '2026-06-28T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      programName: program.name,
      programDescription: program.description,
      programPriority: program.priority,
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
      programId: program.id,
      memberMembershipId: enrollment.memberMembershipId,
      appointmentId: 'appointment_1',
      eventType: 'CONSUME',
      quantity: 1,
      balanceAfter: 5,
      reason: 'booking.consume',
      metadata: {},
      createdAt: '2026-06-28T00:00:00.000Z',
      createdByUserId: null,
      createdByMembershipId: enrollment.memberMembershipId,
    };

    const summary: CurrentMemberBenefitSummary = {
      enrollment,
      enrollments: [enrollment],
      selectedEnrollment: enrollment,
      sessionsRemaining: enrollment.sessionsRemaining,
      isCurrentlyActive: true,
      selectionStrategy: 'USER_SELECTED',
    };

    expect(summary.enrollments).toHaveLength(1);
    expect(summary.selectedEnrollment?.programPriority).toBe(100);
    expect(ledgerEntry.eventType).toBe('CONSUME');
    expect(ledgerEntry.balanceAfter).toBe(5);
  });
});