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

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: jest.fn(),
}));

import { getDb } from '../../src/db/knex';
import { getOrganizationById } from '../../src/models/organization.model';
import { listBenefitEnrollmentSummariesByMemberMembershipId } from '../../src/models/employeeBenefitEnrollment.model';
import { getCurrentMemberBenefitSummary } from '../../src/services/benefit.service';

const mockedGetDb = jest.mocked(getDb);
const mockedGetOrganizationById = jest.mocked(getOrganizationById);
const mockedListBenefitEnrollmentSummariesByMemberMembershipId = jest.mocked(
  listBenefitEnrollmentSummariesByMemberMembershipId
);

const now = new Date();
const validFrom = new Date(now.getTime() - 24 * 60 * 60 * 1000);
const validUntil = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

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

const selectedBookableEnrollment = {
  id: 'enrollment_selected',
  orgId: 'company_org_1',
  programId: 'program_premium',
  memberMembershipId: 'member_membership_1',
  sessionsAllowed: 10,
  sessionsUsed: 2,
  validFrom,
  validUntil,
  isActive: true,
  selectedAt: new Date(now.getTime() - 60 * 60 * 1000),
  createdAt: new Date(),
  updatedAt: new Date(),
  programName: 'Premium Wellness',
  programDescription: 'Higher priority care benefit.',
  programPriority: 100,
  quotaPeriodUnit: 'ANNUAL' as const,
  quotaPeriodAnchorMonth: validFrom.getUTCMonth() + 1,
  quotaPeriodAnchorDay: validFrom.getUTCDate(),
  rolloverPolicy: 'NO_ROLLOVER' as const,
  currentQuotaWindowId: 'quota_window_selected',
  currentWindowStartsAt: validFrom,
  currentWindowEndsAt: validUntil,
  currentWindowSessionsAllowed: 10,
  currentWindowSessionsUsed: 2,
  currentWindowSessionsRemaining: 8,
  memberUserId: 'member_user_1',
  memberEmail: 'member@example.com',
  memberFullName: 'Member One',
  sessionsRemaining: 8,
  isCurrentlyActive: true,
};

const exhaustedEnrollment = {
  ...selectedBookableEnrollment,
  id: 'enrollment_exhausted',
  programId: 'program_core',
  selectedAt: null,
  programName: 'Core Wellness',
  programPriority: 10,
  currentQuotaWindowId: 'quota_window_exhausted',
  currentWindowSessionsAllowed: 6,
  currentWindowSessionsUsed: 6,
  currentWindowSessionsRemaining: 0,
  sessionsAllowed: 6,
  sessionsUsed: 6,
  sessionsRemaining: 0,
  isCurrentlyActive: false,
};

describe('getCurrentMemberBenefitSummary', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockedGetDb.mockReturnValue({} as Knex);
    mockedGetOrganizationById.mockResolvedValue(consumerOrg);
  });

  it('returns current windows, selected program, remaining sessions, and funding choices for a member', async () => {
    mockedListBenefitEnrollmentSummariesByMemberMembershipId.mockResolvedValue([
      exhaustedEnrollment,
      selectedBookableEnrollment,
    ]);

    const summary = await getCurrentMemberBenefitSummary(
      'company_org_1',
      'member_membership_1'
    );

    expect(mockedGetOrganizationById).toHaveBeenCalledWith('company_org_1', undefined);
    expect(
      mockedListBenefitEnrollmentSummariesByMemberMembershipId
    ).toHaveBeenCalledWith('company_org_1', 'member_membership_1');

    expect(summary.enrollments).toHaveLength(2);
    expect(summary.currentWindows).toHaveLength(2);
    expect(summary.selectedEnrollment?.id).toBe('enrollment_selected');
    expect(summary.enrollment?.id).toBe('enrollment_selected');
    expect(summary.sessionsRemaining).toBe(8);
    expect(summary.isCurrentlyActive).toBe(true);
    expect(summary.selectionStrategy).toBe('USER_SELECTED');

    expect(summary.fundingChoices).toEqual([
      {
        type: 'ORG_BENEFIT',
        label: 'Use Premium Wellness',
        available: true,
        reason: null,
        enrollmentId: 'enrollment_selected',
        programId: 'program_premium',
        programName: 'Premium Wellness',
        sessionsRemaining: 8,
        windowStartsAt: validFrom,
        windowEndsAt: validUntil,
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
    ]);
  });

  it('keeps personal booking available when assigned benefit quota is exhausted', async () => {
    mockedListBenefitEnrollmentSummariesByMemberMembershipId.mockResolvedValue([
      exhaustedEnrollment,
    ]);

    const summary = await getCurrentMemberBenefitSummary(
      'company_org_1',
      'member_membership_1'
    );

    expect(summary.selectedEnrollment).toBeNull();
    expect(summary.sessionsRemaining).toBe(0);
    expect(summary.isCurrentlyActive).toBe(false);

    expect(summary.fundingChoices[0]).toEqual({
      type: 'ORG_BENEFIT',
      label: 'Use organization benefit',
      available: false,
      reason: 'Your available benefit sessions are exhausted or inactive.',
      enrollmentId: null,
      programId: null,
      programName: null,
      sessionsRemaining: null,
      windowStartsAt: null,
      windowEndsAt: null,
    });

    expect(summary.fundingChoices[1]).toEqual({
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
    });
  });

  it('returns an unavailable org-benefit option plus personal booking when the member has no benefit enrollment', async () => {
    mockedListBenefitEnrollmentSummariesByMemberMembershipId.mockResolvedValue([]);

    const summary = await getCurrentMemberBenefitSummary(
      'company_org_1',
      'member_membership_1'
    );

    expect(summary.enrollments).toEqual([]);
    expect(summary.currentWindows).toEqual([]);
    expect(summary.selectedEnrollment).toBeNull();
    expect(summary.sessionsRemaining).toBe(0);
    expect(summary.isCurrentlyActive).toBe(false);

    expect(summary.fundingChoices).toEqual([
      {
        type: 'ORG_BENEFIT',
        label: 'Use organization benefit',
        available: false,
        reason: 'No active benefit program is assigned to this account.',
        enrollmentId: null,
        programId: null,
        programName: null,
        sessionsRemaining: null,
        windowStartsAt: null,
        windowEndsAt: null,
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
    ]);
  });

  it('rejects member benefit summary access outside a consumer organization', async () => {
    mockedGetOrganizationById.mockResolvedValue({
      ...consumerOrg,
      id: 'clinic_org_1',
      type: 'clinic',
      kind: 'provider_org',
      category: 'clinic',
    });

    await expect(
      getCurrentMemberBenefitSummary('clinic_org_1', 'member_membership_1')
    ).rejects.toThrow('CONSUMER_ORG_REQUIRED');

    expect(
      mockedListBenefitEnrollmentSummariesByMemberMembershipId
    ).not.toHaveBeenCalled();
  });
});