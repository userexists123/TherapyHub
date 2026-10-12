'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, apiFetchBlob, ApiError } from '@/lib/api';
import { formatLocalDateTime } from '@/lib/date-time';
import { getErrorMessage } from '@/lib/error-messages';
import type {
  CentralPaymentLedgerEntry,
  CentralPaymentLedgerResponse,
  PaymentRecordStatus,
} from '@/types/payment';

const PAYMENT_STATUSES: PaymentRecordStatus[] = [
  'REQUIRES_CHECKOUT',
  'CHECKOUT_CREATED',
  'AUTHORIZED',
  'CAPTURED',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'REFUNDED',
];

function formatAmountMinor(amountMinor: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amountMinor / 100);
  } catch {
    return `${currency} ${(amountMinor / 100).toFixed(2)}`;
  }
}

function getPaymentStatusLabel(status: PaymentRecordStatus) {
  switch (status) {
    case 'REQUIRES_CHECKOUT':
      return 'Requires checkout';
    case 'CHECKOUT_CREATED':
      return 'Checkout created';
    case 'AUTHORIZED':
      return 'Authorized';
    case 'CAPTURED':
      return 'Captured';
    case 'SUCCEEDED':
      return 'Succeeded';
    case 'FAILED':
      return 'Failed';
    case 'CANCELLED':
      return 'Cancelled';
    case 'REFUNDED':
      return 'Refunded';
    default:
      return status;
  }
}

function getPaymentStatusClasses(status: PaymentRecordStatus) {
  switch (status) {
    case 'SUCCEEDED':
    case 'CAPTURED':
      return 'bg-[#ECF8EE] text-[#346043]';
    case 'FAILED':
    case 'CANCELLED':
      return 'bg-[#FBECEC] text-[#9B4B4B]';
    case 'REFUNDED':
      return 'bg-[#EEF5FB] text-[#315E7C]';
    case 'AUTHORIZED':
    case 'CHECKOUT_CREATED':
    case 'REQUIRES_CHECKOUT':
      return 'bg-[#FFF4D8] text-[#806020]';
    default:
      return 'bg-[#F3EEE7] text-[#6B5F53]';
  }
}

function copyToClipboard(value: string | null) {
  if (!value || typeof navigator === 'undefined') {
    return;
  }

  void navigator.clipboard?.writeText(value);
}

function getDownloadFileName() {
  const today = new Date().toISOString().slice(0, 10);
  return `therapyhub-payments-${today}.csv`;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function SummaryCard({
  label,
  value,
  helper,
}: {
  label: string;
  value: string;
  helper: string;
}) {
  return (
    <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
      <p className="text-sm text-[#7B6F63]">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-[#4A4036]">{value}</p>
      <p className="mt-2 text-xs leading-5 text-[#8A7C70]">{helper}</p>
    </section>
  );
}

function OpsCard({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <section className="rounded-2xl border border-[#E5DDD2] bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-[#4A4036]">{title}</h3>
      <p className="mt-2 text-xs leading-5 text-[#7B6F63]">{body}</p>
    </section>
  );
}

function PaymentLedgerCard({ payment }: { payment: CentralPaymentLedgerEntry }) {
  const memberName = payment.memberName?.trim() || payment.memberEmail || 'Member';
  const therapistName = payment.therapistName?.trim() || 'Therapist';

  return (
    <article className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${getPaymentStatusClasses(
                payment.paymentStatus
              )}`}
            >
              {getPaymentStatusLabel(payment.paymentStatus)}
            </span>

            <span className="rounded-full bg-[#F6F1E8] px-3 py-1 text-xs text-[#6B5F53]">
              Invoice {payment.invoiceStatus}
            </span>

            <span className="rounded-full bg-white px-3 py-1 text-xs text-[#8A7C70]">
              Central Razorpay account
            </span>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-[#4A4036]">
              {formatAmountMinor(payment.amountMinor, payment.currency)}
            </h2>
            <p className="mt-1 text-sm text-[#7B6F63]">
              {memberName} with {therapistName}
            </p>
            <p className="mt-1 text-xs text-[#8A7C70]">
              Appointment: {formatLocalDateTime(payment.startsAt)} -{' '}
              {formatLocalDateTime(payment.endsAt)}
            </p>
          </div>

          {payment.failureMessage ? (
            <section className="rounded-xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B]">
              <p className="font-medium">Failure reason</p>
              <p className="mt-1">{payment.failureMessage}</p>
              {payment.failureCode ? (
                <p className="mt-1 text-xs">Code: {payment.failureCode}</p>
              ) : null}
            </section>
          ) : null}
        </div>

        <div className="grid gap-3 text-sm text-[#6B5F53] sm:grid-cols-2 xl:min-w-[34rem]">
          <div className="rounded-xl border border-[#E5DDD2] bg-white p-3">
            <p className="text-xs uppercase tracking-[0.16em] text-[#9A8C7D]">
              Invoice
            </p>
            <p className="mt-1 font-medium text-[#4A4036]">
              {payment.invoiceNumber}
            </p>
            <p className="mt-1 text-xs">
              Paid:{' '}
              {formatAmountMinor(payment.invoiceAmountPaidMinor, payment.currency)}
            </p>
          </div>

          <div className="rounded-xl border border-[#E5DDD2] bg-white p-3">
            <p className="text-xs uppercase tracking-[0.16em] text-[#9A8C7D]">
              Payment created
            </p>
            <p className="mt-1 font-medium text-[#4A4036]">
              {formatLocalDateTime(payment.paymentCreatedAt)}
            </p>
            {payment.paidAt ? (
              <p className="mt-1 text-xs">
                Paid: {formatLocalDateTime(payment.paidAt)}
              </p>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => copyToClipboard(payment.razorpayOrderId)}
            className="rounded-xl border border-[#E5DDD2] bg-white p-3 text-left transition hover:bg-[#F6F1E8]"
          >
            <p className="text-xs uppercase tracking-[0.16em] text-[#9A8C7D]">
              Razorpay order
            </p>
            <p className="mt-1 break-all font-mono text-xs text-[#4A4036]">
              {payment.razorpayOrderId ?? 'Not created'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => copyToClipboard(payment.razorpayPaymentId)}
            className="rounded-xl border border-[#E5DDD2] bg-white p-3 text-left transition hover:bg-[#F6F1E8]"
          >
            <p className="text-xs uppercase tracking-[0.16em] text-[#9A8C7D]">
              Razorpay payment
            </p>
            <p className="mt-1 break-all font-mono text-xs text-[#4A4036]">
              {payment.razorpayPaymentId ?? 'Waiting for webhook'}
            </p>
          </button>

          <div className="rounded-xl border border-[#E5DDD2] bg-white p-3 sm:col-span-2">
            <p className="text-xs uppercase tracking-[0.16em] text-[#9A8C7D]">
              Latest transaction
            </p>
            <p className="mt-1 text-sm font-medium text-[#4A4036]">
              {payment.latestTransactionType ?? 'No transaction yet'}
              {payment.latestTransactionStatus
                ? ` · ${payment.latestTransactionStatus}`
                : ''}
            </p>
            {payment.latestTransactionProcessedAt ? (
              <p className="mt-1 text-xs">
                {formatLocalDateTime(payment.latestTransactionProcessedAt)}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}

export default function PaymentsPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [rows, setRows] = useState<CentralPaymentLedgerEntry[]>([]);
  const [summary, setSummary] = useState<CentralPaymentLedgerResponse['data']['summary']>({
    totalCount: 0,
    totalAmountMinor: 0,
    paidAmountMinor: 0,
    pendingAmountMinor: 0,
    failedAmountMinor: 0,
    refundedAmountMinor: 0,
  });
  const [status, setStatus] = useState<PaymentRecordStatus | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const query = useMemo(() => {
    const params = new URLSearchParams();
    params.set('limit', '100');

    if (status) {
      params.set('status', status);
    }

    if (from) {
      params.set('from', new Date(`${from}T00:00:00.000`).toISOString());
    }

    if (to) {
      params.set('to', new Date(`${to}T23:59:59.999`).toISOString());
    }

    return params.toString();
  }, [from, status, to]);

  const exportQuery = useMemo(() => {
    const params = new URLSearchParams(query);
    params.delete('offset');
    params.set('limit', '5000');
    return params.toString();
  }, [query]);

  const loadLedger = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError('');

      const data = await apiFetch<CentralPaymentLedgerResponse>(
        `/payments/provider/ledger?${query}`
      );

      setRows(data.data.rows);
      setSummary(data.data.summary);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to load central payment ledger.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [query]);

  async function exportLedger() {
    try {
      setExporting(true);
      setError('');
      setSuccess('');

      const blob = await apiFetchBlob(
        `/payments/provider/ledger/export.csv?${exportQuery}`
      );

      downloadBlob(blob, getDownloadFileName());
      setSuccess('Payment ledger CSV exported.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to export central payment ledger.');
      }
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    void loadLedger(false);
  }, [loadLedger]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
            Central Razorpay ledger
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-[#4A4036]">
            Payments
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#7B6F63]">
            Track real central-account Razorpay payments, invoices, appointment
            linkage, payment IDs, failures, refunds, latest reconciliation
            transactions, and export records for manual accounting.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="text-sm text-[#4A4036]">
            Status
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as PaymentRecordStatus | '')
              }
              className="mt-1 block w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036] sm:w-56"
            >
              <option value="">All payments</option>
              {PAYMENT_STATUSES.map((paymentStatus) => (
                <option key={paymentStatus} value={paymentStatus}>
                  {getPaymentStatusLabel(paymentStatus)}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm text-[#4A4036]">
            From
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="mt-1 block w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036] sm:w-40"
            />
          </label>

          <label className="text-sm text-[#4A4036]">
            To
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="mt-1 block w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036] sm:w-40"
            />
          </label>

          <button
            type="button"
            onClick={() => void loadLedger(true)}
            disabled={refreshing}
            className="mt-auto rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>

          <button
            type="button"
            onClick={() => void exportLedger()}
            disabled={exporting}
            className="mt-auto rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3C342D] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>

      {error ? (
        <section className="rounded-2xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B] shadow-sm">
          {error}
        </section>
      ) : null}

      {success ? (
        <section className="rounded-2xl border border-[#CFE8D6] bg-[#ECF8EE] px-4 py-3 text-sm text-[#346043] shadow-sm">
          {success}
        </section>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Total payments"
          value={String(summary.totalCount)}
          helper="All central-account payment records for this provider context."
        />
        <SummaryCard
          label="Paid"
          value={formatAmountMinor(summary.paidAmountMinor, 'INR')}
          helper="Succeeded or captured payments confirmed by reconciliation."
        />
        <SummaryCard
          label="Pending"
          value={formatAmountMinor(summary.pendingAmountMinor, 'INR')}
          helper="Checkout created, requires checkout, or authorized but not finalized."
        />
        <SummaryCard
          label="Failed / refunded"
          value={formatAmountMinor(
            summary.failedAmountMinor + summary.refundedAmountMinor,
            'INR'
          )}
          helper="Payments requiring operational review or refund tracking."
        />
      </div>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
              Operations playbook
            </p>
            <h2 className="mt-2 text-lg font-semibold text-[#4A4036]">
              Central-account payment handling
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-[#7B6F63]">
              Use this ledger as the source for support, reconciliation, refunds,
              and manual provider payouts until automated provider payouts are
              introduced later.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <OpsCard
            title="Failed payment"
            body="Ask the member to retry from the dashboard. Check failureMessage and Razorpay payment ID before escalating."
          />
          <OpsCard
            title="Refund requested"
            body="Refund from Razorpay Dashboard first. After the refund webhook arrives, this ledger should show Refunded."
          />
          <OpsCard
            title="Provider payout"
            body="Export CSV, filter Succeeded payments, subtract your commission, and manually pay providers from the central account."
          />
          <OpsCard
            title="Accounting close"
            body="Export monthly CSV and compare Payment IDs with Razorpay settlements, fees, tax, and bank credits."
          />
        </div>
      </section>

      {loading ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">Loading payment ledger...</p>
        </section>
      ) : rows.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[#4A4036]">
            No payments found
          </h2>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Central Razorpay payment records will appear here after members start
            self-pay checkout.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {rows.map((payment) => (
            <PaymentLedgerCard key={payment.paymentId} payment={payment} />
          ))}
        </div>
      )}
    </div>
  );
}