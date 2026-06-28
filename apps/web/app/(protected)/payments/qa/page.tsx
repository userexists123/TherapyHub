'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { formatLocalDateTime } from '@/lib/date-time';
import { getErrorMessage } from '@/lib/error-messages';
import type { PaymentOpsIssue, PaymentOpsSummaryResponse } from '@/types/payment';

function getInitialSummary(): PaymentOpsSummaryResponse['data'] {
  return {
    generatedAt: new Date(0).toISOString(),
    providerOrgId: '',
    windows: {
      recentHours: 24,
      staleCheckoutMinutes: 30,
      refundLookbackDays: 30,
    },
    counts: {
      successfulPaymentsLast24h: 0,
      failedPaymentsLast24h: 0,
      refundedPaymentsLast30d: 0,
      staleCheckoutPayments: 0,
      failedWebhooksLast24h: 0,
      unprocessedWebhooksOlderThan5m: 0,
      mismatchWebhookFailuresLast24h: 0,
    },
    recentIssues: [],
  };
}

function StatusCard({
  label,
  value,
  helper,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  helper: string;
  tone?: 'neutral' | 'success' | 'warning' | 'critical';
}) {
  const toneClasses = {
    neutral: 'border-[#E5DDD2] bg-[#FFFDF9] text-[#4A4036]',
    success: 'border-[#CFE8D6] bg-[#ECF8EE] text-[#346043]',
    warning: 'border-[#EAD9A7] bg-[#FFF8E3] text-[#806020]',
    critical: 'border-[#E8CFCF] bg-[#FBECEC] text-[#9B4B4B]',
  };

  return (
    <section className={`rounded-2xl border p-5 shadow-sm ${toneClasses[tone]}`}>
      <p className="text-sm opacity-80">{label}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      <p className="mt-2 text-xs leading-5 opacity-80">{helper}</p>
    </section>
  );
}

function IssueCard({ issue }: { issue: PaymentOpsIssue }) {
  const isCritical = issue.severity === 'critical';

  return (
    <article
      className={[
        'rounded-2xl border p-5 shadow-sm',
        isCritical
          ? 'border-[#E8CFCF] bg-[#FBECEC]'
          : 'border-[#EAD9A7] bg-[#FFF8E3]',
      ].join(' ')}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={[
                'rounded-full px-3 py-1 text-xs font-medium',
                isCritical
                  ? 'bg-white text-[#9B4B4B]'
                  : 'bg-white text-[#806020]',
              ].join(' ')}
            >
              {issue.severity}
            </span>
            <span className="rounded-full bg-white px-3 py-1 text-xs text-[#6B5F53]">
              {issue.kind}
            </span>
            <span className="rounded-full bg-white px-3 py-1 text-xs text-[#6B5F53]">
              {issue.status}
            </span>
          </div>

          <h2 className="mt-3 text-base font-semibold text-[#4A4036]">
            {issue.title}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#6B5F53]">
            {issue.message}
          </p>
          <p className="mt-2 text-xs text-[#8A7C70]">
            {formatLocalDateTime(issue.occurredAt)}
          </p>
        </div>

        <div className="grid gap-2 text-xs text-[#6B5F53] sm:grid-cols-2 lg:min-w-[32rem]">
          <div className="rounded-xl bg-white/70 p-3">
            <p className="uppercase tracking-[0.14em] text-[#9A8C7D]">
              Appointment
            </p>
            <p className="mt-1 break-all font-mono">{issue.appointmentId ?? '—'}</p>
          </div>
          <div className="rounded-xl bg-white/70 p-3">
            <p className="uppercase tracking-[0.14em] text-[#9A8C7D]">
              Payment
            </p>
            <p className="mt-1 break-all font-mono">{issue.paymentId ?? '—'}</p>
          </div>
          <div className="rounded-xl bg-white/70 p-3">
            <p className="uppercase tracking-[0.14em] text-[#9A8C7D]">
              Razorpay order
            </p>
            <p className="mt-1 break-all font-mono">
              {issue.razorpayOrderId ?? '—'}
            </p>
          </div>
          <div className="rounded-xl bg-white/70 p-3">
            <p className="uppercase tracking-[0.14em] text-[#9A8C7D]">
              Razorpay payment
            </p>
            <p className="mt-1 break-all font-mono">
              {issue.razorpayPaymentId ?? '—'}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function PaymentQaPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] =
    useState<PaymentOpsSummaryResponse['data']>(getInitialSummary);

  const hasCriticalIssues = useMemo(
    () =>
      summary.counts.failedPaymentsLast24h > 0 ||
      summary.counts.failedWebhooksLast24h > 0 ||
      summary.counts.mismatchWebhookFailuresLast24h > 0,
    [summary]
  );

  const hasWarnings = useMemo(
    () =>
      summary.counts.staleCheckoutPayments > 0 ||
      summary.counts.unprocessedWebhooksOlderThan5m > 0,
    [summary]
  );

  async function loadSummary(isRefresh = false) {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError('');

      const response = await apiFetch<PaymentOpsSummaryResponse>(
        '/payments/provider/ops-summary'
      );

      setSummary(response.data);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to load payment QA summary.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadSummary(false);
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
            Payment QA
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-[#4A4036]">
            Production payment health
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#7B6F63]">
            Use this before and after real payments to catch stale checkouts,
            webhook failures, mismatch errors, failed payments, and refund activity.
          </p>
          {summary.generatedAt !== new Date(0).toISOString() ? (
            <p className="mt-2 text-xs text-[#8A7C70]">
              Last generated: {formatLocalDateTime(summary.generatedAt)}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/payments"
            className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
          >
            Back to ledger
          </Link>
          <button
            type="button"
            onClick={() => void loadSummary(true)}
            disabled={refreshing}
            className="rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {refreshing ? 'Refreshing...' : 'Refresh QA'}
          </button>
        </div>
      </div>

      {error ? (
        <section className="rounded-2xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B] shadow-sm">
          {error}
        </section>
      ) : null}

      {!loading && !error ? (
        <section
          className={[
            'rounded-2xl border p-5 shadow-sm',
            hasCriticalIssues
              ? 'border-[#E8CFCF] bg-[#FBECEC] text-[#9B4B4B]'
              : hasWarnings
                ? 'border-[#EAD9A7] bg-[#FFF8E3] text-[#806020]'
                : 'border-[#CFE8D6] bg-[#ECF8EE] text-[#346043]',
          ].join(' ')}
        >
          <p className="font-semibold">
            {hasCriticalIssues
              ? 'Critical payment issues need review'
              : hasWarnings
                ? 'Payment warnings found'
                : 'Payment system looks healthy'}
          </p>
          <p className="mt-2 text-sm leading-6">
            {hasCriticalIssues
              ? 'Open Razorpay Dashboard, Railway logs, and Supabase records for the listed items before running more live payments.'
              : hasWarnings
                ? 'Warnings may be normal if users closed checkout, but stale records should be reviewed.'
                : 'No failed webhooks, mismatch failures, stale checkouts, or failed payments were detected in the current QA window.'}
          </p>
        </section>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatusCard
          label="Successful payments"
          value={summary.counts.successfulPaymentsLast24h}
          helper={`Succeeded/captured payments in the last ${summary.windows.recentHours} hours.`}
          tone="success"
        />
        <StatusCard
          label="Failed payments"
          value={summary.counts.failedPaymentsLast24h}
          helper={`Failed/cancelled payment records in the last ${summary.windows.recentHours} hours.`}
          tone={summary.counts.failedPaymentsLast24h > 0 ? 'critical' : 'neutral'}
        />
        <StatusCard
          label="Failed webhooks"
          value={summary.counts.failedWebhooksLast24h}
          helper={`Webhook events marked FAILED in the last ${summary.windows.recentHours} hours.`}
          tone={summary.counts.failedWebhooksLast24h > 0 ? 'critical' : 'neutral'}
        />
        <StatusCard
          label="Stale checkouts"
          value={summary.counts.staleCheckoutPayments}
          helper={`Checkout records older than ${summary.windows.staleCheckoutMinutes} minutes without final paid status.`}
          tone={summary.counts.staleCheckoutPayments > 0 ? 'warning' : 'neutral'}
        />
        <StatusCard
          label="Unprocessed webhooks"
          value={summary.counts.unprocessedWebhooksOlderThan5m}
          helper="Webhook rows stuck in RECEIVED/PROCESSING for more than 5 minutes."
          tone={
            summary.counts.unprocessedWebhooksOlderThan5m > 0
              ? 'warning'
              : 'neutral'
          }
        />
        <StatusCard
          label="Mismatch failures"
          value={summary.counts.mismatchWebhookFailuresLast24h}
          helper="Amount/currency mismatch webhook failures in the last 24 hours."
          tone={
            summary.counts.mismatchWebhookFailuresLast24h > 0
              ? 'critical'
              : 'neutral'
          }
        />
        <StatusCard
          label="Refunded payments"
          value={summary.counts.refundedPaymentsLast30d}
          helper={`Refunded payments in the last ${summary.windows.refundLookbackDays} days.`}
          tone={summary.counts.refundedPaymentsLast30d > 0 ? 'warning' : 'neutral'}
        />
        <StatusCard
          label="Recent issues"
          value={summary.recentIssues.length}
          helper="Payment/webhook records that need operational review."
          tone={summary.recentIssues.length > 0 ? 'warning' : 'neutral'}
        />
      </div>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
        <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
          Launch QA checklist
        </p>
        <h2 className="mt-2 text-lg font-semibold text-[#4A4036]">
          Before accepting public self-pay bookings
        </h2>

        <div className="mt-4 grid gap-3 text-sm text-[#6B5F53] md:grid-cols-2">
          <p>✅ Railway has live Razorpay env vars only.</p>
          <p>✅ Real appointment amount is restored after ₹1 test.</p>
          <p>✅ Razorpay webhook deliveries return HTTP 200.</p>
          <p>✅ Supabase Payment rows become SUCCEEDED after payment.</p>
          <p>✅ Appointment.paymentStatus becomes PAID.</p>
          <p>✅ Provider ledger and CSV export show the payment.</p>
          <p>✅ Razorpay settlement amount matches payment minus fees/GST.</p>
          <p>✅ QA page shows no critical webhook/payment issues.</p>
        </div>
      </section>

      {loading ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">Loading payment QA summary...</p>
        </section>
      ) : summary.recentIssues.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[#4A4036]">
            No payment issues found
          </h2>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Recent payment and webhook records do not show operational problems.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {summary.recentIssues.map((issue) => (
            <IssueCard key={issue.id} issue={issue} />
          ))}
        </div>
      )}
    </div>
  );
}