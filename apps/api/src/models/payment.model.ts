import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import type {
  InvoiceStatus,
  InvoiceType,
  PaymentGatewayProvider,
  PaymentRecordStatus,
  TransactionStatus,
  TransactionType,
  WebhookEventStatus,
} from '../types/payment';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  providerOrgId: string;
  appointmentId: string | null;
  customerUserId: string | null;
  customerMembershipId: string | null;
  customerOrgId: string | null;
  sponsorOrgId: string | null;
  type: InvoiceType;
  status: InvoiceStatus;
  currency: string;
  subtotalAmountMinor: number;
  discountAmountMinor: number;
  taxAmountMinor: number;
  totalAmountMinor: number;
  amountPaidMinor: number;
  dueAt: Date | null;
  paidAt: Date | null;
  voidedAt: Date | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface Payment {
  id: string;
  invoiceId: string;
  appointmentId: string;
  providerOrgId: string;
  recipientUserId: string;
  recipientMembershipId: string;
  provider: PaymentGatewayProvider;
  status: PaymentRecordStatus;
  amountMinor: number;
  currency: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpaySignature: string | null;
  checkoutUrl: string | null;
  checkoutExpiresAt: Date | null;
  authorizedAt: Date | null;
  capturedAt: Date | null;
  paidAt: Date | null;
  failedAt: Date | null;
  cancelledAt: Date | null;
  refundedAt: Date | null;
  failureCode: string | null;
  failureMessage: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentTransaction {
  id: string;
  paymentId: string;
  invoiceId: string;
  appointmentId: string;
  provider: PaymentGatewayProvider;
  type: TransactionType;
  status: TransactionStatus;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpayRefundId: string | null;
  providerTransactionId: string | null;
  amountMinor: number;
  currency: string;
  processedAt: Date | null;
  failureCode: string | null;
  failureMessage: string | null;
  rawPayload: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface WebhookEvent {
  id: string;
  provider: PaymentGatewayProvider;
  eventId: string | null;
  eventType: string;
  status: WebhookEventStatus;
  signatureHeader: string | null;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpayRefundId: string | null;
  payload: Record<string, unknown>;
  receivedAt: Date;
  processedAt: Date | null;
  processingError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CreateInvoiceInput = Invoice;
export type CreatePaymentInput = Payment;
export type CreatePaymentTransactionInput = PaymentTransaction;
export type CreateWebhookEventInput = WebhookEvent;

export type InvoicePatch = Partial<
  Pick<
    Invoice,
    | 'status'
    | 'amountPaidMinor'
    | 'dueAt'
    | 'paidAt'
    | 'voidedAt'
    | 'metadata'
  >
>;

export type PaymentPatch = Partial<
  Pick<
    Payment,
    | 'status'
    | 'razorpayOrderId'
    | 'razorpayPaymentId'
    | 'razorpaySignature'
    | 'checkoutUrl'
    | 'checkoutExpiresAt'
    | 'authorizedAt'
    | 'capturedAt'
    | 'paidAt'
    | 'failedAt'
    | 'cancelledAt'
    | 'refundedAt'
    | 'failureCode'
    | 'failureMessage'
    | 'metadata'
  >
>;

export type WebhookEventPatch = Partial<
  Pick<WebhookEvent, 'status' | 'processedAt' | 'processingError'>
>;

export type PaymentWithInvoice = Payment & {
  invoiceNumber: string;
  invoiceStatus: InvoiceStatus;
  invoiceTotalAmountMinor: number;
  invoiceAmountPaidMinor: number;
  invoicePaidAt: Date | null;
};

export type AppointmentPaymentSummary = {
  appointmentId: string;
  invoice: Invoice | null;
  payment: Payment | null;
  latestTransaction: PaymentTransaction | null;
};

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createInvoice(
  input: CreateInvoiceInput,
  trx?: Knex.Transaction
): Promise<Invoice> {
  const db = getExecutor(trx);

  const [invoice] = await db<Invoice>('Invoice').insert(input).returning('*');
  return invoice;
}

export async function getInvoiceById(
  invoiceId: string,
  trx?: Knex.Transaction
): Promise<Invoice | null> {
  const db = getExecutor(trx);

  return (await db<Invoice>('Invoice').where({ id: invoiceId }).first()) ?? null;
}

export async function getInvoiceByIdForUpdate(
  invoiceId: string,
  trx: Knex.Transaction
): Promise<Invoice | null> {
  return (
    (await trx<Invoice>('Invoice').where({ id: invoiceId }).forUpdate().first()) ??
    null
  );
}

export async function getInvoiceByAppointmentId(
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<Invoice | null> {
  const db = getExecutor(trx);

  return (
    (await db<Invoice>('Invoice').where({ appointmentId }).first()) ?? null
  );
}

export async function getInvoiceByAppointmentIdForUpdate(
  appointmentId: string,
  trx: Knex.Transaction
): Promise<Invoice | null> {
  return (
    (await trx<Invoice>('Invoice')
      .where({ appointmentId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function updateInvoice(
  invoiceId: string,
  patch: InvoicePatch,
  trx?: Knex.Transaction
): Promise<Invoice | null> {
  const db = getExecutor(trx);

  await db<Invoice>('Invoice')
    .where({ id: invoiceId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getInvoiceById(invoiceId, trx);
}

export async function createPayment(
  input: CreatePaymentInput,
  trx?: Knex.Transaction
): Promise<Payment> {
  const db = getExecutor(trx);

  const [payment] = await db<Payment>('Payment').insert(input).returning('*');
  return payment;
}

export async function getPaymentById(
  paymentId: string,
  trx?: Knex.Transaction
): Promise<Payment | null> {
  const db = getExecutor(trx);

  return (await db<Payment>('Payment').where({ id: paymentId }).first()) ?? null;
}

export async function getPaymentByIdForUpdate(
  paymentId: string,
  trx: Knex.Transaction
): Promise<Payment | null> {
  return (
    (await trx<Payment>('Payment').where({ id: paymentId }).forUpdate().first()) ??
    null
  );
}

export async function getPaymentByAppointmentId(
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<Payment | null> {
  const db = getExecutor(trx);

  return (
    (await db<Payment>('Payment').where({ appointmentId }).first()) ?? null
  );
}

export async function getPaymentByAppointmentIdForUpdate(
  appointmentId: string,
  trx: Knex.Transaction
): Promise<Payment | null> {
  return (
    (await trx<Payment>('Payment')
      .where({ appointmentId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function getPaymentByRazorpayOrderId(
  razorpayOrderId: string,
  trx?: Knex.Transaction
): Promise<Payment | null> {
  const db = getExecutor(trx);

  return (
    (await db<Payment>('Payment').where({ razorpayOrderId }).first()) ?? null
  );
}

export async function getPaymentByRazorpayOrderIdForUpdate(
  razorpayOrderId: string,
  trx: Knex.Transaction
): Promise<Payment | null> {
  return (
    (await trx<Payment>('Payment')
      .where({ razorpayOrderId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function getPaymentByRazorpayPaymentId(
  razorpayPaymentId: string,
  trx?: Knex.Transaction
): Promise<Payment | null> {
  const db = getExecutor(trx);

  return (
    (await db<Payment>('Payment').where({ razorpayPaymentId }).first()) ?? null
  );
}

export async function getPaymentByRazorpayPaymentIdForUpdate(
  razorpayPaymentId: string,
  trx: Knex.Transaction
): Promise<Payment | null> {
  return (
    (await trx<Payment>('Payment')
      .where({ razorpayPaymentId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function updatePayment(
  paymentId: string,
  patch: PaymentPatch,
  trx?: Knex.Transaction
): Promise<Payment | null> {
  const db = getExecutor(trx);

  await db<Payment>('Payment')
    .where({ id: paymentId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getPaymentById(paymentId, trx);
}

export async function listPaymentsForProviderOrg(
  providerOrgId: string,
  trx?: Knex.Transaction
): Promise<PaymentWithInvoice[]> {
  const db = getExecutor(trx);

  return db('Payment as payment')
    .join('Invoice as invoice', 'invoice.id', 'payment.invoiceId')
    .where('payment.providerOrgId', providerOrgId)
    .select(
      'payment.id',
      'payment.invoiceId',
      'payment.appointmentId',
      'payment.providerOrgId',
      'payment.recipientUserId',
      'payment.recipientMembershipId',
      'payment.provider',
      'payment.status',
      'payment.amountMinor',
      'payment.currency',
      'payment.razorpayOrderId',
      'payment.razorpayPaymentId',
      'payment.razorpaySignature',
      'payment.checkoutUrl',
      'payment.checkoutExpiresAt',
      'payment.authorizedAt',
      'payment.capturedAt',
      'payment.paidAt',
      'payment.failedAt',
      'payment.cancelledAt',
      'payment.refundedAt',
      'payment.failureCode',
      'payment.failureMessage',
      'payment.metadata',
      'payment.createdAt',
      'payment.updatedAt',
      'invoice.invoiceNumber',
      'invoice.status as invoiceStatus',
      'invoice.totalAmountMinor as invoiceTotalAmountMinor',
      'invoice.amountPaidMinor as invoiceAmountPaidMinor',
      'invoice.paidAt as invoicePaidAt'
    )
    .orderBy('payment.createdAt', 'desc');
}

export async function listPaymentsForRecipientMembership(
  recipientMembershipId: string,
  trx?: Knex.Transaction
): Promise<PaymentWithInvoice[]> {
  const db = getExecutor(trx);

  return db('Payment as payment')
    .join('Invoice as invoice', 'invoice.id', 'payment.invoiceId')
    .where('payment.recipientMembershipId', recipientMembershipId)
    .select(
      'payment.id',
      'payment.invoiceId',
      'payment.appointmentId',
      'payment.providerOrgId',
      'payment.recipientUserId',
      'payment.recipientMembershipId',
      'payment.provider',
      'payment.status',
      'payment.amountMinor',
      'payment.currency',
      'payment.razorpayOrderId',
      'payment.razorpayPaymentId',
      'payment.razorpaySignature',
      'payment.checkoutUrl',
      'payment.checkoutExpiresAt',
      'payment.authorizedAt',
      'payment.capturedAt',
      'payment.paidAt',
      'payment.failedAt',
      'payment.cancelledAt',
      'payment.refundedAt',
      'payment.failureCode',
      'payment.failureMessage',
      'payment.metadata',
      'payment.createdAt',
      'payment.updatedAt',
      'invoice.invoiceNumber',
      'invoice.status as invoiceStatus',
      'invoice.totalAmountMinor as invoiceTotalAmountMinor',
      'invoice.amountPaidMinor as invoiceAmountPaidMinor',
      'invoice.paidAt as invoicePaidAt'
    )
    .orderBy('payment.createdAt', 'desc');
}

export async function createPaymentTransaction(
  input: CreatePaymentTransactionInput,
  trx?: Knex.Transaction
): Promise<PaymentTransaction> {
  const db = getExecutor(trx);

  const [transaction] = await db<PaymentTransaction>('Transaction')
    .insert(input)
    .returning('*');

  return transaction;
}

export async function getPaymentTransactionById(
  transactionId: string,
  trx?: Knex.Transaction
): Promise<PaymentTransaction | null> {
  const db = getExecutor(trx);

  return (
    (await db<PaymentTransaction>('Transaction')
      .where({ id: transactionId })
      .first()) ?? null
  );
}

export async function getLatestPaymentTransactionForPayment(
  paymentId: string,
  trx?: Knex.Transaction
): Promise<PaymentTransaction | null> {
  const db = getExecutor(trx);

  return (
    (await db<PaymentTransaction>('Transaction')
      .where({ paymentId })
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .first()) ?? null
  );
}

export async function getPaymentTransactionByProviderTransactionId(
  provider: PaymentGatewayProvider,
  providerTransactionId: string,
  trx?: Knex.Transaction
): Promise<PaymentTransaction | null> {
  const db = getExecutor(trx);

  return (
    (await db<PaymentTransaction>('Transaction')
      .where({ provider, providerTransactionId })
      .first()) ?? null
  );
}

export async function listPaymentTransactionsForPayment(
  paymentId: string,
  trx?: Knex.Transaction
): Promise<PaymentTransaction[]> {
  const db = getExecutor(trx);

  return db<PaymentTransaction>('Transaction')
    .where({ paymentId })
    .orderBy('createdAt', 'desc')
    .orderBy('id', 'desc');
}

export async function createWebhookEvent(
  input: CreateWebhookEventInput,
  trx?: Knex.Transaction
): Promise<WebhookEvent> {
  const db = getExecutor(trx);

  const [event] = await db<WebhookEvent>('WebhookEvent')
    .insert(input)
    .returning('*');

  return event;
}

export async function getWebhookEventById(
  webhookEventId: string,
  trx?: Knex.Transaction
): Promise<WebhookEvent | null> {
  const db = getExecutor(trx);

  return (
    (await db<WebhookEvent>('WebhookEvent')
      .where({ id: webhookEventId })
      .first()) ?? null
  );
}

export async function getWebhookEventByIdForUpdate(
  webhookEventId: string,
  trx: Knex.Transaction
): Promise<WebhookEvent | null> {
  return (
    (await trx<WebhookEvent>('WebhookEvent')
      .where({ id: webhookEventId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function getWebhookEventByProviderEventId(
  provider: PaymentGatewayProvider,
  eventId: string,
  trx?: Knex.Transaction
): Promise<WebhookEvent | null> {
  const db = getExecutor(trx);

  return (
    (await db<WebhookEvent>('WebhookEvent')
      .where({ provider, eventId })
      .first()) ?? null
  );
}

export async function getWebhookEventByProviderEventIdForUpdate(
  provider: PaymentGatewayProvider,
  eventId: string,
  trx: Knex.Transaction
): Promise<WebhookEvent | null> {
  return (
    (await trx<WebhookEvent>('WebhookEvent')
      .where({ provider, eventId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function updateWebhookEvent(
  webhookEventId: string,
  patch: WebhookEventPatch,
  trx?: Knex.Transaction
): Promise<WebhookEvent | null> {
  const db = getExecutor(trx);

  await db<WebhookEvent>('WebhookEvent')
    .where({ id: webhookEventId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getWebhookEventById(webhookEventId, trx);
}

export async function getAppointmentPaymentSummary(
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentPaymentSummary> {
  const invoice = await getInvoiceByAppointmentId(appointmentId, trx);
  const payment = await getPaymentByAppointmentId(appointmentId, trx);
  const latestTransaction = payment
    ? await getLatestPaymentTransactionForPayment(payment.id, trx)
    : null;

  return {
    appointmentId,
    invoice,
    payment,
    latestTransaction,
  };
}