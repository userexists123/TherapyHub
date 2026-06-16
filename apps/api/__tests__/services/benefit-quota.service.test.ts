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

import { getOrganizationById } from '../../src/models/organization.model';
import { getBenefitProgramById } from '../../src/models/benefitProgram.model';
import {
  getActiveBenefitQuotaWindowForEnrollmentForUpdate,
  updateBenefitQuotaWindow,
} from '../../src/models/benefitQuotaWindow.model';
import {
  getBenefitEnrollmentSummaryById,
  getSelectedBookableEmployeeBenefitEnrollmentForUpdate,
  updateEmployeeBenefitEnrollment,
} from '../../src/models/employeeBenefitEnrollment.model';
import { createBenefitUsageLedgerEntry } from '../../src/models/benefitUsageLedger.model';
import { writeAuditLog } from '../../src/services/auditLog.service';
import { consumeBenefitEnrollmentForBooking } from '../../src/services/benefit.service';

const mockedGetOrganizationById = jest.mocked(getOrganizationById);
const mockedGetBenefitProgramById = jest.mocked(getBenefitProgramById);
const mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate = jest.mocked(
  getActiveBenefitQuotaWindowForEnrollmentForUpdate
);
const mockedUpdateBenefitQuotaWindow = jest.mocked(updateBenefitQuotaWindow);
const mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate = jest.mocked(
  getSelectedBookableEmployeeBenefitEnrollmentForUpdate
);
const mockedUpdateEmployeeBenefitEnrollment = jest.mocked(
  updateEmployeeBenefitEnrollment
);
const mockedGetBenefitEnrollmentSummaryById = jest.mocked(
  getBenefitEnrollmentSummaryById
);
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

const validFrom = new Date(Date.now() - 60 * 60 * 1000);
const validUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);

const enrollment = {
  id: 'enrollment_1',
  orgId: 'company_org_1',
  programId: 'program_1',
  memberMembershipId: 'member_membership_1',
  sessionsAllowed: 3,
  sessionsUsed: 1,
  validFrom,
  validUntil,
  isActive: true,
  selectedAt: new Date(Date.now() - 30 * 60 * 1000),
  createdAt: new Date(),
  updatedAt: new Date(),
};

const program = {
  id: 'program_1',
  orgId: 'company_org_1',
  name: 'Core plan',
  description: null,
  sessionsAllowed: 3,
  priority: 0,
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

const quotaWindow = {
  id: 'quota_window_1',
  orgId: 'company_org_1',
  programId: 'program_1',
  enrollmentId: 'enrollment_1',
  memberMembershipId: 'member_membership_1',
  windowStartsAt: validFrom,
  windowEndsAt: validUntil,
  sessionsAllowed: 3,
  sessionsUsed: 1,
  rolloverPolicy: 'NO_ROLLOVER' as const,
  rolloverSessions: 0,
  rolloverFromWindowId: null,
  status: 'ACTIVE' as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const summary = {
  ...enrollment,
  sessionsUsed: 2,
  programName: 'Core plan',
  programDescription: null,
  programPriority: 0,
  quotaPeriodUnit: 'ANNUAL' as const,
  quotaPeriodAnchorMonth: validFrom.getUTCMonth() + 1,
  quotaPeriodAnchorDay: validFrom.getUTCDate(),
  rolloverPolicy: 'NO_ROLLOVER' as const,
  currentQuotaWindowId: 'quota_window_1',
  currentWindowStartsAt: validFrom,
  currentWindowEndsAt: validUntil,
  currentWindowSessionsAllowed: 3,
  currentWindowSessionsUsed: 2,
  currentWindowSessionsRemaining: 1,
  memberUserId: 'member_user_1',
  memberEmail: 'member@example.com',
  memberFullName: 'Member One',
  sessionsRemaining: 1,
  isCurrentlyActive: true,
};

describe('consumeBenefitEnrollmentForBooking', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockedGetOrganizationById.mockResolvedValue({
      id: 'company_org_1',
      name: 'Company Org',
      slug: 'company-org',
      type: 'company',
      kind: 'consumer_org',
      category: 'company',
      isInternal: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate.mockResolvedValue(
      enrollment
    );

    mockedGetBenefitProgramById.mockResolvedValue(program);

    mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate.mockResolvedValue(
      quotaWindow
    );

    mockedUpdateBenefitQuotaWindow.mockResolvedValue({
      ...quotaWindow,
      sessionsUsed: 2,
      updatedAt: new Date(),
    });

    mockedUpdateEmployeeBenefitEnrollment.mockResolvedValue({
      ...enrollment,
      sessionsUsed: 2,
      updatedAt: new Date(),
    });

    mockedGetBenefitEnrollmentSummaryById.mockResolvedValue(summary);

    mockedCreateBenefitUsageLedgerEntry.mockImplementation(async (input) => ({
      ...input,
    }));

    mockedWriteAuditLog.mockResolvedValue({
      id: 'audit_1',
      orgId: 'company_org_1',
      actorUserId: null,
      actorMembershipId: 'member_membership_1',
      action: 'benefit_usage.consume',
      targetType: 'BenefitUsageLedger',
      targetId: 'ledger_1',
      metadata: {},
      createdAt: new Date(),
    });
  });

  it('consumes from the selected active quota window under row lock and writes a usage ledger entry', async () => {
    const result = await consumeBenefitEnrollmentForBooking(
      'company_org_1',
      'member_membership_1',
      trx
    );

    expect(
      mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate
    ).toHaveBeenCalledWith(
      'company_org_1',
      'member_membership_1',
      'USER_SELECTED',
      trx
    );

    expect(mockedGetBenefitProgramById).toHaveBeenCalledWith(
      'company_org_1',
      'program_1',
      trx
    );

    expect(
      mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate
    ).toHaveBeenCalledWith(
      'company_org_1',
      'enrollment_1',
      expect.any(Date),
      trx
    );

    expect(mockedUpdateBenefitQuotaWindow).toHaveBeenCalledWith(
      'company_org_1',
      'quota_window_1',
      { sessionsUsed: 2 },
      trx
    );

    expect(mockedUpdateEmployeeBenefitEnrollment).toHaveBeenCalledWith(
      'company_org_1',
      'enrollment_1',
      { sessionsUsed: 2 },
      trx
    );

    expect(mockedCreateBenefitUsageLedgerEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'company_org_1',
        enrollmentId: 'enrollment_1',
        quotaWindowId: 'quota_window_1',
        programId: 'program_1',
        memberMembershipId: 'member_membership_1',
        appointmentId: null,
        eventType: 'CONSUME',
        quantity: 1,
        balanceAfter: 1,
        reason: 'booking.consume',
        createdByUserId: null,
        createdByMembershipId: 'member_membership_1',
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

    expect(result).toEqual(summary);
  });

  it('attaches appointmentId to the quota ledger entry when booking passes one', async () => {
    await consumeBenefitEnrollmentForBooking(
      'company_org_1',
      'member_membership_1',
      trx,
      'appointment_1'
    );

    expect(mockedCreateBenefitUsageLedgerEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentId: 'appointment_1',
        quotaWindowId: 'quota_window_1',
        eventType: 'CONSUME',
      }),
      trx
    );
  });

  it('does not require benefit quota for provider org bookings', async () => {
    mockedGetOrganizationById.mockResolvedValue({
      id: 'clinic_org_1',
      name: 'Provider Org',
      slug: 'provider-org',
      type: 'clinic',
      kind: 'provider_org',
      category: 'clinic',
      isInternal: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await consumeBenefitEnrollmentForBooking(
      'clinic_org_1',
      'member_membership_1',
      trx
    );

    expect(result).toBeNull();

    expect(
      mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate
    ).not.toHaveBeenCalled();
    expect(mockedGetBenefitProgramById).not.toHaveBeenCalled();
    expect(
      mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate
    ).not.toHaveBeenCalled();
    expect(mockedUpdateBenefitQuotaWindow).not.toHaveBeenCalled();
    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
    expect(mockedCreateBenefitUsageLedgerEntry).not.toHaveBeenCalled();
  });

  it('blocks booking when the selected active quota window is exhausted', async () => {
    mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate.mockResolvedValue({
      ...quotaWindow,
      sessionsAllowed: 3,
      sessionsUsed: 3,
    });

    await expect(
      consumeBenefitEnrollmentForBooking(
        'company_org_1',
        'member_membership_1',
        trx
      )
    ).rejects.toThrow('BENEFIT_ENROLLMENT_EXHAUSTED');

    expect(mockedUpdateBenefitQuotaWindow).not.toHaveBeenCalled();
    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
    expect(mockedCreateBenefitUsageLedgerEntry).not.toHaveBeenCalled();
  });

  it('blocks booking when a company member has no assigned bookable enrollment', async () => {
    mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate.mockResolvedValue(
      null
    );

    await expect(
      consumeBenefitEnrollmentForBooking(
        'company_org_1',
        'member_membership_1',
        trx
      )
    ).rejects.toThrow('BENEFIT_ENROLLMENT_REQUIRED');

    expect(mockedGetBenefitProgramById).not.toHaveBeenCalled();
    expect(mockedUpdateBenefitQuotaWindow).not.toHaveBeenCalled();
    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
    expect(mockedCreateBenefitUsageLedgerEntry).not.toHaveBeenCalled();
  });

  it('blocks booking when the selected enrollment is inactive', async () => {
    mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate.mockResolvedValue({
      ...enrollment,
      isActive: false,
    });

    await expect(
      consumeBenefitEnrollmentForBooking(
        'company_org_1',
        'member_membership_1',
        trx
      )
    ).rejects.toThrow('BENEFIT_ENROLLMENT_INACTIVE');

    expect(mockedUpdateBenefitQuotaWindow).not.toHaveBeenCalled();
    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
    expect(mockedCreateBenefitUsageLedgerEntry).not.toHaveBeenCalled();
  });

  it('blocks booking when the selected enrollment is outside its valid dates', async () => {
    mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate.mockResolvedValue({
      ...enrollment,
      validFrom: new Date(Date.now() + 24 * 60 * 60 * 1000),
      validUntil: new Date(Date.now() + 48 * 60 * 60 * 1000),
    });

    await expect(
      consumeBenefitEnrollmentForBooking(
        'company_org_1',
        'member_membership_1',
        trx
      )
    ).rejects.toThrow('BENEFIT_ENROLLMENT_INACTIVE');

    expect(mockedUpdateBenefitQuotaWindow).not.toHaveBeenCalled();
    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
    expect(mockedCreateBenefitUsageLedgerEntry).not.toHaveBeenCalled();
  });

  it('blocks booking when the benefit program is inactive', async () => {
    mockedGetBenefitProgramById.mockResolvedValue({
      ...program,
      isActive: false,
    });

    await expect(
      consumeBenefitEnrollmentForBooking(
        'company_org_1',
        'member_membership_1',
        trx
      )
    ).rejects.toThrow('BENEFIT_PROGRAM_INACTIVE');

    expect(mockedUpdateBenefitQuotaWindow).not.toHaveBeenCalled();
    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
    expect(mockedCreateBenefitUsageLedgerEntry).not.toHaveBeenCalled();
  });

  it('creates or resolves the active quota window before consuming quota', async () => {
    expect(
      mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate
    ).not.toHaveBeenCalled();

    await consumeBenefitEnrollmentForBooking(
      'company_org_1',
      'member_membership_1',
      trx
    );

    expect(
      mockedGetActiveBenefitQuotaWindowForEnrollmentForUpdate
    ).toHaveBeenCalledWith(
      'company_org_1',
      'enrollment_1',
      expect.any(Date),
      trx
    );

    expect(mockedUpdateBenefitQuotaWindow).toHaveBeenCalledWith(
      'company_org_1',
      'quota_window_1',
      { sessionsUsed: 2 },
      trx
    );
  });
});