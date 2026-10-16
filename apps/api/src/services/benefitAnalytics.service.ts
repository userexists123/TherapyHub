import type { Knex } from "knex";
import { getDb } from "../db/knex";
import { assertConsumerOrganization } from "./benefit.shared";

export type ConsumerOrgPrivacySafeAnalytics = {
  members: {
    totalMembers: number;
    enrolledMembers: number;
    activeUsers: number;
    activeEnrollments: number;
    inactiveEnrollments: number;
  };
  benefits: {
    totalPrograms: number;
    activePrograms: number;
    totalSessionsAllowed: number;
    totalSessionsUsed: number;
    totalSessionsRemaining: number;
    utilizationRate: number;
  };
  appointments: {
    totalAppointments: number;
    pendingAppointments: number;
    confirmedAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    declinedAppointments: number;
    noShowAppointments: number;
    benefitBackedAppointments: number;
    personalOrUnfundedAppointments: number;
    uniqueMembersWithBookings: number;
    upcomingAppointments: number;
    cancelledVsCompletedRate: number;
  };
  programUsage: ProgramUsageAnalytics[];
  monthlyTrend: MonthlyUsageTrend[];
  anonymizedCategoryTrends: AnonymizedCategoryTrend[];
};

export type ProgramUsageAnalytics = {
  programId: string;
  programName: string;
  programPriority: number;
  activeEnrollments: number;
  totalSessionsAllowed: number;
  totalSessionsUsed: number;
  totalSessionsRemaining: number;
  utilizationRate: number;
};

export type MonthlyUsageTrend = {
  month: string;
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  benefitBackedAppointments: number;
  personalOrUnfundedAppointments: number;
};

export type AnonymizedCategoryTrend = {
  category: string;
  value: string;
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
};

type AppointmentAggregateStats = {
  totalAppointments: number;
  pendingAppointments: number;
  confirmedAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  declinedAppointments: number;
  noShowAppointments: number;
  benefitBackedAppointments: number;
  uniqueMembersWithBookings: number;
  upcomingAppointments: number;
};


function toSafeNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toUtilizationRate(used: number, allowed: number): number {
  if (allowed <= 0) {
    return 0;
  }

  return Math.round((used / allowed) * 1000) / 10;
}

function toMonthKey(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function getUtcMonthStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function getRecentMonthKeys(now: Date, count: number): string[] {
  const months: string[] = [];
  const cursor = getUtcMonthStart(now);
  cursor.setUTCMonth(cursor.getUTCMonth() - (count - 1));

  for (let index = 0; index < count; index += 1) {
    months.push(toMonthKey(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return months;
}


async function getConsumerOrgAppointmentAggregateStatsForAnalytics(
  orgId: string,
): Promise<AppointmentAggregateStats> {
  const db = getDb();
  const now = new Date();

  const row = await db("Appointment as appointment")
    .join(
      "OrgMembership as recipientMembership",
      "recipientMembership.id",
      "appointment.recipientMembershipId",
    )
    .where("recipientMembership.orgId", orgId)
    .first({
      totalAppointments: db.raw("count(appointment.id)"),
      pendingAppointments: db.raw(
        "sum(case when appointment.status = 'pending' then 1 else 0 end)",
      ),
      confirmedAppointments: db.raw(
        "sum(case when appointment.status = 'confirmed' then 1 else 0 end)",
      ),
      completedAppointments: db.raw(
        "sum(case when appointment.status = 'completed' then 1 else 0 end)",
      ),
      cancelledAppointments: db.raw(
        "sum(case when appointment.status = 'cancelled' then 1 else 0 end)",
      ),
      declinedAppointments: db.raw(
        "sum(case when appointment.status = 'declined' then 1 else 0 end)",
      ),
      noShowAppointments: db.raw(
        "sum(case when appointment.status = 'no_show' then 1 else 0 end)",
      ),
      benefitBackedAppointments: db.raw(
        "sum(case when appointment.\"bookingFundingType\" = 'ORG_BENEFIT' then 1 else 0 end)",
      ),
      uniqueMembersWithBookings: db.raw(
        'count(distinct appointment."recipientMembershipId")',
      ),
      upcomingAppointments: db.raw(
        `sum(
          case
            when appointment.status in ('pending', 'confirmed')
             and appointment."startsAt" >= ?
            then 1
            else 0
          end
        )`,
        [now],
      ),
    });

  return {
    totalAppointments: toSafeNumber(row?.totalAppointments),
    pendingAppointments: toSafeNumber(row?.pendingAppointments),
    confirmedAppointments: toSafeNumber(row?.confirmedAppointments),
    completedAppointments: toSafeNumber(row?.completedAppointments),
    cancelledAppointments: toSafeNumber(row?.cancelledAppointments),
    declinedAppointments: toSafeNumber(row?.declinedAppointments),
    noShowAppointments: toSafeNumber(row?.noShowAppointments),
    benefitBackedAppointments: toSafeNumber(row?.benefitBackedAppointments),
    uniqueMembersWithBookings: toSafeNumber(row?.uniqueMembersWithBookings),
    upcomingAppointments: toSafeNumber(row?.upcomingAppointments),
  };
}

async function getProgramUsageAnalytics(
  orgId: string,
  now: Date,
): Promise<ProgramUsageAnalytics[]> {
  const db = getDb();

  const rows = await db("BenefitProgram as program")
    .leftJoin(
      "EmployeeBenefitEnrollment as enrollment",
      function joinEnrollment(this: Knex.JoinClause) {
        this.on("enrollment.programId", "=", "program.id").andOn(
          "enrollment.orgId",
          "=",
          "program.orgId",
        );
      },
    )
    .leftJoin(
      "BenefitQuotaWindow as quotaWindow",
      function joinQuotaWindow(this: Knex.JoinClause) {
        this.on("quotaWindow.programId", "=", "program.id")
          .andOn("quotaWindow.orgId", "=", "program.orgId")
          .andOn("quotaWindow.enrollmentId", "=", "enrollment.id")
          .andOnVal("quotaWindow.status", "=", "ACTIVE")
          .andOn("quotaWindow.windowStartsAt", "<=", db.raw("?", [now]))
          .andOn("quotaWindow.windowEndsAt", ">=", db.raw("?", [now]));
      },
    )
    .where("program.orgId", orgId)
    .groupBy("program.id", "program.name", "program.priority")
    .orderBy("program.priority", "desc")
    .orderBy("program.name", "asc")
    .select({
      programId: "program.id",
      programName: "program.name",
      programPriority: "program.priority",
      activeEnrollments: db.raw(
        `count(
          distinct case
            when enrollment."isActive" = true
             and enrollment."validFrom" <= ?
             and enrollment."validUntil" >= ?
            then enrollment.id
            else null
          end
        )`,
        [now, now],
      ),
      totalSessionsAllowed: db.raw(
        'coalesce(sum(quotaWindow."sessionsAllowed"), 0)',
      ),
      totalSessionsUsed: db.raw('coalesce(sum(quotaWindow."sessionsUsed"), 0)'),
    });

  return rows.map((row) => {
    const totalSessionsAllowed = toSafeNumber(row.totalSessionsAllowed);
    const totalSessionsUsed = toSafeNumber(row.totalSessionsUsed);

    return {
      programId: String(row.programId),
      programName: String(row.programName),
      programPriority: toSafeNumber(row.programPriority),
      activeEnrollments: toSafeNumber(row.activeEnrollments),
      totalSessionsAllowed,
      totalSessionsUsed,
      totalSessionsRemaining: Math.max(
        totalSessionsAllowed - totalSessionsUsed,
        0,
      ),
      utilizationRate: toUtilizationRate(
        totalSessionsUsed,
        totalSessionsAllowed,
      ),
    };
  });
}

async function getMonthlyUsageTrend(
  orgId: string,
  now: Date,
): Promise<MonthlyUsageTrend[]> {
  const db = getDb();
  const monthKeys = getRecentMonthKeys(now, 12);
  const start = getUtcMonthStart(now);
  start.setUTCMonth(start.getUTCMonth() - 11);

  const rows = await db("Appointment as appointment")
    .join(
      "OrgMembership as recipientMembership",
      "recipientMembership.id",
      "appointment.recipientMembershipId",
    )
    .where("recipientMembership.orgId", orgId)
    .andWhere("appointment.startsAt", ">=", start)
    .groupByRaw("date_trunc('month', appointment.\"startsAt\")")
    .orderByRaw("date_trunc('month', appointment.\"startsAt\") asc")
    .select({
      month: db.raw("date_trunc('month', appointment.\"startsAt\")"),
      totalAppointments: db.raw("count(appointment.id)"),
      completedAppointments: db.raw(
        "sum(case when appointment.status = 'completed' then 1 else 0 end)",
      ),
      cancelledAppointments: db.raw(
        "sum(case when appointment.status = 'cancelled' then 1 else 0 end)",
      ),
      benefitBackedAppointments: db.raw(
        "sum(case when appointment.\"bookingFundingType\" = 'ORG_BENEFIT' then 1 else 0 end)",
      ),
      personalOrUnfundedAppointments: db.raw(
        "sum(case when appointment.\"bookingFundingType\" <> 'ORG_BENEFIT' then 1 else 0 end)",
      ),
    });

  const rowsByMonth = new Map(
    rows.map((row) => [
      toMonthKey(row.month as Date | string),
      {
        month: toMonthKey(row.month as Date | string),
        totalAppointments: toSafeNumber(row.totalAppointments),
        completedAppointments: toSafeNumber(row.completedAppointments),
        cancelledAppointments: toSafeNumber(row.cancelledAppointments),
        benefitBackedAppointments: toSafeNumber(row.benefitBackedAppointments),
        personalOrUnfundedAppointments: toSafeNumber(
          row.personalOrUnfundedAppointments,
        ),
      },
    ]),
  );

  return monthKeys.map(
    (month) =>
      rowsByMonth.get(month) ?? {
        month,
        totalAppointments: 0,
        completedAppointments: 0,
        cancelledAppointments: 0,
        benefitBackedAppointments: 0,
        personalOrUnfundedAppointments: 0,
      },
  );
}

type ConsumerOrgMemberAggregateStats = {
  totalMembers: number;
};

type ConsumerOrgBenefitProgramAggregateStats = {
  totalPrograms: number;
  activePrograms: number;
};

type ConsumerOrgBenefitEnrollmentAggregateStats = {
  enrolledMembers: number;
  activeEnrollments: number;
  inactiveEnrollments: number;
};

type ConsumerOrgBenefitQuotaAggregateStats = {
  totalSessionsAllowed: number;
  totalSessionsUsed: number;
};

async function getConsumerOrgMemberAggregateStatsForAnalytics(
  orgId: string,
): Promise<ConsumerOrgMemberAggregateStats> {
  const db = getDb();

  const row = await db("OrgMembership as membership")
    .where("membership.orgId", orgId)
    .first({
      totalMembers: db.raw("count(membership.id)"),
    });

  return {
    totalMembers: toSafeNumber(row?.totalMembers),
  };
}

async function getConsumerOrgBenefitProgramAggregateStatsForAnalytics(
  orgId: string,
): Promise<ConsumerOrgBenefitProgramAggregateStats> {
  const db = getDb();

  const row = await db("BenefitProgram as program")
    .where("program.orgId", orgId)
    .first({
      totalPrograms: db.raw("count(program.id)"),
      activePrograms: db.raw(
        "sum(case when program.\"isActive\" = true then 1 else 0 end)",
      ),
    });

  return {
    totalPrograms: toSafeNumber(row?.totalPrograms),
    activePrograms: toSafeNumber(row?.activePrograms),
  };
}

async function getConsumerOrgBenefitEnrollmentAggregateStatsForAnalytics(
  orgId: string,
): Promise<ConsumerOrgBenefitEnrollmentAggregateStats> {
  const db = getDb();
  const now = new Date();

  const row = await db("EmployeeBenefitEnrollment as enrollment")
    .where("enrollment.orgId", orgId)
    .first({
      enrolledMembers: db.raw(
        'count(distinct enrollment."memberMembershipId")',
      ),
      activeEnrollments: db.raw(
        `sum(
          case
            when enrollment."isActive" = true
             and enrollment."validFrom" <= ?
             and enrollment."validUntil" >= ?
            then 1
            else 0
          end
        )`,
        [now, now],
      ),
      inactiveEnrollments: db.raw(
        `sum(
          case
            when enrollment."isActive" = false
              or enrollment."validFrom" > ?
              or enrollment."validUntil" < ?
            then 1
            else 0
          end
        )`,
        [now, now],
      ),
    });

  return {
    enrolledMembers: toSafeNumber(row?.enrolledMembers),
    activeEnrollments: toSafeNumber(row?.activeEnrollments),
    inactiveEnrollments: toSafeNumber(row?.inactiveEnrollments),
  };
}

async function getConsumerOrgBenefitQuotaAggregateStatsForAnalytics(
  orgId: string,
): Promise<ConsumerOrgBenefitQuotaAggregateStats> {
  const db = getDb();
  const now = new Date();

  const row = await db("BenefitQuotaWindow as quotaWindow")
    .where("quotaWindow.orgId", orgId)
    .andWhere("quotaWindow.status", "ACTIVE")
    .andWhere("quotaWindow.windowStartsAt", "<=", now)
    .andWhere("quotaWindow.windowEndsAt", ">=", now)
    .first({
      totalSessionsAllowed: db.raw(
        'coalesce(sum(quotaWindow."sessionsAllowed"), 0)',
      ),
      totalSessionsUsed: db.raw(
        'coalesce(sum(quotaWindow."sessionsUsed"), 0)',
      ),
    });

  return {
    totalSessionsAllowed: toSafeNumber(row?.totalSessionsAllowed),
    totalSessionsUsed: toSafeNumber(row?.totalSessionsUsed),
  };
}

async function getAnonymizedCategoryTrends(
  orgId: string,
): Promise<AnonymizedCategoryTrend[]> {
  const db = getDb();

  async function getTrendRows(input: {
    category: AnonymizedCategoryTrend["category"];
    groupByRaw: string;
    valueExpression: string;
    joinProviderOrg?: boolean;
  }): Promise<AnonymizedCategoryTrend[]> {
    let query = db("Appointment as appointment")
      .join(
        "OrgMembership as recipientMembership",
        "recipientMembership.id",
        "appointment.recipientMembershipId",
      )
      .where("recipientMembership.orgId", orgId);

    if (input.joinProviderOrg) {
      query = query.join(
        "Organization as providerOrg",
        "providerOrg.id",
        "appointment.providerOrgId",
      );
    }

    const rows = await query
      .groupByRaw(input.groupByRaw)
      .select({
        value: db.raw(input.valueExpression),
        totalAppointments: db.raw("count(appointment.id)"),
        completedAppointments: db.raw(
          "sum(case when appointment.status = 'completed' then 1 else 0 end)",
        ),
        cancelledAppointments: db.raw(
          "sum(case when appointment.status = 'cancelled' then 1 else 0 end)",
        ),
      });

    return rows.map((row) => ({
      category: input.category,
      value: String(row.value),
      totalAppointments: toSafeNumber(row.totalAppointments),
      completedAppointments: toSafeNumber(row.completedAppointments),
      cancelledAppointments: toSafeNumber(row.cancelledAppointments),
    }));
  }

  const [sessionModeRows, fundingTypeRows, providerTypeRows] =
    await Promise.all([
      getTrendRows({
        category: "session_mode",
        groupByRaw: 'appointment."sessionMode"',
        valueExpression: 'appointment."sessionMode"',
      }),
      getTrendRows({
        category: "funding_type",
        groupByRaw: 'appointment."bookingFundingType"',
        valueExpression: 'appointment."bookingFundingType"',
      }),
      getTrendRows({
        category: "provider_type",
        groupByRaw: "providerOrg.type",
        valueExpression: "providerOrg.type",
        joinProviderOrg: true,
      }),
    ]);

  return [...sessionModeRows, ...fundingTypeRows, ...providerTypeRows];
}

export async function getConsumerOrgPrivacySafeAnalytics(
  orgId: string,
): Promise<ConsumerOrgPrivacySafeAnalytics> {
  await assertConsumerOrganization(orgId);

  const now = new Date();

  const [
    memberStats,
    enrollmentStats,
    programStats,
    quotaStats,
    appointmentStats,
    programUsage,
    monthlyTrend,
    anonymizedCategoryTrends,
  ] = await Promise.all([
    getConsumerOrgMemberAggregateStatsForAnalytics(orgId),
    getConsumerOrgBenefitEnrollmentAggregateStatsForAnalytics(orgId),
    getConsumerOrgBenefitProgramAggregateStatsForAnalytics(orgId),
    getConsumerOrgBenefitQuotaAggregateStatsForAnalytics(orgId),
    getConsumerOrgAppointmentAggregateStatsForAnalytics(orgId),
    getProgramUsageAnalytics(orgId, now),
    getMonthlyUsageTrend(orgId, now),
    getAnonymizedCategoryTrends(orgId),
  ]);

  const totalSessionsRemaining = Math.max(
    quotaStats.totalSessionsAllowed - quotaStats.totalSessionsUsed,
    0,
  );

  const personalOrUnfundedAppointments = Math.max(
    appointmentStats.totalAppointments - appointmentStats.benefitBackedAppointments,
    0,
  );

  return {
    members: {
      totalMembers: memberStats.totalMembers,
      enrolledMembers: enrollmentStats.enrolledMembers,
      activeUsers: appointmentStats.uniqueMembersWithBookings,
      activeEnrollments: enrollmentStats.activeEnrollments,
      inactiveEnrollments: enrollmentStats.inactiveEnrollments,
    },
    benefits: {
      totalPrograms: programStats.totalPrograms,
      activePrograms: programStats.activePrograms,
      totalSessionsAllowed: quotaStats.totalSessionsAllowed,
      totalSessionsUsed: quotaStats.totalSessionsUsed,
      totalSessionsRemaining,
      utilizationRate: toUtilizationRate(
        quotaStats.totalSessionsUsed,
        quotaStats.totalSessionsAllowed,
      ),
    },
    appointments: {
      totalAppointments: appointmentStats.totalAppointments,
      pendingAppointments: appointmentStats.pendingAppointments,
      confirmedAppointments: appointmentStats.confirmedAppointments,
      completedAppointments: appointmentStats.completedAppointments,
      cancelledAppointments: appointmentStats.cancelledAppointments,
      declinedAppointments: appointmentStats.declinedAppointments,
      noShowAppointments: appointmentStats.noShowAppointments,
      benefitBackedAppointments: appointmentStats.benefitBackedAppointments,
      personalOrUnfundedAppointments,
      uniqueMembersWithBookings: appointmentStats.uniqueMembersWithBookings,
      upcomingAppointments: appointmentStats.upcomingAppointments,
      cancelledVsCompletedRate: toUtilizationRate(
        appointmentStats.cancelledAppointments,
        appointmentStats.completedAppointments +
          appointmentStats.cancelledAppointments,
      ),
    },
    programUsage,
    monthlyTrend,
    anonymizedCategoryTrends,
  };
}

