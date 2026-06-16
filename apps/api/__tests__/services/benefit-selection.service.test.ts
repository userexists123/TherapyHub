import type { Knex } from 'knex';

jest.mock('../../src/db/knex', () => ({
  getDb: jest.fn(),
}));

jest.mock('../../src/models/benefitProgram.model', () => ({
  createBenefitProgram: jest.fn(),
  getBenefitProgramById: jest.fn(),
  listBenefitProgramsByOrg: jest.fn(),
  updateBenefitProgram: jest.fn(),
}));

jest.mock('../../src/models/benefitQuotaWindow.model', () => ({
  createBenefitQuotaWindow: jest.fn(),
  findBenefitQuotaWindowForEnrollmentPeriodForUpdate: jest.fn(),
  getActiveBenefitQuotaWindowForEnrollmentForUpdate: jest.fn(),
  updateBenefitQuotaWindow: jest.fn(),
}));

jest.mock('../../src/models/employeeBenefitEnrollment.model', () => ({
  clearSelectedBenefitEnrollmentsForMember: jest.fn(),
  createEmployeeBenefitEnrollment: jest.fn(),
  deleteEmployeeBenefitEnrollment: jest.fn(),
  getBenefitEnrollmentSummaryById: jest.fn(),
  getEmployeeBenefitEnrollmentByIdForUpdate: jest.fn(),
  getEmployeeBenefitEnrollmentByMemberAndProgram: jest.fn(),
  getSelectedBookableEmployeeBenefitEnrollmentForUpdate: jest.fn(),
  listBenefitEnrollmentSummariesByMemberMembershipId: jest.fn(),
  listBenefitEnrollmentSummariesByOrg: jest.fn(),
  updateEmployeeBenefitEnrollment: jest.fn(),
}));

jest.mock('../../src/models/benefitUsageLedger.model', () => ({
  createBenefitUsageLedgerEntry: jest.fn(),
  listBenefitUsageLedgerEntriesForEnrollment: jest.fn(),
}));

jest.mock('../../src/models/membership.model', () => ({
  getMembershipById: jest.fn(),
  listOrgMembersByRole: jest.fn(),
}));

jest.mock('../../src/models/organization.model', () => {
  const actual = jest.requireActual('../../src/models/organization.model');

  return {
    ...actual,
    getOrganizationById: jest.fn(),
  };
});

jest.mock('../../src/models/appointment.model', () => ({
  getConsumerOrgAppointmentAggregateStats: jest.fn(),
}));

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: jest.fn(),
}));

import { getDb } from '../../src/db/knex';
import { getOrganizationById } from '../../src/models/organization.model';
import { getBenefitProgramById } from '../../src/models/benefitProgram.model';
import {
  createBenefitQuotaWindow,
  getActiveBenefitQuotaWindowForEnrollmentForUpdate,
  updateBenefitQuotaWindow,
} from '../../src/models/benefitQuotaWindow.model';
import {
  clearSelectedBenefitEnrollmentsForMember,
  createEmployeeBenefitEnrollment,
  getBenefitEnrollmentSummaryById,
  getEmployeeBenefitEnrollmentByIdForUpdate,
  getEmployeeBenefitEnrollmentByMemberAndProgram,
  getSelectedBookableEmployeeBenefitEnrollmentForUpdate,
  listBenefitEnrollmentSummariesByMemberMembershipId,
  updateEmployeeBenefitEnrollment,
} from '../../src/models/employeeBenefitEnrollment.model';
import { getMembershipById } from '../../src/models/membership.model';
import { createBenefitUsageLedgerEntry } from '../../src/models/benefitUsageLedger.model';
import { writeAuditLog } from '../../src/services/auditLog.service';
import {
  assignBenefitEnrollmentForOrg,
  consumeBenefitEnrollmentForBooking,
  getCurrentMemberBenefitSummary,
  selectBenefitEnrollmentForOrg,
} from '../../src/services/benefit.service';

const mockedGetDb = jest.mocked(getDb);
const mockedGetOrganizationById = jest.mocked(getOrganizationById);
const mockedGetBenefitProgramById = jest.mocked(getBenefitProgramById);
const mockedCreateBenefitQuotaWindow = jest.mocked(createBenefitQuotaWindow);
const mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate = jest.mocked(
  getActiveBenefitQuotaWindowForEnrollmentForUpdate
);
const mockedUpdateBenefitQuotaWindow = jest.mocked(updateBenefitQuotaWindow);
const mockedClearSelectedBenefitEnrollmentsForMember = jest.mocked(
  clearSelectedBenefitEnrollmentsForMember
);
const mockedCreateEmployeeBenefitEnrollment = jest.mocked(
  createEmployeeBenefitEnrollment
);
const mockedGetBenefitEnrollmentSummaryById = jest.mocked(
  getBenefitEnrollmentSummaryById
);
const mockedGetEmployeeBenefitEnrollmentByIdForUpdate = jest.mocked(
  getEmployeeBenefitEnrollmentByIdForUpdate
);
const mockedGetEmployeeBenefitEnrollmentByMemberAndProgram = jest.mocked(
  getEmployeeBenefitEnrollmentByMemberAndProgram
);
const mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate = jest.mocked(
  getSelectedBookableEmployeeBenefitEnrollmentForUpdate
);
const mockedListBenefitEnrollmentSummariesByMemberMembershipId = jest.mocked(
  listBenefitEnrollmentSummariesByMemberMembershipId
);
const mockedUpdateEmployeeBenefitEnrollment = jest.mocked(
  updateEmployeeBenefitEnrollment
);
const mockedGetMembershipById = jest.mocked(getMembershipById);
const mockedCreateBenefitUsageLedgerEntry = jest.mocked(
  createBenefitUsageLedgerEntry
);
const mockedWriteAuditLog = jest.mocked(writeAuditLog);

function createMockTransaction(): Knex.Transaction {
  const chain = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    update: jest.fn().mockResolvedValue(0),
  };

  return jest.fn(() => chain) as unknown as Knex.Transaction;
}

const trx = createMockTransaction();

function arrangeTransaction() {
  mockedGetDb.mockReturnValue({
    transaction: jest.fn(async (handler: (transaction: Knex.Transaction) => unknown) =>
      handler(trx)
    ),
  } as never);
}

const validFrom = new Date(Date.now() - 60 * 60 * 1000);
const validUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

const consumerOrg = {
  id: 'company_org_1',
  name: 'Company Org',
  slug: 'company-org',
  type: 'company' as const,
  kind: 'consumer_org' as const,
  category: 'company' as const,
  isInternal: false,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const memberMembership = {
  id: 'member_membership_1',
  orgId: 'company_org_1',
  userId: 'member_user_1',
  roles: ['Member' as const],
  createdAt: new Date(),
  updatedAt: new Date(),
};

const programA = {
  id: 'program_a',
  orgId: 'company_org_1',
  name: 'Core plan',
  description: null,
  sessionsAllowed: 6,
  priority: 10,
  validFrom,
  validUntil,
  quotaPeriodUnit: 'ANNUAL' as const,
  quotaPeriodAnchorMonth: validFrom.getUTCMonth() + 1,
  quotaPeriodAnchorDay: validFrom.getUTCDate(),
  rolloverPolicy: 'NO_ROLLOVER' as const,
  isActive: true,
  metadata: {},
  createdAt: new Date(),
  updatedAt: new Date(),
};

const programB = {
  ...programA,
  id: 'program_b',
  name: 'Premium plan',
  sessionsAllowed: 10,
  priority: 100,
};

const enrollmentA = {
  id: 'enrollment_a',
  orgId: 'company_org_1',
  programId: 'program_a',
  memberMembershipId: 'member_membership_1',
  sessionsAllowed: 6,
  sessionsUsed: 0,
  validFrom,
  validUntil,
  isActive: true,
  selectedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const enrollmentB = {
  ...enrollmentA,
  id: 'enrollment_b',
  programId: 'program_b',
  sessionsAllowed: 10,
  selectedAt: new Date(),
};

const quotaWindowA = {
  id: 'quota_window_a',
  orgId: 'company_org_1',
  programId: 'program_a',
  enrollmentId: 'enrollment_a',
  memberMembershipId: 'member_membership_1',
  windowStartsAt: validFrom,
  windowEndsAt: validUntil,
  sessionsAllowed: 6,
  sessionsUsed: 0,
  rolloverPolicy: 'NO_ROLLOVER' as const,
  rolloverSessions: 0,
  rolloverFromWindowId: null,
  status: 'ACTIVE' as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const quotaWindowB = {
  ...quotaWindowA,
  id: 'quota_window_b',
  programId: 'program_b',
  enrollmentId: 'enrollment_b',
  sessionsAllowed: 10,
  sessionsUsed: 1,
};

const enrollmentSummaryA = {
  ...enrollmentA,
  programName: 'Core plan',
  programDescription: null,
  programPriority: 10,
  quotaPeriodUnit: 'ANNUAL' as const,
  quotaPeriodAnchorMonth: validFrom.getUTCMonth() + 1,
  quotaPeriodAnchorDay: validFrom.getUTCDate(),
  rolloverPolicy: 'NO_ROLLOVER' as const,
  currentQuotaWindowId: 'quota_window_a',
  currentWindowStartsAt: validFrom,
  currentWindowEndsAt: validUntil,
  currentWindowSessionsAllowed: 6,
  currentWindowSessionsUsed: 0,
  currentWindowSessionsRemaining: 6,
  memberUserId: 'member_user_1',
  memberEmail: 'member@example.com',
  memberFullName: 'Member One',
  sessionsRemaining: 6,
  isCurrentlyActive: true,
};

const enrollmentSummarySelected = {
  ...enrollmentB,
  id: 'enrollment_selected',
  programId: 'program_b',
  selectedAt: new Date(Date.now() - 30 * 60 * 1000),
  programName: 'Premium plan',
  programDescription: null,
  programPriority: 100,
  quotaPeriodUnit: 'ANNUAL' as const,
  quotaPeriodAnchorMonth: validFrom.getUTCMonth() + 1,
  quotaPeriodAnchorDay: validFrom.getUTCDate(),
  rolloverPolicy: 'NO_ROLLOVER' as const,
  currentQuotaWindowId: 'quota_window_selected',
  currentWindowStartsAt: validFrom,
  currentWindowEndsAt: validUntil,
  currentWindowSessionsAllowed: 6,
  currentWindowSessionsUsed: 1,
  currentWindowSessionsRemaining: 5,
  memberUserId: 'member_user_1',
  memberEmail: 'member@example.com',
  memberFullName: 'Member One',
  sessionsRemaining: 5,
  isCurrentlyActive: true,
};

const inactiveEnrollmentSummary = {
  ...enrollmentSummaryA,
  id: 'enrollment_inactive',
  isActive: false,
  selectedAt: null,
  currentQuotaWindowId: 'quota_window_inactive',
  currentWindowSessionsUsed: 6,
  currentWindowSessionsRemaining: 0,
  sessionsRemaining: 0,
  isCurrentlyActive: false,
};

describe('benefit phase 13 service behavior', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    arrangeTransaction();

    mockedGetOrganizationById.mockResolvedValue(consumerOrg);
    mockedGetMembershipById.mockResolvedValue(memberMembership);
    mockedGetBenefitProgramById.mockResolvedValue(programA);
    mockedGetEmployeeBenefitEnrollmentByMemberAndProgram.mockResolvedValue(null);
    mockedCreateEmployeeBenefitEnrollment.mockResolvedValue(enrollmentA);
    mockedUpdateEmployeeBenefitEnrollment.mockImplementation(
      async (_orgId, _enrollmentId, patch) => ({
        ...enrollmentA,
        ...patch,
        updatedAt: new Date(),
      })
    );
    mockedClearSelectedBenefitEnrollmentsForMember.mockResolvedValue(undefined);
    mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate.mockResolvedValue(
      quotaWindowA
    );
    mockedCreateBenefitQuotaWindow.mockResolvedValue(quotaWindowA);
    mockedGetBenefitEnrollmentSummaryById.mockResolvedValue(enrollmentSummaryA);
    mockedCreateBenefitUsageLedgerEntry.mockImplementation(async (input) => ({
      ...input,
    }));
    mockedWriteAuditLog.mockResolvedValue({
      id: 'audit_1',
      orgId: 'company_org_1',
      actorUserId: null,
      actorMembershipId: 'admin_membership_1',
      action: 'benefit_enrollment.assigned',
      targetType: 'EmployeeBenefitEnrollment',
      targetId: 'enrollment_a',
      metadata: {},
      createdAt: new Date(),
    });
  });

  it('allows assigning more than one benefit program to the same member', async () => {
    mockedGetBenefitProgramById.mockResolvedValueOnce(programA);
    mockedGetEmployeeBenefitEnrollmentByMemberAndProgram.mockResolvedValueOnce(
      null
    );
    mockedCreateEmployeeBenefitEnrollment.mockResolvedValueOnce(enrollmentA);
    mockedGetBenefitEnrollmentSummaryById.mockResolvedValueOnce(
      enrollmentSummaryA
    );

    const first = await assignBenefitEnrollmentForOrg(
      'company_org_1',
      {
        memberMembershipId: 'member_membership_1',
        programId: 'program_a',
      },
      {
        userId: 'admin_user_1',
        membershipId: 'admin_membership_1',
      }
    );

    mockedGetBenefitProgramById.mockResolvedValueOnce(programB);
    mockedGetEmployeeBenefitEnrollmentByMemberAndProgram.mockResolvedValueOnce(
      null
    );
    mockedCreateEmployeeBenefitEnrollment.mockResolvedValueOnce(enrollmentB);
    mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate.mockResolvedValueOnce(
      quotaWindowB
    );
    mockedGetBenefitEnrollmentSummaryById.mockResolvedValueOnce({
      ...enrollmentSummaryA,
      id: 'enrollment_b',
      programId: 'program_b',
      programName: 'Premium plan',
      programPriority: 100,
      sessionsAllowed: 10,
      sessionsRemaining: 10,
      currentQuotaWindowId: 'quota_window_b',
      currentWindowSessionsAllowed: 10,
      currentWindowSessionsUsed: 0,
      currentWindowSessionsRemaining: 10,
    });

    const second = await assignBenefitEnrollmentForOrg(
      'company_org_1',
      {
        memberMembershipId: 'member_membership_1',
        programId: 'program_b',
      },
      {
        userId: 'admin_user_1',
        membershipId: 'admin_membership_1',
      }
    );

    expect(first.programId).toBe('program_a');
    expect(second.programId).toBe('program_b');

    expect(mockedCreateEmployeeBenefitEnrollment).toHaveBeenCalledTimes(2);
    expect(mockedCreateEmployeeBenefitEnrollment).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        orgId: 'company_org_1',
        programId: 'program_a',
        memberMembershipId: 'member_membership_1',
      }),
      trx
    );
    expect(mockedCreateEmployeeBenefitEnrollment).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        orgId: 'company_org_1',
        programId: 'program_b',
        memberMembershipId: 'member_membership_1',
      }),
      trx
    );
  });

  it('clears previous selected benefit when selecting an enrollment', async () => {
    mockedGetEmployeeBenefitEnrollmentByIdForUpdate.mockResolvedValue(
      enrollmentB
    );
    mockedUpdateEmployeeBenefitEnrollment.mockResolvedValue({
      ...enrollmentB,
      selectedAt: new Date(),
    });
    mockedGetBenefitProgramById.mockResolvedValue(programB);
    mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate.mockResolvedValue(
      quotaWindowB
    );
    mockedGetBenefitEnrollmentSummaryById.mockResolvedValue(
      enrollmentSummarySelected
    );

    const selected = await selectBenefitEnrollmentForOrg(
      'company_org_1',
      {
        enrollmentId: 'enrollment_b',
      },
      {
        userId: 'admin_user_1',
        membershipId: 'admin_membership_1',
      }
    );

    expect(mockedClearSelectedBenefitEnrollmentsForMember).toHaveBeenCalledWith(
      'company_org_1',
      'member_membership_1',
      trx
    );

    expect(mockedUpdateEmployeeBenefitEnrollment).toHaveBeenCalledWith(
      'company_org_1',
      'enrollment_b',
      expect.objectContaining({
        selectedAt: expect.any(Date),
      }),
      trx
    );

    expect(selected.id).toBe('enrollment_selected');
    expect(selected.currentQuotaWindowId).toBe('quota_window_selected');
  });

  it('returns all member enrollments and the selected active enrollment in member summary', async () => {
    mockedListBenefitEnrollmentSummariesByMemberMembershipId.mockResolvedValue([
      inactiveEnrollmentSummary,
      enrollmentSummarySelected,
    ]);

    const summary = await getCurrentMemberBenefitSummary(
      'company_org_1',
      'member_membership_1'
    );

    expect(
      mockedListBenefitEnrollmentSummariesByMemberMembershipId
    ).toHaveBeenCalledWith('company_org_1', 'member_membership_1');

    expect(summary.enrollments).toHaveLength(2);
    expect(summary.selectedEnrollment?.id).toBe('enrollment_selected');
    expect(summary.enrollment?.id).toBe('enrollment_selected');
    expect(summary.sessionsRemaining).toBe(5);
    expect(summary.isCurrentlyActive).toBe(true);
    expect(summary.selectionStrategy).toBe('USER_SELECTED');
  });

  it('writes a usage ledger entry when benefit quota is consumed', async () => {
    mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate.mockResolvedValue(
      enrollmentB
    );
    mockedGetBenefitProgramById.mockResolvedValue(programB);
    mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate.mockResolvedValue(
      quotaWindowB
    );
    mockedUpdateBenefitQuotaWindow.mockResolvedValue({
      ...quotaWindowB,
      sessionsUsed: 2,
    });
    mockedUpdateEmployeeBenefitEnrollment.mockResolvedValue({
      ...enrollmentB,
      sessionsUsed: 1,
    });
    mockedGetBenefitEnrollmentSummaryById.mockResolvedValue({
      ...enrollmentSummarySelected,
      sessionsUsed: 1,
      currentWindowSessionsUsed: 2,
      currentWindowSessionsRemaining: 8,
      sessionsRemaining: 8,
    });

    await consumeBenefitEnrollmentForBooking(
      'company_org_1',
      'member_membership_1',
      trx,
      'appointment_1'
    );

    expect(mockedUpdateBenefitQuotaWindow).toHaveBeenCalledWith(
      'company_org_1',
      'quota_window_b',
      {
        sessionsUsed: 2,
      },
      trx
    );

    expect(mockedCreateBenefitUsageLedgerEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'company_org_1',
        enrollmentId: 'enrollment_b',
        quotaWindowId: 'quota_window_b',
        programId: 'program_b',
        memberMembershipId: 'member_membership_1',
        appointmentId: 'appointment_1',
        eventType: 'CONSUME',
        quantity: 1,
        balanceAfter: 8,
        reason: 'booking.consume',
      }),
      trx
    );

    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'company_org_1',
        action: 'benefit_usage.consume',
        targetType: 'BenefitUsageLedger',
      }),
      trx
    );
  });
});