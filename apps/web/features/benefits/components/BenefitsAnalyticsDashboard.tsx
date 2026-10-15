import { SummaryCard } from '@/components/ui/SummaryCard';

import type {
  AnonymizedCategoryTrend,
  ConsumerOrgPrivacySafeAnalytics,
  MonthlyUsageTrend,
  ProgramUsageAnalytics,
} from '@/types/benefits';

import {
  formatCategoryLabel,
  formatMonth,
  formatPercent,
} from '../utils';

function MiniBar({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  const width =
    max > 0
      ? Math.min(
          Math.max(
            (value / max) * 100,
            0
          ),
          100
        )
      : 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs text-[#7B6F63]">
        <span>{label}</span>
        <span>{value}</span>
      </div>

      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#EFE7DB]">
        <div
          className="h-full rounded-full bg-[#8B6B55]"
          style={{
            width: `${width}%`,
          }}
        />
      </div>
    </div>
  );
}

function ProgramUsageTable({
  rows,
}: {
  rows: ProgramUsageAnalytics[];
}) {
  if (rows.length === 0) {
    return (
      <p className="mt-4 text-sm text-[#7B6F63]">
        No program usage has been recorded
        yet.
      </p>
    );
  }

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-190 border-separate border-spacing-y-2 text-left text-sm">
        <thead className="text-[#7B6F63]">
          <tr>
            <th className="px-3 py-2 font-medium">
              Program
            </th>

            <th className="px-3 py-2 font-medium">
              Priority
            </th>

            <th className="px-3 py-2 font-medium">
              Active enrollments
            </th>

            <th className="px-3 py-2 font-medium">
              Used
            </th>

            <th className="px-3 py-2 font-medium">
              Remaining
            </th>

            <th className="px-3 py-2 font-medium">
              Utilization
            </th>
          </tr>
        </thead>

        <tbody>
          {rows.map((row) => (
            <tr
              key={row.programId}
              className="bg-white text-[#4A4036]"
            >
              <td className="rounded-l-xl border-y border-l border-[#E5DDD2] px-3 py-3 font-medium">
                {row.programName}
              </td>

              <td className="border-y border-[#E5DDD2] px-3 py-3">
                {row.programPriority}
              </td>

              <td className="border-y border-[#E5DDD2] px-3 py-3">
                {row.activeEnrollments}
              </td>

              <td className="border-y border-[#E5DDD2] px-3 py-3">
                {row.totalSessionsUsed} of{' '}
                {row.totalSessionsAllowed}
              </td>

              <td className="border-y border-[#E5DDD2] px-3 py-3">
                {row.totalSessionsRemaining}
              </td>

              <td className="rounded-r-xl border-y border-r border-[#E5DDD2] px-3 py-3">
                {formatPercent(
                  row.utilizationRate
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MonthlyTrendList({
  rows,
}: {
  rows: MonthlyUsageTrend[];
}) {
  const maxAppointments = Math.max(
    ...rows.map(
      (row) => row.totalAppointments
    ),
    0
  );

  if (rows.length === 0) {
    return (
      <p className="mt-4 text-sm text-[#7B6F63]">
        Monthly utilization data is not
        available yet.
      </p>
    );
  }

  return (
    <div className="mt-4 space-y-4">
      {rows.map((row) => (
        <article
          key={row.month}
          className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold text-[#4A4036]">
              {formatMonth(row.month)}
            </h3>

            <span className="text-sm text-[#7B6F63]">
              {row.totalAppointments} total
              appointments
            </span>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <MiniBar
              label="Completed"
              value={
                row.completedAppointments
              }
              max={maxAppointments}
            />

            <MiniBar
              label="Cancelled"
              value={
                row.cancelledAppointments
              }
              max={maxAppointments}
            />

            <MiniBar
              label="Benefit-funded"
              value={
                row.benefitBackedAppointments
              }
              max={maxAppointments}
            />

            <MiniBar
              label="Personal / unfunded"
              value={
                row.personalOrUnfundedAppointments
              }
              max={maxAppointments}
            />
          </div>
        </article>
      ))}
    </div>
  );
}

function CategoryTrends({
  rows,
}: {
  rows: AnonymizedCategoryTrend[];
}) {
  const grouped = rows.reduce<
    Record<
      string,
      AnonymizedCategoryTrend[]
    >
  >((acc, row) => {
    acc[row.category] =
      acc[row.category] ?? [];

    acc[row.category].push(row);

    return acc;
  }, {});

  const categories =
    Object.entries(grouped);

  if (categories.length === 0) {
    return (
      <p className="mt-4 text-sm text-[#7B6F63]">
        Anonymized category trends will appear
        after appointments are booked.
      </p>
    );
  }

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      {categories.map(
        ([category, categoryRows]) => {
          const maxAppointments =
            Math.max(
              ...categoryRows.map(
                (row) =>
                  row.totalAppointments
              ),
              0
            );

          return (
            <article
              key={category}
              className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
            >
              <h3 className="font-semibold text-[#4A4036]">
                {formatCategoryLabel(
                  category
                )}
              </h3>

              <div className="mt-3 space-y-3">
                {categoryRows
                  .slice(0, 6)
                  .map((row) => (
                    <div
                      key={`${row.category}-${row.value}`}
                    >
                      <MiniBar
                        label={formatCategoryLabel(
                          row.value
                        )}
                        value={
                          row.totalAppointments
                        }
                        max={
                          maxAppointments
                        }
                      />

                      <p className="mt-1 text-xs text-[#8A7C70]">
                        Completed{' '}
                        {
                          row.completedAppointments
                        }{' '}
                        · Cancelled{' '}
                        {
                          row.cancelledAppointments
                        }
                      </p>
                    </div>
                  ))}
              </div>
            </article>
          );
        }
      )}
    </div>
  );
}

export function BenefitsAnalyticsDashboard({
  analytics,
}: {
  analytics: ConsumerOrgPrivacySafeAnalytics;
}) {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-[#4A4036]">
            Privacy-safe HR analytics
          </h2>

          <p className="mt-1 text-sm text-[#7B6F63]">
            These metrics are aggregate-only.
            They intentionally do not expose
            individual member appointment lists,
            therapist names, private notes, or
            outcomes.
          </p>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-4">
          <SummaryCard
            title="Total members"
            value={String(
              analytics.members.totalMembers
            )}
            helper={`${analytics.members.enrolledMembers} members enrolled in benefits.`}
          />

          <SummaryCard
            title="Active users"
            value={String(
              analytics.members.activeUsers
            )}
            helper="Unique members with bookings in this organization."
          />

          <SummaryCard
            title="Sessions used"
            value={String(
              analytics.benefits
                .totalSessionsUsed
            )}
            helper={`${analytics.benefits.totalSessionsRemaining} sessions remaining in current windows.`}
          />

          <SummaryCard
            title="Utilization"
            value={formatPercent(
              analytics.benefits
                .utilizationRate
            )}
            helper={`${analytics.benefits.activePrograms} active benefit programs.`}
          />
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-4">
          <SummaryCard
            title="Completed"
            value={String(
              analytics.appointments
                .completedAppointments
            )}
            helper="Completed appointments from consumer-org recipients."
          />

          <SummaryCard
            title="Cancelled"
            value={String(
              analytics.appointments
                .cancelledAppointments
            )}
            helper={`${formatPercent(
              analytics.appointments
                .cancelledVsCompletedRate
            )} cancelled vs completed/cancelled.`}
          />

          <SummaryCard
            title="Benefit-funded"
            value={String(
              analytics.appointments
                .benefitBackedAppointments
            )}
            helper="Appointments booked with organization benefits."
          />

          <SummaryCard
            title="Personal / unfunded"
            value={String(
              analytics.appointments
                .personalOrUnfundedAppointments
            )}
            helper="Appointments not funded by org benefit quota."
          />
        </div>
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Usage by program
        </h2>

        <p className="mt-1 text-sm text-[#7B6F63]">
          Program-level totals help admins
          understand allocation and utilization
          without revealing individual member
          appointment details.
        </p>

        <ProgramUsageTable
          rows={analytics.programUsage}
        />
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Monthly trend
        </h2>

        <p className="mt-1 text-sm text-[#7B6F63]">
          Rolling trend of completed, cancelled,
          benefit-funded, and personal bookings.
        </p>

        <MonthlyTrendList
          rows={analytics.monthlyTrend}
        />
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Anonymized category trends
        </h2>

        <p className="mt-1 text-sm text-[#7B6F63]">
          Grouped appointment trends by safe
          categories only. No therapist names,
          member names, notes, or outcomes are
          shown.
        </p>

        <CategoryTrends
          rows={
            analytics.anonymizedCategoryTrends
          }
        />
      </section>
    </div>
  );
}