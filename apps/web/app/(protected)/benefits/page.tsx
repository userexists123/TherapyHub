'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getContextCapabilities } from '@/lib/context-capabilities';
import { getErrorMessage } from '@/lib/error-messages';
import type {
  AnonymizedCategoryTrend,
  BenefitEnrollment,
  BenefitEnrollmentListResponse,
  BenefitEnrollmentResponse,
  BenefitFundingChoice,
  BenefitMemberListResponse,
  BenefitProgram,
  BenefitProgramListResponse,
  BenefitProgramResponse,
  BenefitUsageLedger,
  BenefitUsageLedgerResponse,
  ConsumerOrgAnalyticsResponse,
  ConsumerOrgPrivacySafeAnalytics,
  CurrentMemberBenefitSummary,
  CurrentMemberBenefitSummaryResponse,
  CurrentOrgResponse,
  MonthlyUsageTrend,
  OrgBenefitMember,
  Organization,
  ProgramUsageAnalytics,
} from '@/types/benefits';

type ProgramFormState = {
  name: string;
  description: string;
  sessionsAllowed: string;
  priority: string;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
};

const DEFAULT_PROGRAM_FORM: ProgramFormState = {
  name: '',
  description: '',
  sessionsAllowed: '6',
  priority: '0',
  validFrom: '',
  validUntil: '',
  isActive: true,
};

function toDateInputValue(value: string) {
  return value.slice(0, 10);
}

function startOfDayIso(date: string) {
  return `${date}T00:00:00.000Z`;
}

function endOfDayIso(date: string) {
  return `${date}T23:59:59.999Z`;
}

function formatDate(value: string | null | undefined) {
  if (!value) {
    return 'Not available';
  }

  return new Date(value).toLocaleDateString();
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString();
}

function formatPercent(value: number) {
  return `${value.toFixed(1).replace('.0', '')}%`;
}

function formatMonth(value: string) {
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatCategoryLabel(value: string) {
  return value
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function sortPrograms(programs: BenefitProgram[]) {
  return [...programs].sort((a, b) => {
    if (a.isActive !== b.isActive) {
      return Number(b.isActive) - Number(a.isActive);
    }

    if (a.priority !== b.priority) {
      return b.priority - a.priority;
    }

    return a.validUntil.localeCompare(b.validUntil);
  });
}

function sortEnrollments(enrollments: BenefitEnrollment[]) {
  return [...enrollments].sort((a, b) => {
    const memberCompare = (a.memberFullName ?? a.memberEmail).localeCompare(
      b.memberFullName ?? b.memberEmail
    );

    if (memberCompare !== 0) {
      return memberCompare;
    }

    if (a.isCurrentlyActive !== b.isCurrentlyActive) {
      return Number(b.isCurrentlyActive) - Number(a.isCurrentlyActive);
    }

    if (a.selectedAt !== b.selectedAt) {
      return (b.selectedAt ?? '').localeCompare(a.selectedAt ?? '');
    }

    if (a.programPriority !== b.programPriority) {
      return b.programPriority - a.programPriority;
    }

    return a.validUntil.localeCompare(b.validUntil);
  });
}

function upsertEnrollment(
  current: BenefitEnrollment[],
  nextEnrollment: BenefitEnrollment
) {
  const existingIndex = current.findIndex((item) => item.id === nextEnrollment.id);

  if (existingIndex === -1) {
    return sortEnrollments([...current, nextEnrollment]);
  }

  const next = [...current];
  next[existingIndex] = nextEnrollment;
  return sortEnrollments(next);
}

function removeEnrollment(current: BenefitEnrollment[], enrollmentId: string) {
  return current.filter((item) => item.id !== enrollmentId);
}

function getProgramFormFromProgram(program: BenefitProgram): ProgramFormState {
  return {
    name: program.name,
    description: program.description ?? '',
    sessionsAllowed: String(program.sessionsAllowed),
    priority: String(program.priority),
    validFrom: toDateInputValue(program.validFrom),
    validUntil: toDateInputValue(program.validUntil),
    isActive: program.isActive,
  };
}

function validateProgramForm(form: ProgramFormState) {
  if (
    !form.name.trim() ||
    !form.validFrom ||
    !form.validUntil ||
    !form.sessionsAllowed.trim() ||
    !form.priority.trim()
  ) {
    return 'Fill in all required program fields.';
  }

  const parsedSessionsAllowed = Number(form.sessionsAllowed);
  const parsedPriority = Number(form.priority);

  if (!Number.isInteger(parsedSessionsAllowed) || parsedSessionsAllowed <= 0) {
    return 'Sessions allowed must be a positive whole number.';
  }

  if (!Number.isInteger(parsedPriority) || parsedPriority < 0) {
    return 'Priority must be zero or a positive whole number.';
  }

  if (
    new Date(endOfDayIso(form.validUntil)).getTime() <=
    new Date(startOfDayIso(form.validFrom)).getTime()
  ) {
    return 'Valid until must be after valid from.';
  }

  return null;
}

function SummaryCard({
  title,
  value,
  helper,
}: {
  title: string;
  value: string;
  helper: string;
}) {
  return (
    <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
      <p className="text-sm text-[#7B6F63]">{title}</p>
      <p className="mt-2 text-3xl font-semibold text-[#4A4036]">{value}</p>
      <p className="mt-2 text-sm text-[#8A7C70]">{helper}</p>
    </section>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-[#4A4036]">{title}</h2>
      <p className="mt-2 text-sm text-[#7B6F63]">{description}</p>
    </section>
  );
}

function MiniBar({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  const width = max > 0 ? Math.min(Math.max((value / max) * 100, 0), 100) : 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs text-[#7B6F63]">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#EFE7DB]">
        <div className="h-full rounded-full bg-[#8B6B55]" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function ProgramForm({
  title,
  description,
  form,
  onChange,
  onSubmit,
  submitLabel,
  submitting,
  isEditing,
  onCancelEdit,
}: {
  title: string;
  description: string;
  form: ProgramFormState;
  onChange: (next: ProgramFormState) => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  submitLabel: string;
  submitting: boolean;
  isEditing: boolean;
  onCancelEdit: () => void;
}) {
  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      className="space-y-4 rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#4A4036]">{title}</h2>
          <p className="mt-1 text-sm text-[#7B6F63]">{description}</p>
        </div>

        {isEditing ? (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
          >
            Cancel
          </button>
        ) : null}
      </div>

      <div>
        <label className="text-sm text-[#6B5F53]">Program name</label>
        <input
          type="text"
          value={form.name}
          onChange={(e) => onChange({ ...form, name: e.target.value })}
          className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          placeholder="Employee Wellness 2026"
        />
      </div>

      <div>
        <label className="text-sm text-[#6B5F53]">Description</label>
        <textarea
          value={form.description}
          onChange={(e) => onChange({ ...form, description: e.target.value })}
          rows={3}
          className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          placeholder="Optional internal note or plan description"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <label className="text-sm text-[#6B5F53]">Sessions allowed</label>
          <input
            type="number"
            min={1}
            step={1}
            value={form.sessionsAllowed}
            onChange={(e) =>
              onChange({ ...form, sessionsAllowed: e.target.value })
            }
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]">Priority</label>
          <input
            type="number"
            min={0}
            step={1}
            value={form.priority}
            onChange={(e) => onChange({ ...form, priority: e.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]">Valid from</label>
          <input
            type="date"
            value={form.validFrom}
            onChange={(e) => onChange({ ...form, validFrom: e.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]">Valid until</label>
          <input
            type="date"
            value={form.validUntil}
            onChange={(e) => onChange({ ...form, validUntil: e.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>
      </div>

      <p className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#7B6F63]">
        Higher priority programs are selected first for benefit-funded bookings
        unless the member has explicitly selected another eligible program.
      </p>

      <label className="flex items-center gap-3 rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#4A4036]">
        <input
          type="checkbox"
          checked={form.isActive}
          onChange={(e) => onChange({ ...form, isActive: e.target.checked })}
          className="h-4 w-4 rounded border-[#D0C3B5]"
        />
        Program is active and available for assignments
      </label>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[#8B6B55] px-4 py-2 text-sm font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] disabled:opacity-60"
        >
          {submitting ? 'Saving...' : submitLabel}
        </button>

        {isEditing ? (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F6F1E8]"
          >
            Keep existing values
          </button>
        ) : null}
      </div>
    </form>
  );
}

function LedgerPreview({ ledger }: { ledger: BenefitUsageLedger[] }) {
  if (ledger.length === 0) {
    return (
      <p className="mt-3 text-sm text-[#7B6F63]">
        No quota events have been recorded for this enrollment yet.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-2">
      {ledger.slice(0, 5).map((entry) => (
        <div
          key={entry.id}
          className="rounded-xl border border-[#E5DDD2] bg-[#FFFDF9] px-3 py-2 text-sm text-[#6B5F53]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-[#4A4036]">{entry.eventType}</span>
            <span>{formatDateTime(entry.createdAt)}</span>
          </div>
          <p className="mt-1">
            Quantity {entry.quantity} · Balance after {entry.balanceAfter}
            {entry.reason ? ` · ${entry.reason}` : ''}
          </p>
        </div>
      ))}
    </div>
  );
}

function FundingChoiceCard({ choice }: { choice: BenefitFundingChoice }) {
  return (
    <article
      className={`rounded-2xl border p-4 ${
        choice.available
          ? 'border-[#D8E4D1] bg-[#F3F8EF]'
          : 'border-[#E8CFCF] bg-[#FBECEC]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold text-[#4A4036]">{choice.label}</h3>
        <span className="rounded-full bg-white px-2.5 py-1 text-xs text-[#6B5F53]">
          {choice.available ? 'Available' : 'Unavailable'}
        </span>
      </div>

      {choice.type === 'ORG_BENEFIT' ? (
        <div className="mt-3 space-y-1 text-sm text-[#6B5F53]">
          <p>Program: {choice.programName ?? 'No selected benefit'}</p>
          <p>
            Remaining:{' '}
            {choice.sessionsRemaining === null
              ? 'Not available'
              : choice.sessionsRemaining}
          </p>
          <p>
            Current window: {formatDate(choice.windowStartsAt)} to{' '}
            {formatDate(choice.windowEndsAt)}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-[#6B5F53]">
          Personal booking remains available even when company benefit quota is
          missing or exhausted.
        </p>
      )}

      {choice.reason ? (
        <p className="mt-3 text-sm text-[#9B4B4B]">{choice.reason}</p>
      ) : null}
    </article>
  );
}

function ProgramUsageTable({ rows }: { rows: ProgramUsageAnalytics[] }) {
  if (rows.length === 0) {
    return (
      <p className="mt-4 text-sm text-[#7B6F63]">
        No program usage has been recorded yet.
      </p>
    );
  }

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[760px] border-separate border-spacing-y-2 text-left text-sm">
        <thead className="text-[#7B6F63]">
          <tr>
            <th className="px-3 py-2 font-medium">Program</th>
            <th className="px-3 py-2 font-medium">Priority</th>
            <th className="px-3 py-2 font-medium">Active enrollments</th>
            <th className="px-3 py-2 font-medium">Used</th>
            <th className="px-3 py-2 font-medium">Remaining</th>
            <th className="px-3 py-2 font-medium">Utilization</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.programId} className="bg-white text-[#4A4036]">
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
                {row.totalSessionsUsed} of {row.totalSessionsAllowed}
              </td>
              <td className="border-y border-[#E5DDD2] px-3 py-3">
                {row.totalSessionsRemaining}
              </td>
              <td className="rounded-r-xl border-y border-r border-[#E5DDD2] px-3 py-3">
                {formatPercent(row.utilizationRate)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MonthlyTrendList({ rows }: { rows: MonthlyUsageTrend[] }) {
  const maxAppointments = Math.max(
    ...rows.map((row) => row.totalAppointments),
    0
  );

  if (rows.length === 0) {
    return (
      <p className="mt-4 text-sm text-[#7B6F63]">
        Monthly utilization data is not available yet.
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
              {row.totalAppointments} total appointments
            </span>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <MiniBar
              label="Completed"
              value={row.completedAppointments}
              max={maxAppointments}
            />
            <MiniBar
              label="Cancelled"
              value={row.cancelledAppointments}
              max={maxAppointments}
            />
            <MiniBar
              label="Benefit-funded"
              value={row.benefitBackedAppointments}
              max={maxAppointments}
            />
            <MiniBar
              label="Personal / unfunded"
              value={row.personalOrUnfundedAppointments}
              max={maxAppointments}
            />
          </div>
        </article>
      ))}
    </div>
  );
}

function CategoryTrends({ rows }: { rows: AnonymizedCategoryTrend[] }) {
  const grouped = rows.reduce<Record<string, AnonymizedCategoryTrend[]>>(
    (acc, row) => {
      acc[row.category] = acc[row.category] ?? [];
      acc[row.category].push(row);
      return acc;
    },
    {}
  );

  const categories = Object.entries(grouped);

  if (categories.length === 0) {
    return (
      <p className="mt-4 text-sm text-[#7B6F63]">
        Anonymized category trends will appear after appointments are booked.
      </p>
    );
  }

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      {categories.map(([category, categoryRows]) => {
        const maxAppointments = Math.max(
          ...categoryRows.map((row) => row.totalAppointments),
          0
        );

        return (
          <article
            key={category}
            className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
          >
            <h3 className="font-semibold text-[#4A4036]">
              {formatCategoryLabel(category)}
            </h3>

            <div className="mt-3 space-y-3">
              {categoryRows.slice(0, 6).map((row) => (
                <div key={`${row.category}-${row.value}`}>
                  <MiniBar
                    label={formatCategoryLabel(row.value)}
                    value={row.totalAppointments}
                    max={maxAppointments}
                  />
                  <p className="mt-1 text-xs text-[#8A7C70]">
                    Completed {row.completedAppointments} · Cancelled{' '}
                    {row.cancelledAppointments}
                  </p>
                </div>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function AnalyticsDashboard({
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
            These metrics are aggregate-only. They intentionally do not expose
            individual member appointment lists, therapist names, private notes,
            or outcomes.
          </p>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-4">
          <SummaryCard
            title="Total members"
            value={String(analytics.members.totalMembers)}
            helper={`${analytics.members.enrolledMembers} members enrolled in benefits.`}
          />
          <SummaryCard
            title="Active users"
            value={String(analytics.members.activeUsers)}
            helper="Unique members with bookings in this organization."
          />
          <SummaryCard
            title="Sessions used"
            value={String(analytics.benefits.totalSessionsUsed)}
            helper={`${analytics.benefits.totalSessionsRemaining} sessions remaining in current windows.`}
          />
          <SummaryCard
            title="Utilization"
            value={formatPercent(analytics.benefits.utilizationRate)}
            helper={`${analytics.benefits.activePrograms} active benefit programs.`}
          />
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-4">
          <SummaryCard
            title="Completed"
            value={String(analytics.appointments.completedAppointments)}
            helper="Completed appointments from consumer-org recipients."
          />
          <SummaryCard
            title="Cancelled"
            value={String(analytics.appointments.cancelledAppointments)}
            helper={`${formatPercent(
              analytics.appointments.cancelledVsCompletedRate
            )} cancelled vs completed/cancelled.`}
          />
          <SummaryCard
            title="Benefit-funded"
            value={String(analytics.appointments.benefitBackedAppointments)}
            helper="Appointments booked with organization benefits."
          />
          <SummaryCard
            title="Personal / unfunded"
            value={String(
              analytics.appointments.personalOrUnfundedAppointments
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
          Program-level totals help admins understand allocation and utilization
          without revealing individual member appointment details.
        </p>
        <ProgramUsageTable rows={analytics.programUsage} />
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Monthly trend
        </h2>
        <p className="mt-1 text-sm text-[#7B6F63]">
          Rolling trend of completed, cancelled, benefit-funded, and personal
          bookings.
        </p>
        <MonthlyTrendList rows={analytics.monthlyTrend} />
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Anonymized category trends
        </h2>
        <p className="mt-1 text-sm text-[#7B6F63]">
          Grouped appointment trends by safe categories only. No therapist names,
          member names, notes, or outcomes are shown.
        </p>
        <CategoryTrends rows={analytics.anonymizedCategoryTrends} />
      </section>
    </div>
  );
}

export default function BenefitsPage() {
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const capabilities = getContextCapabilities(currentContext);

  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState<Organization | null>(null);
  const [programs, setPrograms] = useState<BenefitProgram[]>([]);
  const [members, setMembers] = useState<OrgBenefitMember[]>([]);
  const [enrollments, setEnrollments] = useState<BenefitEnrollment[]>([]);
  const [memberSummary, setMemberSummary] =
    useState<CurrentMemberBenefitSummary | null>(null);
  const [analytics, setAnalytics] =
    useState<ConsumerOrgPrivacySafeAnalytics | null>(null);

  const [programForm, setProgramForm] =
    useState<ProgramFormState>(DEFAULT_PROGRAM_FORM);
  const [editingProgramId, setEditingProgramId] = useState('');

  const [selectedMemberMembershipId, setSelectedMemberMembershipId] =
    useState('');
  const [selectedProgramId, setSelectedProgramId] = useState('');

  const [expandedEnrollmentId, setExpandedEnrollmentId] = useState('');
  const [ledgerByEnrollmentId, setLedgerByEnrollmentId] = useState<
    Record<string, BenefitUsageLedger[]>
  >({});

  const [submittingProgram, setSubmittingProgram] = useState(false);
  const [submittingEnrollment, setSubmittingEnrollment] = useState(false);
  const [selectingEnrollmentId, setSelectingEnrollmentId] = useState('');
  const [loadingLedgerEnrollmentId, setLoadingLedgerEnrollmentId] = useState('');
  const [deletingEnrollmentId, setDeletingEnrollmentId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isOrgAdmin = capabilities.manageBenefits;
  const isMember =
    currentContext?.kind === 'consumer_org' &&
    currentContext.roles.includes('Member');

  const activeEnrollment = memberSummary?.selectedEnrollment ?? null;
  const remainingSessions = memberSummary?.sessionsRemaining ?? 0;

  const activePrograms = useMemo(
    () => programs.filter((program) => program.isActive),
    [programs]
  );

  const selectedMemberEnrollments = useMemo(() => {
    if (!selectedMemberMembershipId) {
      return [];
    }

    return enrollments.filter(
      (enrollment) =>
        enrollment.memberMembershipId === selectedMemberMembershipId
    );
  }, [enrollments, selectedMemberMembershipId]);

  const selectedMemberHasSelectedProgram = selectedMemberEnrollments.some(
    (enrollment) => enrollment.programId === selectedProgramId
  );

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError('');
        setSuccess('');

        const orgData = await apiFetch<CurrentOrgResponse>('/org/me');

        if (cancelled) {
          return;
        }

        setOrg(orgData.org);

        if (orgData.org.type !== 'company') {
          setPrograms([]);
          setMembers([]);
          setEnrollments([]);
          setMemberSummary(null);
          setAnalytics(null);
          return;
        }

        if (isOrgAdmin) {
          const [programData, memberData, enrollmentData, analyticsData] =
            await Promise.all([
              apiFetch<BenefitProgramListResponse>('/benefits/programs'),
              apiFetch<BenefitMemberListResponse>('/benefits/members'),
              apiFetch<BenefitEnrollmentListResponse>('/benefits/enrollments'),
              apiFetch<ConsumerOrgAnalyticsResponse>('/benefits/analytics'),
            ]);

          if (cancelled) {
            return;
          }

          setPrograms(sortPrograms(programData.programs));
          setMembers(memberData.members);
          setEnrollments(sortEnrollments(enrollmentData.enrollments));
          setAnalytics(analyticsData.analytics);
        }

        if (isMember) {
          const summaryData =
            await apiFetch<CurrentMemberBenefitSummaryResponse>('/benefits/me');

          if (cancelled) {
            return;
          }

          setMemberSummary(summaryData.summary);
        }
      } catch (err) {
        if (cancelled) {
          return;
        }

        if (err instanceof ApiError) {
          setError(getErrorMessage(err.code, err.message));
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Failed to load benefits.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!currentContext) {
      setLoading(false);
      return;
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [currentContext, isOrgAdmin, isMember]);

  useEffect(() => {
    if (!isOrgAdmin) {
      return;
    }

    if (!selectedMemberMembershipId && members.length > 0) {
      setSelectedMemberMembershipId(members[0].membershipId);
    }
  }, [isOrgAdmin, members, selectedMemberMembershipId]);

  useEffect(() => {
    if (!isOrgAdmin) {
      return;
    }

    if (!selectedProgramId) {
      const preferredProgram = activePrograms[0] ?? programs[0] ?? null;

      if (preferredProgram) {
        setSelectedProgramId(preferredProgram.id);
      }

      return;
    }

    const selectedStillExists = programs.some(
      (program) => program.id === selectedProgramId
    );

    if (!selectedStillExists) {
      const fallbackProgram = activePrograms[0] ?? programs[0] ?? null;
      setSelectedProgramId(fallbackProgram?.id ?? '');
    }
  }, [isOrgAdmin, programs, activePrograms, selectedProgramId]);

  function resetProgramForm() {
    setProgramForm(DEFAULT_PROGRAM_FORM);
    setEditingProgramId('');
  }

  async function refreshAdminAnalytics() {
    if (!isOrgAdmin) {
      return;
    }

    const analyticsData =
      await apiFetch<ConsumerOrgAnalyticsResponse>('/benefits/analytics');
    setAnalytics(analyticsData.analytics);
  }

  async function handleCreateOrUpdateProgram(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submittingProgram) return;

    const validationError = validateProgramForm(programForm);

    if (validationError) {
      setError(validationError);
      return;
    }

    const payload = {
      name: programForm.name.trim(),
      description: programForm.description.trim() || null,
      sessionsAllowed: Number(programForm.sessionsAllowed),
      priority: Number(programForm.priority),
      validFrom: startOfDayIso(programForm.validFrom),
      validUntil: endOfDayIso(programForm.validUntil),
      isActive: programForm.isActive,
    };

    try {
      setSubmittingProgram(true);
      setError('');
      setSuccess('');

      const endpoint = editingProgramId
        ? `/benefits/programs/${editingProgramId}`
        : '/benefits/programs';
      const method = editingProgramId ? 'PATCH' : 'POST';

      const data = await apiFetch<BenefitProgramResponse>(endpoint, {
        method,
        body: JSON.stringify(payload),
      });

      const nextPrograms = sortPrograms(
        editingProgramId
          ? programs.map((program) =>
              program.id === data.program.id ? data.program : program
            )
          : [...programs, data.program]
      );

      setPrograms(nextPrograms);
      setSelectedProgramId(data.program.id);
      resetProgramForm();
      await refreshAdminAnalytics();
      setSuccess(
        editingProgramId
          ? 'Benefit program updated successfully.'
          : 'Benefit program created successfully.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(
          editingProgramId
            ? 'Failed to update benefit program.'
            : 'Failed to create benefit program.'
        );
      }
    } finally {
      setSubmittingProgram(false);
    }
  }

  function handleStartEdit(program: BenefitProgram) {
    setError('');
    setSuccess('');
    setEditingProgramId(program.id);
    setProgramForm(getProgramFormFromProgram(program));
  }

  async function handleAssignEnrollment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submittingEnrollment) return;

    if (!selectedMemberMembershipId || !selectedProgramId) {
      setError('Select both a member and a benefit program.');
      return;
    }

    try {
      setSubmittingEnrollment(true);
      setError('');
      setSuccess('');

      const data = await apiFetch<BenefitEnrollmentResponse>(
        '/benefits/enrollments',
        {
          method: 'POST',
          body: JSON.stringify({
            memberMembershipId: selectedMemberMembershipId,
            programId: selectedProgramId,
            selected: !selectedMemberHasSelectedProgram,
          }),
        }
      );

      setEnrollments((current) => upsertEnrollment(current, data.enrollment));
      await refreshAdminAnalytics();
      setSuccess(
        selectedMemberHasSelectedProgram
          ? 'Benefit enrollment refreshed successfully.'
          : 'Benefit enrollment assigned successfully.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to assign benefit enrollment.');
      }
    } finally {
      setSubmittingEnrollment(false);
    }
  }

  async function handleSelectEnrollment(enrollment: BenefitEnrollment) {
    if (selectingEnrollmentId) {
      return;
    }

    try {
      setSelectingEnrollmentId(enrollment.id);
      setError('');
      setSuccess('');

      const data = await apiFetch<BenefitEnrollmentResponse>(
        `/benefits/enrollments/${enrollment.id}/select`,
        {
          method: 'POST',
        }
      );

      setEnrollments((current) =>
        sortEnrollments(
          current.map((item) => {
            if (item.memberMembershipId !== data.enrollment.memberMembershipId) {
              return item;
            }

            if (item.id === data.enrollment.id) {
              return data.enrollment;
            }

            return {
              ...item,
              selectedAt: null,
            };
          })
        )
      );

      await refreshAdminAnalytics();
      setSuccess('Default benefit program updated for this member.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to select benefit enrollment.');
      }
    } finally {
      setSelectingEnrollmentId('');
    }
  }

  async function handleToggleLedger(enrollment: BenefitEnrollment) {
    if (expandedEnrollmentId === enrollment.id) {
      setExpandedEnrollmentId('');
      return;
    }

    setExpandedEnrollmentId(enrollment.id);

    if (ledgerByEnrollmentId[enrollment.id]) {
      return;
    }

    try {
      setLoadingLedgerEnrollmentId(enrollment.id);
      setError('');

      const data = await apiFetch<BenefitUsageLedgerResponse>(
        `/benefits/enrollments/${enrollment.id}/ledger`
      );

      setLedgerByEnrollmentId((current) => ({
        ...current,
        [enrollment.id]: data.ledger,
      }));
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to load benefit usage ledger.');
      }
    } finally {
      setLoadingLedgerEnrollmentId('');
    }
  }

  async function handleUnassignEnrollment(enrollment: BenefitEnrollment) {
    if (deletingEnrollmentId) {
      return;
    }

    const memberLabel = enrollment.memberFullName?.trim() || enrollment.memberEmail;
    const confirmed = window.confirm(
      `Remove ${enrollment.programName} from ${memberLabel}? Only unused enrollments can be removed.`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingEnrollmentId(enrollment.id);
      setError('');
      setSuccess('');

      await apiFetch<{ ok: boolean }>(`/benefits/enrollments/${enrollment.id}`, {
        method: 'DELETE',
      });

      setEnrollments((current) => removeEnrollment(current, enrollment.id));
      await refreshAdminAnalytics();
      setSuccess('Benefit enrollment removed successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to remove benefit enrollment.');
      }
    } finally {
      setDeletingEnrollmentId('');
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <p className="text-sm text-[#7B6F63]">Loading benefits...</p>
      </section>
    );
  }

  if (!currentContext) {
    return (
      <EmptyState
        title="Benefits"
        description="You need an active organization context to access benefits."
      />
    );
  }

  if (!org) {
    return (
      <EmptyState
        title="Benefits"
        description="Organization details could not be loaded."
      />
    );
  }

  if (org.type !== 'company') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#4A4036]">Benefits</h1>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Benefit quotas are available only for company organizations.
          </p>
        </div>

        <EmptyState
          title={`Current org type: ${org.type}`}
          description="Provider organizations use therapist, availability, and appointment flows. Consumer organizations use benefit programs, member enrollments, and aggregate analytics."
        />
      </div>
    );
  }

  if (!capabilities.viewBenefits) {
    return (
      <EmptyState
        title="Benefits"
        description="Your current context does not have a benefits view."
      />
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-[#4A4036]">Benefits</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          {isOrgAdmin
            ? 'Manage overlapping benefit programs, selected member programs, current quota windows, usage ledgers, and aggregate HR analytics.'
            : 'Review your current benefit windows, selected program, remaining sessions, and booking funding options.'}
        </p>
      </div>

      {error ? (
        <section className="rounded-2xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B] shadow-sm">
          {error}
        </section>
      ) : null}

      {success ? (
        <section className="rounded-2xl border border-[#D8E4D1] bg-[#F3F8EF] px-4 py-3 text-sm text-[#4E6B46] shadow-sm">
          {success}
        </section>
      ) : null}

      {isOrgAdmin ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <SummaryCard
              title="Programs"
              value={String(programs.length)}
              helper="All benefit programs created for this company org."
            />
            <SummaryCard
              title="Active programs"
              value={String(activePrograms.length)}
              helper="Programs currently marked as active and assignable."
            />
            <SummaryCard
              title="Enrollment records"
              value={String(enrollments.length)}
              helper="Members can hold more than one benefit enrollment."
            />
          </div>

          {analytics ? <AnalyticsDashboard analytics={analytics} /> : null}

          <section className="grid gap-6 lg:grid-cols-2">
            <ProgramForm
              title={
                editingProgramId ? 'Edit benefit program' : 'Create benefit program'
              }
              description={
                editingProgramId
                  ? 'Update quota, priority, validity window, or active state without recreating the program.'
                  : 'Define a quota template. Members can be eligible for overlapping programs.'
              }
              form={programForm}
              onChange={setProgramForm}
              onSubmit={handleCreateOrUpdateProgram}
              submitLabel={editingProgramId ? 'Save changes' : 'Create program'}
              submitting={submittingProgram}
              isEditing={Boolean(editingProgramId)}
              onCancelEdit={resetProgramForm}
            />

            <form
              onSubmit={(e) => void handleAssignEnrollment(e)}
              className="space-y-4 rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
            >
              <div>
                <h2 className="text-lg font-semibold text-[#4A4036]">
                  Assign member benefit
                </h2>
                <p className="mt-1 text-sm text-[#7B6F63]">
                  Attach one or more active programs to the same member. The
                  selected program is preferred for benefit-funded bookings.
                </p>
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Member</label>
                <select
                  value={selectedMemberMembershipId}
                  onChange={(e) =>
                    setSelectedMemberMembershipId(e.target.value)
                  }
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                >
                  <option value="">Select member</option>
                  {members.map((member) => (
                    <option key={member.membershipId} value={member.membershipId}>
                      {member.fullName?.trim() || member.email} · {member.email}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Program</label>
                <select
                  value={selectedProgramId}
                  onChange={(e) => setSelectedProgramId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                >
                  <option value="">Select program</option>
                  {activePrograms.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.name} · priority {program.priority} ·{' '}
                      {program.sessionsAllowed} sessions
                    </option>
                  ))}
                </select>
              </div>

              {selectedMemberEnrollments.length > 0 ? (
                <div className="rounded-2xl border border-[#E5DDD2] bg-white p-4 text-sm text-[#6B5F53]">
                  <p className="font-medium text-[#4A4036]">
                    Current enrollments for this member
                  </p>
                  <div className="mt-3 space-y-2">
                    {selectedMemberEnrollments.map((enrollment) => (
                      <div
                        key={enrollment.id}
                        className="rounded-xl border border-[#E5DDD2] bg-[#FFFDF9] px-3 py-2"
                      >
                        <p className="font-medium text-[#4A4036]">
                          {enrollment.programName}
                          {enrollment.selectedAt ? ' · selected' : ''}
                        </p>
                        <p className="mt-1">
                          Current window remaining:{' '}
                          {enrollment.currentWindowSessionsRemaining ??
                            enrollment.sessionsRemaining}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#7B6F63]">
                  This member does not have a benefit enrollment yet.
                </p>
              )}

              <button
                type="submit"
                disabled={
                  submittingEnrollment ||
                  members.length === 0 ||
                  activePrograms.length === 0
                }
                className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
              >
                {submittingEnrollment
                  ? 'Saving...'
                  : selectedMemberHasSelectedProgram
                    ? 'Refresh enrollment'
                    : 'Assign and select benefit'}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#4A4036]">Programs</h2>
            <p className="mt-1 text-sm text-[#7B6F63]">
              Higher priority programs are preferred after explicit member
              selection rules are applied.
            </p>

            <div className="mt-4 grid gap-4">
              {programs.length === 0 ? (
                <p className="text-sm text-[#7B6F63]">No benefit programs yet.</p>
              ) : (
                programs.map((program) => (
                  <article
                    key={program.id}
                    className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-[#4A4036]">
                            {program.name}
                          </h3>
                          <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                            {program.isActive ? 'Active' : 'Inactive'}
                          </span>
                          <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                            Priority {program.priority}
                          </span>
                        </div>
                        {program.description ? (
                          <p className="mt-1 text-sm text-[#7B6F63]">
                            {program.description}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(program)}
                        className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
                      >
                        Edit
                      </button>
                    </div>

                    <div className="mt-3 grid gap-3 text-sm text-[#6B5F53] sm:grid-cols-4">
                      <div>
                        <p className="font-medium text-[#4A4036]">Quota</p>
                        <p>{program.sessionsAllowed} sessions</p>
                      </div>
                      <div>
                        <p className="font-medium text-[#4A4036]">
                          Period
                        </p>
                        <p>{program.quotaPeriodUnit.toLowerCase()}</p>
                      </div>
                      <div>
                        <p className="font-medium text-[#4A4036]">
                          Valid from
                        </p>
                        <p>{formatDate(program.validFrom)}</p>
                      </div>
                      <div>
                        <p className="font-medium text-[#4A4036]">
                          Valid until
                        </p>
                        <p>{formatDate(program.validUntil)}</p>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#4A4036]">
              Enrollments
            </h2>
            <p className="mt-1 text-sm text-[#7B6F63]">
              Each member can hold multiple active or overlapping programs. Used
              sessions are summarized for fast reads, while the ledger stores
              quota history.
            </p>

            <div className="mt-4 grid gap-4">
              {enrollments.length === 0 ? (
                <p className="text-sm text-[#7B6F63]">
                  No enrolled members yet.
                </p>
              ) : (
                enrollments.map((enrollment) => {
                  const isExpanded = expandedEnrollmentId === enrollment.id;
                  const ledger = ledgerByEnrollmentId[enrollment.id] ?? [];

                  return (
                    <article
                      key={enrollment.id}
                      className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-[#4A4036]">
                              {enrollment.memberFullName?.trim() ||
                                enrollment.memberEmail}
                            </h3>
                            <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                              {enrollment.programName}
                            </span>
                            {enrollment.selectedAt ? (
                              <span className="rounded-full bg-[#F3F8EF] px-2.5 py-1 text-xs text-[#4E6B46]">
                                Selected
                              </span>
                            ) : null}
                            {!enrollment.isCurrentlyActive ? (
                              <span className="rounded-full bg-[#FBECEC] px-2.5 py-1 text-xs text-[#9B4B4B]">
                                Not bookable
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-sm text-[#7B6F63]">
                            {enrollment.memberEmail}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSelectEnrollment(enrollment)}
                            disabled={
                              Boolean(enrollment.selectedAt) ||
                              selectingEnrollmentId === enrollment.id
                            }
                            className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
                          >
                            {selectingEnrollmentId === enrollment.id
                              ? 'Selecting...'
                              : enrollment.selectedAt
                                ? 'Selected'
                                : 'Set selected'}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleLedger(enrollment)}
                            disabled={loadingLedgerEnrollmentId === enrollment.id}
                            className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
                          >
                            {loadingLedgerEnrollmentId === enrollment.id
                              ? 'Loading ledger...'
                              : isExpanded
                                ? 'Hide ledger'
                                : 'View ledger'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleUnassignEnrollment(enrollment)
                            }
                            disabled={deletingEnrollmentId === enrollment.id}
                            className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
                          >
                            {deletingEnrollmentId === enrollment.id
                              ? 'Removing...'
                              : 'Unassign'}
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 grid gap-3 text-sm text-[#6B5F53] sm:grid-cols-4">
                        <div>
                          <p className="font-medium text-[#4A4036]">
                            Current window
                          </p>
                          <p>
                            {formatDate(enrollment.currentWindowStartsAt)} to{' '}
                            {formatDate(enrollment.currentWindowEndsAt)}
                          </p>
                        </div>
                        <div>
                          <p className="font-medium text-[#4A4036]">
                            Window used
                          </p>
                          <p>
                            {enrollment.currentWindowSessionsUsed ?? 0} of{' '}
                            {enrollment.currentWindowSessionsAllowed ??
                              enrollment.sessionsAllowed}
                          </p>
                        </div>
                        <div>
                          <p className="font-medium text-[#4A4036]">
                            Window remaining
                          </p>
                          <p>
                            {enrollment.currentWindowSessionsRemaining ??
                              enrollment.sessionsRemaining}
                          </p>
                        </div>
                        <div>
                          <p className="font-medium text-[#4A4036]">
                            Validity
                          </p>
                          <p>
                            {formatDate(enrollment.validFrom)} to{' '}
                            {formatDate(enrollment.validUntil)}
                          </p>
                        </div>
                      </div>

                      {isExpanded ? <LedgerPreview ledger={ledger} /> : null}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </>
      ) : null}

      {isMember ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            <SummaryCard
              title="Remaining sessions"
              value={String(remainingSessions)}
              helper="Sessions still available under your selected benefit window."
            />
            <SummaryCard
              title="Current status"
              value={memberSummary?.isCurrentlyActive ? 'Active' : 'Inactive'}
              helper="Whether your selected benefit is currently usable."
            />
            <SummaryCard
              title="Selected program"
              value={activeEnrollment?.programName || 'None'}
              helper="The program used first for benefit-funded booking."
            />
          </div>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#4A4036]">
              Booking funding choices
            </h2>
            <p className="mt-1 text-sm text-[#7B6F63]">
              You can use an available organization benefit or book personally.
              Personal booking stays available even when benefit quota is
              exhausted.
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {(memberSummary?.fundingChoices ?? []).map((choice) => (
                <FundingChoiceCard
                  key={`${choice.type}-${choice.enrollmentId ?? 'personal'}`}
                  choice={choice}
                />
              ))}

              {!memberSummary || memberSummary.fundingChoices.length === 0 ? (
                <p className="text-sm text-[#7B6F63]">
                  Funding choices are not available yet.
                </p>
              ) : null}
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#4A4036]">
              Current benefit windows
            </h2>
            <p className="mt-1 text-sm text-[#7B6F63]">
              These are your currently active quota windows across assigned
              programs.
            </p>

            {!memberSummary || memberSummary.currentWindows.length === 0 ? (
              <p className="mt-4 text-sm text-[#7B6F63]">
                You do not have a current quota window right now.
              </p>
            ) : (
              <div className="mt-4 grid gap-4">
                {memberSummary.currentWindows.map((enrollment) => (
                  <article
                    key={enrollment.id}
                    className="rounded-2xl border border-[#E5DDD2] bg-white p-4 text-sm text-[#6B5F53]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#4A4036]">
                        {enrollment.programName}
                      </h3>
                      {enrollment.selectedAt ? (
                        <span className="rounded-full bg-[#F3F8EF] px-2.5 py-1 text-xs text-[#4E6B46]">
                          Selected for booking
                        </span>
                      ) : null}
                      <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                        Priority {enrollment.programPriority}
                      </span>
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-4">
                      <p>
                        <span className="font-medium text-[#4A4036]">
                          Window:
                        </span>{' '}
                        {formatDate(enrollment.currentWindowStartsAt)} to{' '}
                        {formatDate(enrollment.currentWindowEndsAt)}
                      </p>
                      <p>
                        <span className="font-medium text-[#4A4036]">
                          Used:
                        </span>{' '}
                        {enrollment.currentWindowSessionsUsed ?? 0} of{' '}
                        {enrollment.currentWindowSessionsAllowed ??
                          enrollment.sessionsAllowed}
                      </p>
                      <p>
                        <span className="font-medium text-[#4A4036]">
                          Remaining:
                        </span>{' '}
                        {enrollment.currentWindowSessionsRemaining ??
                          enrollment.sessionsRemaining}
                      </p>
                      <p>
                        <span className="font-medium text-[#4A4036]">
                          Status:
                        </span>{' '}
                        {enrollment.isCurrentlyActive ? 'Active' : 'Inactive'}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#4A4036]">
              My benefit programs
            </h2>

            {!memberSummary || memberSummary.enrollments.length === 0 ? (
              <p className="mt-4 text-sm text-[#7B6F63]">
                You do not have an assigned benefit program yet.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {memberSummary.enrollments.map((enrollment) => (
                  <article
                    key={enrollment.id}
                    className="rounded-2xl border border-[#E5DDD2] bg-white p-4 text-sm text-[#6B5F53]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#4A4036]">
                        {enrollment.programName}
                      </h3>
                      {enrollment.selectedAt ? (
                        <span className="rounded-full bg-[#F3F8EF] px-2.5 py-1 text-xs text-[#4E6B46]">
                          Selected for booking
                        </span>
                      ) : null}
                      <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                        Priority {enrollment.programPriority}
                      </span>
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <p>
                        <span className="font-medium text-[#4A4036]">
                          Lifetime used:
                        </span>{' '}
                        {enrollment.sessionsUsed} of{' '}
                        {enrollment.sessionsAllowed}
                      </p>
                      <p>
                        <span className="font-medium text-[#4A4036]">
                          Current window remaining:
                        </span>{' '}
                        {enrollment.currentWindowSessionsRemaining ??
                          enrollment.sessionsRemaining}
                      </p>
                      <p>
                        <span className="font-medium text-[#4A4036]">
                          Status:
                        </span>{' '}
                        {enrollment.isCurrentlyActive ? 'Active' : 'Inactive'}
                      </p>
                    </div>

                    <p className="mt-3">
                      <span className="font-medium text-[#4A4036]">
                        Program validity:
                      </span>{' '}
                      {formatDate(enrollment.validFrom)} to{' '}
                      {formatDate(enrollment.validUntil)}
                    </p>

                    {enrollment.programDescription ? (
                      <p className="mt-3">
                        <span className="font-medium text-[#4A4036]">
                          Notes:
                        </span>{' '}
                        {enrollment.programDescription}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}