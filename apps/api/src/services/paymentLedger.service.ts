import { isPaymentRecordStatus, type PaymentRecordStatus } from '../types/payment';
import type { ActiveOrgContext } from '../utils/orgContext';
import {
  listCentralPaymentLedgerForProviderOrg,
  type CentralPaymentLedgerFilters,
  type CentralPaymentLedgerResult,
  type CentralPaymentLedgerRow,
} from '../models/paymentLedger.model';

export type ListProviderPaymentLedgerInput = {
  activeContext: ActiveOrgContext;
  status?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
};

export type ExportProviderPaymentLedgerInput = Omit<
  ListProviderPaymentLedgerInput,
  'limit' | 'offset'
> & {
  limit?: number;
};

export type ProviderPaymentLedgerExport = {
  csv: string;
  fileName: string;
  rowCount: number;
};

const DEFAULT_LEDGER_LIMIT = 50;
const MAX_LEDGER_LIMIT = 100;
const DEFAULT_LEDGER_EXPORT_LIMIT = 1000;
const MAX_LEDGER_EXPORT_LIMIT = 5000;

function assertProviderPaymentLedgerAccess(activeContext: ActiveOrgContext) {
  const isProviderContext =
    activeContext.kind === 'provider_org' || activeContext.kind === 'solo_provider';
  const isOrgAdmin = activeContext.roles.includes('OrgAdmin');

  if (!isProviderContext || !isOrgAdmin) {
    throw new Error('PROVIDER_PAYMENT_LEDGER_CONTEXT_REQUIRED');
  }
}

function parseOptionalDate(value: string | undefined, code: string): Date | undefined {
  if (!value) {
    return undefined;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(code);
  }

  return date;
}

function parseLimit(value: number | undefined, defaultLimit: number, maxLimit: number) {
  if (value === undefined || value === null) {
    return defaultLimit;
  }

  if (!Number.isInteger(value) || value < 1 || value > maxLimit) {
    throw new Error('PAYMENT_LEDGER_LIMIT_INVALID');
  }

  return value;
}

function parseOffset(value: number | undefined) {
  if (value === undefined || value === null) {
    return 0;
  }

  if (!Number.isInteger(value) || value < 0) {
    throw new Error('PAYMENT_LEDGER_OFFSET_INVALID');
  }

  return value;
}

function parseStatus(value: string | undefined): PaymentRecordStatus | undefined {
  if (!value) {
    return undefined;
  }

  if (!isPaymentRecordStatus(value)) {
    throw new Error('PAYMENT_LEDGER_STATUS_INVALID');
  }

  return value;
}

function buildLedgerFilters(input: {
  status?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
  defaultLimit: number;
  maxLimit: number;
}): CentralPaymentLedgerFilters {
  const filters: CentralPaymentLedgerFilters = {
    status: parseStatus(input.status),
    from: parseOptionalDate(input.from, 'PAYMENT_LEDGER_FROM_INVALID'),
    to: parseOptionalDate(input.to, 'PAYMENT_LEDGER_TO_INVALID'),
    limit: parseLimit(input.limit, input.defaultLimit, input.maxLimit),
    offset: parseOffset(input.offset),
  };

  if (filters.from && filters.to && filters.to < filters.from) {
    throw new Error('PAYMENT_LEDGER_DATE_RANGE_INVALID');
  }

  return filters;
}

function formatIso(value: Date | string | null | undefined) {
  if (!value) {
    return '';
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toISOString();
}

function formatAmountMajor(amountMinor: number) {
  return (amountMinor / 100).toFixed(2);
}

function escapeCsvCell(value: string | number | null | undefined) {
  if (value === null || value === undefined) {
    return '';
  }

  const text = String(value);

  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function toCsvLine(values: Array<string | number | null | undefined>) {
  return values.map(escapeCsvCell).join(',');
}

function getExportRows(rows: CentralPaymentLedgerRow[]) {
  return rows.map((row) =>
    toCsvLine([
      row.paymentId,
      row.paymentStatus,
      row.amountMinor,
      formatAmountMajor(row.amountMinor),
      row.currency,
      row.invoiceId,
      row.invoiceNumber,
      row.invoiceStatus,
      row.invoiceAmountPaidMinor,
      formatAmountMajor(row.invoiceAmountPaidMinor),
      row.appointmentId,
      row.appointmentStatus,
      row.appointmentPaymentStatus,
      row.bookingFundingType,
      formatIso(row.startsAt),
      formatIso(row.endsAt),
      row.sessionMode,
      row.therapistId,
      row.therapistName,
      row.memberName,
      row.memberEmail,
      row.provider,
      row.razorpayOrderId,
      row.razorpayPaymentId,
      row.failureCode,
      row.failureMessage,
      row.latestTransactionType,
      row.latestTransactionStatus,
      formatIso(row.latestTransactionProcessedAt),
      row.latestTransactionFailureCode,
      row.latestTransactionFailureMessage,
      formatIso(row.paidAt),
      formatIso(row.failedAt),
      formatIso(row.refundedAt),
      formatIso(row.paymentCreatedAt),
      formatIso(row.paymentUpdatedAt),
    ])
  );
}

function buildCsv(rows: CentralPaymentLedgerRow[]) {
  const header = toCsvLine([
    'payment_id',
    'payment_status',
    'amount_minor',
    'amount',
    'currency',
    'invoice_id',
    'invoice_number',
    'invoice_status',
    'invoice_amount_paid_minor',
    'invoice_amount_paid',
    'appointment_id',
    'appointment_status',
    'appointment_payment_status',
    'booking_funding_type',
    'appointment_starts_at',
    'appointment_ends_at',
    'session_mode',
    'therapist_id',
    'therapist_name',
    'member_name',
    'member_email',
    'provider',
    'razorpay_order_id',
    'razorpay_payment_id',
    'failure_code',
    'failure_message',
    'latest_transaction_type',
    'latest_transaction_status',
    'latest_transaction_processed_at',
    'latest_transaction_failure_code',
    'latest_transaction_failure_message',
    'paid_at',
    'failed_at',
    'refunded_at',
    'payment_created_at',
    'payment_updated_at',
  ]);

  return [header, ...getExportRows(rows)].join('\n');
}

function buildExportFileName(activeContext: ActiveOrgContext) {
  const today = new Date().toISOString().slice(0, 10);
  return `therapyhub-payments-${activeContext.orgId}-${today}.csv`;
}

export async function listProviderCentralPaymentLedger(
  input: ListProviderPaymentLedgerInput
): Promise<CentralPaymentLedgerResult> {
  assertProviderPaymentLedgerAccess(input.activeContext);

  const filters = buildLedgerFilters({
    status: input.status,
    from: input.from,
    to: input.to,
    limit: input.limit,
    offset: input.offset,
    defaultLimit: DEFAULT_LEDGER_LIMIT,
    maxLimit: MAX_LEDGER_LIMIT,
  });

  return listCentralPaymentLedgerForProviderOrg(input.activeContext.orgId, filters);
}

export async function exportProviderCentralPaymentLedgerCsv(
  input: ExportProviderPaymentLedgerInput
): Promise<ProviderPaymentLedgerExport> {
  assertProviderPaymentLedgerAccess(input.activeContext);

  const filters = buildLedgerFilters({
    status: input.status,
    from: input.from,
    to: input.to,
    limit: input.limit,
    offset: 0,
    defaultLimit: DEFAULT_LEDGER_EXPORT_LIMIT,
    maxLimit: MAX_LEDGER_EXPORT_LIMIT,
  });

  const result = await listCentralPaymentLedgerForProviderOrg(
    input.activeContext.orgId,
    filters
  );

  return {
    csv: buildCsv(result.rows),
    fileName: buildExportFileName(input.activeContext),
    rowCount: result.rows.length,
  };
}