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
  createEmployeeBenefitEnrollment: jest.fn(),
  deleteEmployeeBenefitEnrollment: jest.fn(),
  getBenefitEnrollmentSummaryById: jest.fn(),
  getBenefitEnrollmentSummaryByMemberMembershipId: jest.fn(),
  getEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate: jest.fn(),
  listBenefitEnrollmentSummariesByOrg: jest.fn(),
  updateEmployeeBenefitEnrollment: jest.fn(),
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

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: jest.fn(),
}));

import { getOrganizationById } from '../../src/models/organization.model';
import {
  getBenefitEnrollmentSummaryById,
  getEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate,
  updateEmployeeBenefitEnrollment,
} from '../../src/models/employeeBenefitEnrollment.model';
import { consumeBenefitEnrollmentForBooking } from '../../src/services/benefit.service';

const mockedGetOrganizationById = jest.mocked(getOrganizationById);
const mockedGetEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate = jest.mocked(
  getEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate
);
const mockedUpdateEmployeeBenefitEnrollment = jest.mocked(
  updateEmployeeBenefitEnrollment
);
const mockedGetBenefitEnrollmentSummaryById = jest.mocked(
  getBenefitEnrollmentSummaryById
);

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
  createdAt: new Date(),
  updatedAt: new Date(),
};

const summary = {
  ...enrollment,
  sessionsUsed: 2,
  programName: 'Core plan',
  programDescription: null,
  memberUserId: 'member_user_1',
  memberEmail: 'member@example.com',
  memberFullName: 'Member One',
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

    mockedGetEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate.mockResolvedValue(
      enrollment
    );

    mockedUpdateEmployeeBenefitEnrollment.mockResolvedValue({
      ...enrollment,
      sessionsUsed: 2,
    });

    mockedGetBenefitEnrollmentSummaryById.mockResolvedValue(summary);
  });

  it('increments sessionsUsed for a valid company-org enrollment under row lock', async () => {
    const result = await consumeBenefitEnrollmentForBooking(
      'company_org_1',
      'member_membership_1',
      trx
    );

    expect(mockedGetEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate).toHaveBeenCalledWith(
      'company_org_1',
      'member_membership_1',
      trx
    );

    expect(mockedUpdateEmployeeBenefitEnrollment).toHaveBeenCalledWith(
      'company_org_1',
      'enrollment_1',
      { sessionsUsed: 2 },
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
    expect(mockedGetEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate).not.toHaveBeenCalled();
    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
  });

  it('blocks booking when quota is exhausted', async () => {
    mockedGetEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate.mockResolvedValue({
      ...enrollment,
      sessionsAllowed: 3,
      sessionsUsed: 3,
    });

    await expect(
      consumeBenefitEnrollmentForBooking('company_org_1', 'member_membership_1', trx)
    ).rejects.toThrow('BENEFIT_ENROLLMENT_EXHAUSTED');

    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
  });

  it('blocks booking when a company member has no assigned enrollment', async () => {
    mockedGetEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate.mockResolvedValue(null);

    await expect(
      consumeBenefitEnrollmentForBooking('company_org_1', 'member_membership_1', trx)
    ).rejects.toThrow('BENEFIT_ENROLLMENT_REQUIRED');

    expect(mockedUpdateEmployeeBenefitEnrollment).not.toHaveBeenCalled();
  });
});