import { isPaymentRecordStatus, type PaymentRecordStatus } from '../types/payment';
import type { ActiveOrgContext } from '../utils/orgContext';
import {
  listCentralPaymentLedgerForProviderOrg,
  type CentralPaymentLedgerFilters,
  type CentralPaymentLedgerResult,
} from '../models/paymentLedger.model';

export type ListProviderPaymentLedgerInput = {
  activeContext: ActiveOrgContext;
  status?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
};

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

function parseLimit(value: number | undefined) {
  if (value === undefined || value === null) {
    return 50;
  }

  if (!Number.isInteger(value) || value < 1 || value > 100) {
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

export async function listProviderCentralPaymentLedger(
  input: ListProviderPaymentLedgerInput
): Promise<CentralPaymentLedgerResult> {
  assertProviderPaymentLedgerAccess(input.activeContext);

  const filters: CentralPaymentLedgerFilters = {
    status: parseStatus(input.status),
    from: parseOptionalDate(input.from, 'PAYMENT_LEDGER_FROM_INVALID'),
    to: parseOptionalDate(input.to, 'PAYMENT_LEDGER_TO_INVALID'),
    limit: parseLimit(input.limit),
    offset: parseOffset(input.offset),
  };

  if (filters.from && filters.to && filters.to < filters.from) {
    throw new Error('PAYMENT_LEDGER_DATE_RANGE_INVALID');
  }

  return listCentralPaymentLedgerForProviderOrg(input.activeContext.orgId, filters);
}