import type { Knex } from 'knex';

const trx = {} as Knex.Transaction;

const mockGetOrganizationById = jest.fn();
const mockGetMembershipById = jest.fn();
const mockGetBenefitProgramById = jest.fn();
const mockGetExistingEnrollmentByMemberAndProgram = jest.fn();
const mockCreateEnrollment = jest.fn();
const mockUpdateEnrollment = jest.fn();
const mockClearSelected = jest.fn();
const mockGetSummaryById = jest.fn();
const mockListSummariesByMember = jest.fn();
const mockGetSelectedBookableForUpdate = jest.fn();
const mockCreateLedgerEntry = jest.fn();
const mockWriteAuditLog = jest.fn();
const mockGetEnrollmentByIdForUpdate = jest.fn();

jest.mock('../../src/db/knex', () => ({
  getDb: () => ({
    transaction: async (callback: (trxArg: Knex.Transaction) => Promise<unknown>) =>
      callback(trx),
  }),
}));

jest.mock('../../src/models/organization.model', () => ({
  getOrganizationById: (...args: unknown[]) => mockGetOrganizationById(...args),
  isConsumerOrganizationType: (type: string) => type === 'company',
}));

jest.mock('../../src/models/membership.model', () => ({
  getMembershipById: (...args: unknown[]) => mockGetMembershipById(...args),
  listOrgMembersByRole: jest.fn(),
}));

jest.mock('../../src/models/benefitProgram.model', () => ({
  createBenefitProgram: jest.fn(),
  getBenefitProgramById: (...args: unknown[]) => mockGetBenefitProgramById(...args),
  listBenefitProgramsByOrg: jest.fn(),
  updateBenefitProgram: jest.fn(),
}));

jest.mock('../../src/models/employeeBenefitEnrollment.model', () => ({
  clearSelectedBenefitEnrollmentsForMember: (...args: unknown[]) =>
    mockClearSelected(...args),
  createEmployeeBenefitEnrollment: (...args: unknown[]) =>
    mockCreateEnrollment(...args),
  deleteEmployeeBenefitEnrollment: jest.fn(),
  getBenefitEnrollmentSummaryById: (...args: unknown[]) =>
    mockGetSummaryById(...args),
  getBenefitEnrollmentSummaryByMemberMembershipId: jest.fn(),
  getEmployeeBenefitEnrollmentByIdForUpdate: (...args: unknown[]) =>
    mockGetEnrollmentByIdForUpdate(...args),
  getEmployeeBenefitEnrollmentByMemberAndProgram: (...args: unknown[]) =>
    mockGetExistingEnrollmentByMemberAndProgram(...args),
  getSelectedBookableEmployeeBenefitEnrollmentForUpdate: (...args: unknown[]) =>
    mockGetSelectedBookableForUpdate(...args),
  listBenefitEnrollmentSummariesByMemberMembershipId: (...args: unknown[]) =>
    mockListSummariesByMember(...args),
  listBenefitEnrollmentSummariesByOrg: jest.fn(),
  updateEmployeeBenefitEnrollment: (...args: unknown[]) =>
    mockUpdateEnrollment(...args),
}));

jest.mock('../../src/models/benefitUsageLedger.model', () => ({
  createBenefitUsageLedgerEntry: (...args: unknown[]) =>
    mockCreateLedgerEntry(...args),
  listBenefitUsageLedgerEntriesForEnrollment: jest.fn(),
}));

jest.mock('../../src/models/appointment.model', () => ({
  getConsumerOrgAppointmentAggregateStats: jest.fn(),
}));

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: (...args: unknown[]) => mockWriteAuditLog(...args),
}));

import {
  assignBenefitEnrollmentForOrg,
  consumeBenefitEnrollmentForBooking,
  getCurrentMemberBenefitSummary,
  selectBenefitEnrollmentForOrg,
} from '../../src/services/benefit.service';

function activeProgram(overrides: Record<string, unknown> = {}) {
  return {
    id: 'program_1',
    orgId: 'org_1',
    name: 'Priority Program',
    description: null,
    sessionsAllowed: 6,
    priority: 50,
    validFrom: new Date('2026-01-01T00:00:00.000Z'),
    validUntil: new Date('2099-12-31T23:59:59.999Z'),
    isActive: true,
    metadata: {},
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function enrollment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'enrollment_1',
    orgId: 'org_1',
    programId: 'program_1',
    memberMembershipId: 'member_membership_1',
    sessionsAllowed: 6,
    sessionsUsed: 0,
    validFrom: new Date('2026-01-01T00:00:00.000Z'),
    validUntil: new Date('2099-12-31T23:59:59.999Z'),
    isActive: true,
    selectedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function enrollmentSummary(overrides: Record<string, unknown> = {}) {
  return {
    ...enrollment(),
    programName: 'Priority Program',
    programDescription: null,
    programPriority: 50,
    memberUserId: 'user_1',
    memberEmail: 'member@example.com',
    memberFullName: 'Member User',
    sessionsRemaining: 6,
    isCurrentlyActive: true,
    ...overrides,
  };
}

describe('benefit phase 13 service behavior', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockGetOrganizationById.mockResolvedValue({
      id: 'org_1',
      type: 'company',
    });

    mockGetMembershipById.mockResolvedValue({
      id: 'member_membership_1',
      orgId: 'org_1',
      userId: 'user_1',
      roles: ['Member'],
    });

    mockGetBenefitProgramById.mockResolvedValue(activeProgram());
    mockGetExistingEnrollmentByMemberAndProgram.mockResolvedValue(null);
    mockCreateEnrollment.mockImplementation(async (input) => input);
    mockUpdateEnrollment.mockImplementation(async (_orgId, enrollmentId, patch) =>
      enrollment({
        id: enrollmentId,
        ...patch,
      })
    );
    mockGetSummaryById.mockImplementation(async (_orgId, enrollmentId) =>
      enrollmentSummary({
        id: enrollmentId,
        selectedAt: new Date('2026-06-28T00:00:00.000Z'),
      })
    );
    mockCreateLedgerEntry.mockImplementation(async (input) => input);
  });

  it('allows assigning more than one benefit program to the same member', async () => {
    const first = await assignBenefitEnrollmentForOrg(
      'org_1',
      {
        memberMembershipId: 'member_membership_1',
        programId: 'program_1',
        selected: true,
      },
      {
        userId: 'admin_user_1',
        membershipId: 'admin_membership_1',
      }
    );

    mockGetBenefitProgramById.mockResolvedValueOnce(
      activeProgram({
        id: 'program_2',
        name: 'Secondary Program',
        sessionsAllowed: 3,
        priority: 10,
      })
    );

    const second = await assignBenefitEnrollmentForOrg(
      'org_1',
      {
        memberMembershipId: 'member_membership_1',
        programId: 'program_2',
        selected: false,
      },
      {
        userId: 'admin_user_1',
        membershipId: 'admin_membership_1',
      }
    );

    expect(first.memberMembershipId).toBe('member_membership_1');
    expect(second.memberMembershipId).toBe('member_membership_1');
    expect(mockCreateEnrollment).toHaveBeenCalledTimes(2);
  });

  it('clears previous selected benefit when selecting an enrollment', async () => {
    mockGetEnrollmentByIdForUpdate.mockResolvedValueOnce(
      enrollment({
        id: 'enrollment_1',
      })
    );

    const selected = await selectBenefitEnrollmentForOrg(
      'org_1',
      { enrollmentId: 'enrollment_1' },
      { userId: 'admin_user_1', membershipId: 'admin_membership_1' }
    );

    expect(selected.id).toBe('enrollment_1');
    expect(mockClearSelected).toHaveBeenCalledWith(
      'org_1',
      'member_membership_1',
      trx
    );
    expect(mockUpdateEnrollment).toHaveBeenCalledWith(
      'org_1',
      'enrollment_1',
      expect.objectContaining({
        selectedAt: expect.any(Date),
      }),
      trx
    );
  });

  it('returns all member enrollments and the selected active enrollment in member summary', async () => {
    mockListSummariesByMember.mockResolvedValue([
      enrollmentSummary({
        id: 'enrollment_selected',
        programId: 'program_1',
        programName: 'Selected Program',
        programPriority: 100,
        sessionsAllowed: 6,
        sessionsUsed: 1,
        sessionsRemaining: 5,
        selectedAt: new Date('2026-06-28T00:00:00.000Z'),
      }),
      enrollmentSummary({
        id: 'enrollment_secondary',
        programId: 'program_2',
        programName: 'Secondary Program',
        programPriority: 20,
        sessionsAllowed: 3,
        sessionsUsed: 0,
        sessionsRemaining: 3,
        selectedAt: null,
      }),
    ]);

    const summary = await getCurrentMemberBenefitSummary(
      'org_1',
      'member_membership_1'
    );

    expect(summary.enrollments).toHaveLength(2);
    expect(summary.selectedEnrollment?.id).toBe('enrollment_selected');
    expect(summary.sessionsRemaining).toBe(5);
  });

  it('writes a usage ledger entry when benefit quota is consumed', async () => {
    mockGetSelectedBookableForUpdate.mockResolvedValue(
      enrollment({
        id: 'enrollment_1',
        sessionsAllowed: 6,
        sessionsUsed: 1,
        selectedAt: new Date('2026-06-28T00:00:00.000Z'),
      })
    );

    mockGetSummaryById.mockResolvedValueOnce(
      enrollmentSummary({
        id: 'enrollment_1',
        sessionsAllowed: 6,
        sessionsUsed: 2,
        sessionsRemaining: 4,
      })
    );

    await consumeBenefitEnrollmentForBooking(
      'org_1',
      'member_membership_1',
      trx
    );

    expect(mockUpdateEnrollment).toHaveBeenCalledWith(
      'org_1',
      'enrollment_1',
      { sessionsUsed: 2 },
      trx
    );

    expect(mockCreateLedgerEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'org_1',
        enrollmentId: 'enrollment_1',
        programId: 'program_1',
        memberMembershipId: 'member_membership_1',
        eventType: 'CONSUME',
        quantity: 1,
        balanceAfter: 4,
      }),
      trx
    );

    expect(mockWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'benefit_usage.consume',
        targetType: 'BenefitUsageLedger',
      }),
      trx
    );
  });
});