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
import { getConsumerOrgPrivacySafeAnalytics } from '../../src/services/benefit.service';

const mockedGetDb = jest.mocked(getDb);
const mockedGetOrganizationById = jest.mocked(getOrganizationById);

type QueryRow = Record<string, unknown>;

type FakeQueryState = {
  table: string;
  groupByRawValue: string;
};

type FakeQueryBuilder = {
  join: jest.MockedFunction<(...args: unknown[]) => FakeQueryBuilder>;
  leftJoin: jest.MockedFunction<(...args: unknown[]) => FakeQueryBuilder>;
  where: jest.MockedFunction<(...args: unknown[]) => FakeQueryBuilder>;
  whereRaw: jest.MockedFunction<(...args: unknown[]) => FakeQueryBuilder>;
  andWhere: jest.MockedFunction<(...args: unknown[]) => FakeQueryBuilder>;
  groupBy: jest.MockedFunction<(...args: unknown[]) => FakeQueryBuilder>;
  orderBy: jest.MockedFunction<(...args: unknown[]) => FakeQueryBuilder>;
  groupByRaw: jest.MockedFunction<(value: string) => FakeQueryBuilder>;
  orderByRaw: jest.MockedFunction<(...args: unknown[]) => FakeQueryBuilder>;
  first: jest.MockedFunction<() => Promise<QueryRow>>;
  select: jest.MockedFunction<(...args: unknown[]) => Promise<QueryRow[]>>;
};

type FakeKnexLike = ((table: string) => FakeQueryBuilder) & {
  raw: jest.MockedFunction<(...args: unknown[]) => unknown>;
};

function createFakeQueryBuilder(state: FakeQueryState): FakeQueryBuilder {
  const builder = {} as FakeQueryBuilder;

  builder.join = jest.fn((): FakeQueryBuilder => builder);
  builder.leftJoin = jest.fn((): FakeQueryBuilder => builder);
  builder.where = jest.fn((): FakeQueryBuilder => builder);
  builder.whereRaw = jest.fn((): FakeQueryBuilder => builder);
  builder.andWhere = jest.fn((): FakeQueryBuilder => builder);
  builder.groupBy = jest.fn((): FakeQueryBuilder => builder);
  builder.orderBy = jest.fn((): FakeQueryBuilder => builder);
  builder.groupByRaw = jest.fn((value: string): FakeQueryBuilder => {
    state.groupByRawValue = value;
    return builder;
  });
  builder.orderByRaw = jest.fn((): FakeQueryBuilder => builder);

  builder.first = jest.fn(async (): Promise<QueryRow> => {
    if (state.table === 'OrgMembership as membership') {
      return {
        totalMembers: '12',
      };
    }

    if (state.table === 'BenefitProgram as program') {
      return {
        totalPrograms: '3',
        activePrograms: '2',
      };
    }

    if (state.table === 'EmployeeBenefitEnrollment as enrollment') {
      return {
        enrolledMembers: '9',
        activeEnrollments: '8',
        inactiveEnrollments: '1',
      };
    }

    if (state.table === 'BenefitQuotaWindow as quotaWindow') {
      return {
        totalSessionsAllowed: '72',
        totalSessionsUsed: '23',
      };
    }

    if (state.table === 'Appointment as appointment') {
      return {
        totalAppointments: '17',
        pendingAppointments: '2',
        confirmedAppointments: '4',
        completedAppointments: '8',
        cancelledAppointments: '2',
        declinedAppointments: '1',
        noShowAppointments: '0',
        benefitBackedAppointments: '11',
        uniqueMembersWithBookings: '7',
        upcomingAppointments: '5',
      };
    }

    throw new Error(`Unexpected first() query table: ${state.table}`);
  });

  builder.select = jest.fn(async (): Promise<QueryRow[]> => {
    if (state.table === 'BenefitProgram as program') {
      return [
        {
          programId: 'program_core',
          programName: 'Core Wellness',
          programPriority: '100',
          activeEnrollments: '6',
          totalSessionsAllowed: '48',
          totalSessionsUsed: '16',
        },
        {
          programId: 'program_extended',
          programName: 'Extended Wellness',
          programPriority: '25',
          activeEnrollments: '2',
          totalSessionsAllowed: '24',
          totalSessionsUsed: '7',
        },
      ];
    }

    if (
      state.table === 'Appointment as appointment' &&
      state.groupByRawValue.includes('date_trunc')
    ) {
      return [
        {
          month: new Date(Date.UTC(2026, 5, 1)),
          totalAppointments: '9',
          completedAppointments: '6',
          cancelledAppointments: '1',
          benefitBackedAppointments: '7',
          personalOrUnfundedAppointments: '2',
        },
      ];
    }

    if (
      state.table === 'Appointment as appointment' &&
      state.groupByRawValue === 'appointment."sessionMode"'
    ) {
      return [
        {
          value: 'online',
          totalAppointments: '10',
          completedAppointments: '7',
          cancelledAppointments: '1',
        },
        {
          value: 'in_person',
          totalAppointments: '7',
          completedAppointments: '1',
          cancelledAppointments: '1',
        },
      ];
    }

    if (
      state.table === 'Appointment as appointment' &&
      state.groupByRawValue === 'appointment."bookingFundingType"'
    ) {
      return [
        {
          value: 'ORG_BENEFIT',
          totalAppointments: '11',
          completedAppointments: '7',
          cancelledAppointments: '1',
        },
        {
          value: 'PERSONAL',
          totalAppointments: '6',
          completedAppointments: '1',
          cancelledAppointments: '1',
        },
      ];
    }

    if (
      state.table === 'Appointment as appointment' &&
      state.groupByRawValue === 'providerOrg.type'
    ) {
      return [
        {
          value: 'clinic',
          totalAppointments: '13',
          completedAppointments: '8',
          cancelledAppointments: '1',
        },
        {
          value: 'solo',
          totalAppointments: '4',
          completedAppointments: '0',
          cancelledAppointments: '1',
        },
      ];
    }

    throw new Error(
      `Unexpected select() query: ${state.table} grouped by ${state.groupByRawValue}`
    );
  });

  return builder;
}

function toFakeDb(): Knex {
  const fakeDb = jest.fn((table: string): FakeQueryBuilder => {
    return createFakeQueryBuilder({
      table,
      groupByRawValue: '',
    });
  }) as unknown as FakeKnexLike;

  fakeDb.raw = jest.fn((...args: unknown[]): unknown => args[0]);

  return fakeDb as unknown as Knex;
}

describe('consumer organization HR analytics privacy', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockedGetDb.mockReturnValue(toFakeDb());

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
  });

  it('returns aggregate HR analytics without member appointment rows, notes, outcomes, or therapist names', async () => {
    const analytics =
      await getConsumerOrgPrivacySafeAnalytics('company_org_1');

    expect(analytics.members).toEqual({
      totalMembers: 12,
      enrolledMembers: 9,
      activeUsers: 7,
      activeEnrollments: 8,
      inactiveEnrollments: 1,
    });

    expect(analytics.benefits).toEqual({
      totalPrograms: 3,
      activePrograms: 2,
      totalSessionsAllowed: 72,
      totalSessionsUsed: 23,
      totalSessionsRemaining: 49,
      utilizationRate: 31.9,
    });

    expect(analytics.appointments).toEqual({
      totalAppointments: 17,
      pendingAppointments: 2,
      confirmedAppointments: 4,
      completedAppointments: 8,
      cancelledAppointments: 2,
      declinedAppointments: 1,
      noShowAppointments: 0,
      benefitBackedAppointments: 11,
      personalOrUnfundedAppointments: 6,
      uniqueMembersWithBookings: 7,
      upcomingAppointments: 5,
      cancelledVsCompletedRate: 20,
    });

    expect(analytics.programUsage).toHaveLength(2);
    expect(analytics.monthlyTrend).toHaveLength(12);
    expect(analytics.anonymizedCategoryTrends).toEqual(
      expect.arrayContaining([
        {
          category: 'session_mode',
          value: 'online',
          totalAppointments: 10,
          completedAppointments: 7,
          cancelledAppointments: 1,
        },
        {
          category: 'funding_type',
          value: 'ORG_BENEFIT',
          totalAppointments: 11,
          completedAppointments: 7,
          cancelledAppointments: 1,
        },
        {
          category: 'provider_type',
          value: 'clinic',
          totalAppointments: 13,
          completedAppointments: 8,
          cancelledAppointments: 1,
        },
      ])
    );

    const serialized = JSON.stringify(analytics).toLowerCase();

    expect(serialized).not.toContain('memberemail');
    expect(serialized).not.toContain('memberfullname');
    expect(serialized).not.toContain('memberuserid');
    expect(serialized).not.toContain('therapistname');
    expect(serialized).not.toContain('therapistemail');
    expect(serialized).not.toContain('note');
    expect(serialized).not.toContain('outcome');
    expect(serialized).not.toContain('private');
  });

  it('rejects analytics access for non-consumer organizations', async () => {
    mockedGetOrganizationById.mockResolvedValue({
      id: 'provider_org_1',
      name: 'Provider Org',
      slug: 'provider-org',
      type: 'clinic',
      kind: 'provider_org',
      category: 'clinic',
      isInternal: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      getConsumerOrgPrivacySafeAnalytics('provider_org_1')
    ).rejects.toThrow('CONSUMER_ORG_REQUIRED');
  });
});