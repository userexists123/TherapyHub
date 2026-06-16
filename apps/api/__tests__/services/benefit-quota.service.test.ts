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

jest.mock('../../src/models/employeeBenefitEnrollment.model', () => ({
  clearSelectedBenefitEnrollmentsForMember: jest.fn(),
  createEmployeeBenefitEnrollment: jest.fn(),
  deleteEmployeeBenefitEnrollment: jest.fn(),
  getBenefitEnrollmentSummaryById: jest.fn(),
  getBenefitEnrollmentSummaryByMemberMembershipId: jest.fn(),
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
import {
  getBenefitEnrollmentSummaryById,
  getSelectedBookableEmployeeBenefitEnrollmentForUpdate,
  updateEmployeeBenefitEnrollment,
} from '../../src/models/employeeBenefitEnrollment.model';
import { createBenefitUsageLedgerEntry } from '../../src/models/benefitUsageLedger.model';
import { writeAuditLog } from '../../src/services/auditLog.service';
import { consumeBenefitEnrollmentForBooking } from '../../src/services/benefit.service';

const mockedGetOrganizationById = jest.mocked(getOrganizationById);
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

const trx = {} as Knex.Transaction;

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

const summary = {
  ...enrollment,
  sessionsUsed: 2,
  programName: 'Core plan',
  programDescription: null,
  programPriority: 0,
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

    mockedUpdateEmployeeBenefitEnrollment.mockResolvedValue({
      ...enrollment,
      sessionsUsed: 2,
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

  it('increments sessionsUsed for a valid company-org enrollment under row lock and writes a usage ledger entry', async () => {
    const result = await consumeBenefitEnrollmentForBooking(
      'company_org_1',
      'member_membership_1',
      trx
    );

    expect(mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate).toHaveBeenCalledWith(
      'company_org_1',
      'member_membership_1',
      'USER_SELECTED',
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
    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
    expect(mockedCreateBenefitUsageLedgerEntry).not.toHaveBeenCalled();
  });

  it('blocks booking when quota is exhausted', async () => {
    mockedGetSelectedBookableEmployeeBenefitEnrollmentForUpdate.mockResolvedValue({
      ...enrollment,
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

    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
    expect(mockedCreateBenefitUsageLedgerEntry).not.toHaveBeenCalled();
  });
});