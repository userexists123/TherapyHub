import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import type {
  InvoiceStatus,
  PaymentGatewayProvider,
  PaymentRecordStatus,
  TransactionStatus,
  TransactionType,
} from '../types/payment';
import type {
  AppointmentStatus,
  BookingFundingType,
  PaymentStatus,
  SessionMode,
} from '../types/booking';

export type CentralPaymentLedgerFilters = {
  status?: PaymentRecordStatus;
  from?: Date;
  to?: Date;
  limit: number;
  offset: number;
};

export type CentralPaymentLedgerRow = {
  paymentId: string;
  invoiceId: string;
  appointmentId: string;
  providerOrgId: string;
  recipientUserId: string;
  recipientMembershipId: string;
  provider: PaymentGatewayProvider;
  paymentStatus: PaymentRecordStatus;
  amountMinor: number;
  currency: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  checkoutExpiresAt: Date | null;
  authorizedAt: Date | null;
  capturedAt: Date | null;
  paidAt: Date | null;
  failedAt: Date | null;
  cancelledAt: Date | null;
  refundedAt: Date | null;
  failureCode: string | null;
  failureMessage: string | null;
  paymentCreatedAt: Date;
  paymentUpdatedAt: Date;

  invoiceNumber: string;
  invoiceStatus: InvoiceStatus;
  invoiceTotalAmountMinor: number;
  invoiceAmountPaidMinor: number;
  invoicePaidAt: Date | null;

  appointmentStatus: AppointmentStatus;
  appointmentPaymentStatus: PaymentStatus;
  bookingFundingType: BookingFundingType;
  startsAt: Date;
  endsAt: Date;
  sessionMode: SessionMode;
  paymentRequiredAt: Date | null;
  paymentCompletedAt: Date | null;
  paymentFailedAt: Date | null;

  therapistId: string;
  therapistName: string | null;

  memberEmail: string | null;
  memberName: string | null;

  latestTransactionId: string | null;
  latestTransactionType: TransactionType | null;
  latestTransactionStatus: TransactionStatus | null;
  latestTransactionProcessedAt: Date | null;
  latestTransactionFailureCode: string | null;
  latestTransactionFailureMessage: string | null;
};

export type CentralPaymentLedgerSummary = {
  totalCount: number;
  totalAmountMinor: number;
  paidAmountMinor: number;
  pendingAmountMinor: number;
  failedAmountMinor: number;
  refundedAmountMinor: number;
};

export type CentralPaymentLedgerResult = {
  rows: CentralPaymentLedgerRow[];
  summary: CentralPaymentLedgerSummary;
};

type LatestTransactionRow = {
  paymentId: string;
  latestTransactionId: string | null;
  latestTransactionType: TransactionType | null;
  latestTransactionStatus: TransactionStatus | null;
  latestTransactionProcessedAt: Date | null;
  latestTransactionFailureCode: string | null;
  latestTransactionFailureMessage: string | null;
};

type LedgerAmountRow = {
  status: PaymentRecordStatus;
  amountMinor: string | number | null;
};

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function applyLedgerFilters(
  query: Knex.QueryBuilder,
  providerOrgId: string,
  filters: CentralPaymentLedgerFilters
) {
  query.where('payment.providerOrgId', providerOrgId);

  if (filters.status) {
    query.andWhere('payment.status', filters.status);
  }

  if (filters.from) {
    query.andWhere('payment.createdAt', '>=', filters.from);
  }

  if (filters.to) {
    query.andWhere('payment.createdAt', '<=', filters.to);
  }
}

async function listLatestTransactionsForPayments(
  paymentIds: string[],
  trx?: Knex.Transaction
): Promise<Map<string, LatestTransactionRow>> {
  if (paymentIds.length === 0) {
    return new Map<string, LatestTransactionRow>();
  }

  const db = getExecutor(trx);

  const rows = (await db('Transaction')
    .distinctOn('paymentId')
    .whereIn('paymentId', paymentIds)
    .orderBy('paymentId')
    .orderBy('createdAt', 'desc')
    .orderBy('id', 'desc')
    .select(
      'paymentId',
      'id as latestTransactionId',
      'type as latestTransactionType',
      'status as latestTransactionStatus',
      'processedAt as latestTransactionProcessedAt',
      'failureCode as latestTransactionFailureCode',
      'failureMessage as latestTransactionFailureMessage'
    )) as LatestTransactionRow[];

  return new Map(rows.map((row) => [row.paymentId, row]));
}

export async function listCentralPaymentLedgerForProviderOrg(
  providerOrgId: string,
  filters: CentralPaymentLedgerFilters,
  trx?: Knex.Transaction
): Promise<CentralPaymentLedgerResult> {
  const db = getExecutor(trx);

  const baseQuery = db('Payment as payment')
    .join('Invoice as invoice', 'invoice.id', 'payment.invoiceId')
    .join('Appointment as appointment', 'appointment.id', 'payment.appointmentId')
    .leftJoin('Therapist as therapist', 'therapist.id', 'appointment.therapistId')
    .leftJoin('User as memberUser', 'memberUser.id', 'payment.recipientUserId');

  applyLedgerFilters(baseQuery, providerOrgId, filters);

  const rows = (await baseQuery
    .clone()
    .select(
      'payment.id as paymentId',
      'payment.invoiceId',
      'payment.appointmentId',
      'payment.providerOrgId',
      'payment.recipientUserId',
      'payment.recipientMembershipId',
      'payment.provider',
      'payment.status as paymentStatus',
      'payment.amountMinor',
      'payment.currency',
      'payment.razorpayOrderId',
      'payment.razorpayPaymentId',
      'payment.checkoutExpiresAt',
      'payment.authorizedAt',
      'payment.capturedAt',
      'payment.paidAt',
      'payment.failedAt',
      'payment.cancelledAt',
      'payment.refundedAt',
      'payment.failureCode',
      'payment.failureMessage',
      'payment.createdAt as paymentCreatedAt',
      'payment.updatedAt as paymentUpdatedAt',

      'invoice.invoiceNumber',
      'invoice.status as invoiceStatus',
      'invoice.totalAmountMinor as invoiceTotalAmountMinor',
      'invoice.amountPaidMinor as invoiceAmountPaidMinor',
      'invoice.paidAt as invoicePaidAt',

      'appointment.status as appointmentStatus',
      'appointment.paymentStatus as appointmentPaymentStatus',
      'appointment.bookingFundingType',
      'appointment.startsAt',
      'appointment.endsAt',
      'appointment.sessionMode',
      'appointment.paymentRequiredAt',
      'appointment.paymentCompletedAt',
      'appointment.paymentFailedAt',

      'therapist.id as therapistId',
      'therapist.fullName as therapistName',

      'memberUser.email as memberEmail',
      'memberUser.fullName as memberName'
    )
    .orderBy('payment.createdAt', 'desc')
    .orderBy('payment.id', 'desc')
    .limit(filters.limit)
    .offset(filters.offset)) as Omit<
    CentralPaymentLedgerRow,
    | 'latestTransactionId'
    | 'latestTransactionType'
    | 'latestTransactionStatus'
    | 'latestTransactionProcessedAt'
    | 'latestTransactionFailureCode'
    | 'latestTransactionFailureMessage'
  >[];

  const latestTransactions = await listLatestTransactionsForPayments(
    rows.map((row) => row.paymentId),
    trx
  );

  const hydratedRows: CentralPaymentLedgerRow[] = rows.map((row) => {
    const latestTransaction = latestTransactions.get(row.paymentId);

    return {
      ...row,
      latestTransactionId: latestTransaction?.latestTransactionId ?? null,
      latestTransactionType: latestTransaction?.latestTransactionType ?? null,
      latestTransactionStatus: latestTransaction?.latestTransactionStatus ?? null,
      latestTransactionProcessedAt:
        latestTransaction?.latestTransactionProcessedAt ?? null,
      latestTransactionFailureCode:
        latestTransaction?.latestTransactionFailureCode ?? null,
      latestTransactionFailureMessage:
        latestTransaction?.latestTransactionFailureMessage ?? null,
    };
  });

  const countRow = await baseQuery
    .clone()
    .clearSelect()
    .clearOrder()
    .count<{ count: string }>({ count: '*' })
    .first();

  const amountRows = (await baseQuery
    .clone()
    .clearSelect()
    .clearOrder()
    .select('payment.status as status')
    .sum({ amountMinor: 'payment.amountMinor' })
    .groupBy('payment.status')) as LedgerAmountRow[];

  const summary: CentralPaymentLedgerSummary = {
    totalCount: Number(countRow?.count ?? 0),
    totalAmountMinor: 0,
    paidAmountMinor: 0,
    pendingAmountMinor: 0,
    failedAmountMinor: 0,
    refundedAmountMinor: 0,
  };

  for (const amountRow of amountRows) {
    const amount = Number(amountRow.amountMinor ?? 0);
    const status = amountRow.status;

    summary.totalAmountMinor += amount;

    if (status === 'SUCCEEDED' || status === 'CAPTURED') {
      summary.paidAmountMinor += amount;
    } else if (
      status === 'REQUIRES_CHECKOUT' ||
      status === 'CHECKOUT_CREATED' ||
      status === 'AUTHORIZED'
    ) {
      summary.pendingAmountMinor += amount;
    } else if (status === 'FAILED' || status === 'CANCELLED') {
      summary.failedAmountMinor += amount;
    } else if (status === 'REFUNDED') {
      summary.refundedAmountMinor += amount;
    }
  }

  return {
    rows: hydratedRows,
    summary,
  };
}