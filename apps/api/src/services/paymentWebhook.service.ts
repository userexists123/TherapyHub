import { createHmac, timingSafeEqual, createHash, randomUUID } from 'crypto';
import type { Knex } from 'knex';
import { validateEnv } from '../config/env';
import { getDb } from '../db/knex';
import {
  createPaymentTransaction,
  createWebhookEvent,
  getInvoiceByIdForUpdate,
  getPaymentByRazorpayOrderIdForUpdate,
  getPaymentByRazorpayPaymentIdForUpdate,
  getPaymentTransactionByProviderTransactionId,
  getWebhookEventByIdForUpdate,
  getWebhookEventByProviderEventId,
  updateInvoice,
  updatePayment,
  updateWebhookEvent,
  type Invoice,
  type Payment,
  type WebhookEvent,
} from '../models/payment.model';
import {
  updateAppointmentGlobal,
  type Appointment,
} from '../models/appointment.model';
import { writeAuditLog } from './auditLog.service';
import { publishNotification, publishPaymentChanged } from '../realtime/publishers';
import type {
  PaymentGatewayProvider,
  RazorpayPaymentEntity,
  RazorpayRefundEntity,
  RazorpayWebhookPayload,
  TransactionType,
} from '../types/payment';

type ExtractedWebhookIdentifiers = {
  eventId: string;
  eventType: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpayRefundId: string | null;
};

export type StoreRazorpayWebhookInput = {
  rawBody: Buffer;
  signatureHeader: string | undefined;
};

export type StoreRazorpayWebhookResult = {
  event: WebhookEvent;
  duplicate: boolean;
};

export type ReconcileWebhookResult = {
  event: WebhookEvent;
  reconciled: boolean;
  duplicate: boolean;
  ignored: boolean;
  reason: string | null;
};

type ReconciliationContext = {
  event: WebhookEvent;
  payload: RazorpayWebhookPayload & { id?: string };
  payment: Payment;
  invoice: Invoice;
  now: Date;
  trx: Knex.Transaction;
};

function getProviderFromEnv(): PaymentGatewayProvider {
  const env = validateEnv();

  return env.PAYMENT_GATEWAY_PROVIDER;
}

function getWebhookSecret() {
  const env = validateEnv();
  return env.RAZORPAY_WEBHOOK_SECRET;
}

function sha256Hex(input: Buffer) {
  return createHash('sha256').update(input).digest('hex');
}

function hmacSha256Hex(input: Buffer, secret: string) {
  return createHmac('sha256', secret).update(input).digest('hex');
}

function timingSafeStringEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left, 'hex');
  const rightBuffer = Buffer.from(right, 'hex');

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

function verifyRazorpayWebhookSignature(input: {
  rawBody: Buffer;
  signatureHeader: string | undefined;
  webhookSecret: string;
}) {
  if (!input.signatureHeader?.trim()) {
    throw new Error('RAZORPAY_WEBHOOK_SIGNATURE_REQUIRED');
  }

  const expectedSignature = hmacSha256Hex(input.rawBody, input.webhookSecret);
  const receivedSignature = input.signatureHeader.trim();

  if (!/^[a-f0-9]{64}$/i.test(receivedSignature)) {
    throw new Error('RAZORPAY_WEBHOOK_SIGNATURE_INVALID');
  }

  if (!timingSafeStringEqual(expectedSignature, receivedSignature)) {
    throw new Error('RAZORPAY_WEBHOOK_SIGNATURE_INVALID');
  }
}

function parseWebhookPayload(rawBody: Buffer): RazorpayWebhookPayload & {
  id?: string;
} {
  try {
    const parsed = JSON.parse(rawBody.toString('utf8')) as RazorpayWebhookPayload & {
      id?: string;
    };

    if (parsed.entity !== 'event' || !parsed.event) {
      throw new Error('RAZORPAY_WEBHOOK_PAYLOAD_INVALID');
    }

    return parsed;
  } catch (err) {
    if (
      err instanceof Error &&
      err.message === 'RAZORPAY_WEBHOOK_PAYLOAD_INVALID'
    ) {
      throw err;
    }

    throw new Error('RAZORPAY_WEBHOOK_JSON_INVALID');
  }
}

function getPaymentEntity(
  payload: RazorpayWebhookPayload
): RazorpayPaymentEntity | null {
  return payload.payload?.payment?.entity ?? null;
}

function getRefundEntity(
  payload: RazorpayWebhookPayload
): RazorpayRefundEntity | null {
  return payload.payload?.refund?.entity ?? null;
}

function getOrderIdFromPayload(payload: RazorpayWebhookPayload) {
  const payment = getPaymentEntity(payload);

  if (payment?.order_id) {
    return payment.order_id;
  }

  const order = payload.payload?.order?.entity;

  if (order?.id) {
    return order.id;
  }

  return null;
}

function extractWebhookIdentifiers(
  payload: RazorpayWebhookPayload & { id?: string },
  rawBody: Buffer
): ExtractedWebhookIdentifiers {
  const payment = getPaymentEntity(payload);
  const refund = getRefundEntity(payload);

  const deterministicFallbackId = `raw_${sha256Hex(rawBody)}`;

  return {
    eventId: payload.id || deterministicFallbackId,
    eventType: payload.event,
    razorpayOrderId: getOrderIdFromPayload(payload),
    razorpayPaymentId: payment?.id ?? refund?.payment_id ?? null,
    razorpayRefundId: refund?.id ?? null,
  };
}

function assertWebhookPayloadObject(
  payload: Record<string, unknown>
): RazorpayWebhookPayload & { id?: string } {
  if (payload.entity !== 'event' || typeof payload.event !== 'string') {
    throw new Error('RAZORPAY_WEBHOOK_PAYLOAD_INVALID');
  }

  return payload as RazorpayWebhookPayload & { id?: string };
}

function getEventProviderTransactionId(event: WebhookEvent, type: TransactionType) {
  return `${event.eventId ?? event.id}:${type}`;
}

async function ensureTransaction(input: {
  payment: Payment;
  invoice: Invoice;
  event: WebhookEvent;
  type: TransactionType;
  status: 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
  amountMinor: number;
  currency: string;
  failureCode: string | null;
  failureMessage: string | null;
  rawPayload: Record<string, unknown>;
  trx: Knex.Transaction;
}) {
  const providerTransactionId = getEventProviderTransactionId(
    input.event,
    input.type
  );

  const existing = await getPaymentTransactionByProviderTransactionId(
    input.payment.provider,
    providerTransactionId,
    input.trx
  );

  if (existing) {
    return existing;
  }

  return createPaymentTransaction(
    {
      id: randomUUID(),
      paymentId: input.payment.id,
      invoiceId: input.invoice.id,
      appointmentId: input.payment.appointmentId,
      provider: input.payment.provider,
      type: input.type,
      status: input.status,
      razorpayOrderId: input.event.razorpayOrderId,
      razorpayPaymentId: input.event.razorpayPaymentId,
      razorpayRefundId: input.event.razorpayRefundId,
      providerTransactionId,
      amountMinor: input.amountMinor,
      currency: input.currency,
      processedAt: new Date(),
      failureCode: input.failureCode,
      failureMessage: input.failureMessage,
      rawPayload: input.rawPayload,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    input.trx
  );
}

async function findPaymentForEvent(
  event: WebhookEvent,
  trx: Knex.Transaction
): Promise<Payment | null> {
  if (event.razorpayPaymentId) {
    const byPaymentId = await getPaymentByRazorpayPaymentIdForUpdate(
      event.razorpayPaymentId,
      trx
    );

    if (byPaymentId) {
      return byPaymentId;
    }
  }

  if (event.razorpayOrderId) {
    return getPaymentByRazorpayOrderIdForUpdate(event.razorpayOrderId, trx);
  }

  return null;
}

async function markWebhookIgnored(input: {
  event: WebhookEvent;
  reason: string;
  trx: Knex.Transaction;
}) {
  const updated = await updateWebhookEvent(
    input.event.id,
    {
      status: 'IGNORED',
      processedAt: new Date(),
      processingError: input.reason,
    },
    input.trx
  );

  if (!updated) {
    throw new Error('WEBHOOK_EVENT_NOT_FOUND');
  }

  return updated;
}

async function markWebhookProcessed(input: {
  event: WebhookEvent;
  trx: Knex.Transaction;
}) {
  const updated = await updateWebhookEvent(
    input.event.id,
    {
      status: 'PROCESSED',
      processedAt: new Date(),
      processingError: null,
    },
    input.trx
  );

  if (!updated) {
    throw new Error('WEBHOOK_EVENT_NOT_FOUND');
  }

  return updated;
}

async function markWebhookFailed(input: {
  event: WebhookEvent;
  error: string;
  trx: Knex.Transaction;
}) {
  const updated = await updateWebhookEvent(
    input.event.id,
    {
      status: 'FAILED',
      processedAt: new Date(),
      processingError: input.error,
    },
    input.trx
  );

  if (!updated) {
    throw new Error('WEBHOOK_EVENT_NOT_FOUND');
  }

  return updated;
}

async function markSuccessfulPayment(ctx: ReconciliationContext) {
  const paymentEntity = getPaymentEntity(ctx.payload);
  const eventAmount = paymentEntity?.amount ?? ctx.payment.amountMinor;
  const eventCurrency = paymentEntity?.currency ?? ctx.payment.currency;

  if (eventCurrency !== ctx.payment.currency) {
    throw new Error('PAYMENT_CURRENCY_MISMATCH');
  }

  if (eventAmount !== ctx.payment.amountMinor) {
    throw new Error('PAYMENT_AMOUNT_MISMATCH');
  }

  const capturedAt = ctx.now;

  await ensureTransaction({
    payment: ctx.payment,
    invoice: ctx.invoice,
    event: ctx.event,
    type: 'PAYMENT_CAPTURED',
    status: 'SUCCEEDED',
    amountMinor: eventAmount,
    currency: eventCurrency,
    failureCode: null,
    failureMessage: null,
    rawPayload: ctx.payload as unknown as Record<string, unknown>,
    trx: ctx.trx,
  });

  const updatedPayment = await updatePayment(
    ctx.payment.id,
    {
      status: 'SUCCEEDED',
      razorpayPaymentId: paymentEntity?.id ?? ctx.payment.razorpayPaymentId,
      capturedAt,
      paidAt: capturedAt,
      failedAt: null,
      failureCode: null,
      failureMessage: null,
      metadata: {
        ...ctx.payment.metadata,
        lastSuccessfulWebhookEventId: ctx.event.eventId,
        lastSuccessfulWebhookEventType: ctx.event.eventType,
      },
    },
    ctx.trx
  );

  if (!updatedPayment) {
    throw new Error('PAYMENT_NOT_FOUND');
  }

  const updatedInvoice = await updateInvoice(
    ctx.invoice.id,
    {
      status: 'PAID',
      amountPaidMinor: ctx.invoice.totalAmountMinor,
      paidAt: ctx.invoice.paidAt ?? capturedAt,
      metadata: {
        ...ctx.invoice.metadata,
        lastSuccessfulWebhookEventId: ctx.event.eventId,
      },
    },
    ctx.trx
  );

  if (!updatedInvoice) {
    throw new Error('INVOICE_NOT_FOUND');
  }

  const updatedAppointment = await updateAppointmentGlobal(
    ctx.payment.appointmentId,
    {
      paymentStatus: 'PAID',
      invoiceId: ctx.invoice.id,
      paymentId: ctx.payment.id,
      paymentCompletedAt: capturedAt,
      paymentFailedAt: null,
    },
    ctx.trx
  );

  if (!updatedAppointment) {
    throw new Error('APPOINTMENT_NOT_FOUND');
  }

  await writeAuditLog(
    {
      orgId: ctx.payment.providerOrgId,
      actor: {
        userId: null,
        membershipId: null,
      },
      action: 'payment.captured',
      targetType: 'Payment',
      targetId: ctx.payment.id,
      metadata: {
        webhookEventId: ctx.event.id,
        razorpayEventId: ctx.event.eventId,
        razorpayOrderId: ctx.event.razorpayOrderId,
        razorpayPaymentId: paymentEntity?.id ?? ctx.event.razorpayPaymentId,
        appointmentId: ctx.payment.appointmentId,
        invoiceId: ctx.invoice.id,
        amountMinor: eventAmount,
        currency: eventCurrency,
      },
    },
    ctx.trx
  );

  return {
    payment: updatedPayment,
    invoice: updatedInvoice,
    appointment: updatedAppointment,
  };
}

async function markFailedPayment(ctx: ReconciliationContext) {
  const paymentEntity = getPaymentEntity(ctx.payload);
  const failedAt = ctx.now;
  const failureCode =
    paymentEntity?.error_code ?? paymentEntity?.error_reason ?? 'RAZORPAY_PAYMENT_FAILED';
  const failureMessage =
    paymentEntity?.error_description ??
    paymentEntity?.error_reason ??
    'Razorpay reported payment failure.';

  await ensureTransaction({
    payment: ctx.payment,
    invoice: ctx.invoice,
    event: ctx.event,
    type: 'PAYMENT_FAILED',
    status: 'FAILED',
    amountMinor: paymentEntity?.amount ?? ctx.payment.amountMinor,
    currency: paymentEntity?.currency ?? ctx.payment.currency,
    failureCode,
    failureMessage,
    rawPayload: ctx.payload as unknown as Record<string, unknown>,
    trx: ctx.trx,
  });

  const updatedPayment = await updatePayment(
    ctx.payment.id,
    {
      status: 'FAILED',
      razorpayPaymentId: paymentEntity?.id ?? ctx.payment.razorpayPaymentId,
      failedAt,
      failureCode,
      failureMessage,
      metadata: {
        ...ctx.payment.metadata,
        lastFailedWebhookEventId: ctx.event.eventId,
        lastFailedWebhookEventType: ctx.event.eventType,
      },
    },
    ctx.trx
  );

  if (!updatedPayment) {
    throw new Error('PAYMENT_NOT_FOUND');
  }

  const updatedAppointment = await updateAppointmentGlobal(
    ctx.payment.appointmentId,
    {
      paymentStatus: 'FAILED',
      invoiceId: ctx.invoice.id,
      paymentId: ctx.payment.id,
      paymentFailedAt: failedAt,
    },
    ctx.trx
  );

  if (!updatedAppointment) {
    throw new Error('APPOINTMENT_NOT_FOUND');
  }

  await writeAuditLog(
    {
      orgId: ctx.payment.providerOrgId,
      actor: {
        userId: null,
        membershipId: null,
      },
      action: 'payment.failed',
      targetType: 'Payment',
      targetId: ctx.payment.id,
      metadata: {
        webhookEventId: ctx.event.id,
        razorpayEventId: ctx.event.eventId,
        razorpayOrderId: ctx.event.razorpayOrderId,
        razorpayPaymentId: paymentEntity?.id ?? ctx.event.razorpayPaymentId,
        appointmentId: ctx.payment.appointmentId,
        invoiceId: ctx.invoice.id,
        failureCode,
        failureMessage,
      },
    },
    ctx.trx
  );

  return {
    payment: updatedPayment,
    invoice: ctx.invoice,
    appointment: updatedAppointment,
  };
}

async function markRefundedPayment(ctx: ReconciliationContext) {
  const refundEntity = getRefundEntity(ctx.payload);
  const refundedAt = ctx.now;

  await ensureTransaction({
    payment: ctx.payment,
    invoice: ctx.invoice,
    event: ctx.event,
    type: 'REFUND_PROCESSED',
    status: 'SUCCEEDED',
    amountMinor: refundEntity?.amount ?? 0,
    currency: refundEntity?.currency ?? ctx.payment.currency,
    failureCode: null,
    failureMessage: null,
    rawPayload: ctx.payload as unknown as Record<string, unknown>,
    trx: ctx.trx,
  });

  const updatedPayment = await updatePayment(
    ctx.payment.id,
    {
      status: 'REFUNDED',
      refundedAt,
      metadata: {
        ...ctx.payment.metadata,
        lastRefundWebhookEventId: ctx.event.eventId,
        razorpayRefundId: refundEntity?.id ?? ctx.event.razorpayRefundId,
      },
    },
    ctx.trx
  );

  if (!updatedPayment) {
    throw new Error('PAYMENT_NOT_FOUND');
  }

  const updatedInvoice = await updateInvoice(
    ctx.invoice.id,
    {
      status: 'VOID',
      metadata: {
        ...ctx.invoice.metadata,
        lastRefundWebhookEventId: ctx.event.eventId,
      },
    },
    ctx.trx
  );

  if (!updatedInvoice) {
    throw new Error('INVOICE_NOT_FOUND');
  }

  const updatedAppointment = await updateAppointmentGlobal(
    ctx.payment.appointmentId,
    {
      paymentStatus: 'REFUNDED',
      invoiceId: ctx.invoice.id,
      paymentId: ctx.payment.id,
    },
    ctx.trx
  );

  if (!updatedAppointment) {
    throw new Error('APPOINTMENT_NOT_FOUND');
  }

  await writeAuditLog(
    {
      orgId: ctx.payment.providerOrgId,
      actor: {
        userId: null,
        membershipId: null,
      },
      action: 'payment.refunded',
      targetType: 'Payment',
      targetId: ctx.payment.id,
      metadata: {
        webhookEventId: ctx.event.id,
        razorpayEventId: ctx.event.eventId,
        razorpayOrderId: ctx.event.razorpayOrderId,
        razorpayPaymentId: ctx.event.razorpayPaymentId,
        razorpayRefundId: refundEntity?.id ?? ctx.event.razorpayRefundId,
        appointmentId: ctx.payment.appointmentId,
        invoiceId: ctx.invoice.id,
        amountMinor: refundEntity?.amount ?? 0,
        currency: refundEntity?.currency ?? ctx.payment.currency,
      },
    },
    ctx.trx
  );

  return {
    payment: updatedPayment,
    invoice: updatedInvoice,
    appointment: updatedAppointment,
  };
}

async function reconcileKnownEvent(ctx: ReconciliationContext) {
  switch (ctx.event.eventType) {
    case 'order.paid':
    case 'payment.captured':
      return markSuccessfulPayment(ctx);

    case 'payment.failed':
      return markFailedPayment(ctx);

    case 'refund.processed':
      return markRefundedPayment(ctx);

    default:
      return null;
  }
}

function publishReconciliation(input: {
  payment: Payment;
  invoice: Invoice;
  appointment: Appointment;
  event: WebhookEvent;
}) {
  publishPaymentChanged({
    appointmentId: input.appointment.id,
    paymentId: input.payment.id,
    invoiceId: input.invoice.id,
    orgId: input.payment.providerOrgId,
    userId: input.payment.recipientUserId,
    status: input.payment.status,
    actor: {
      userId: null,
      membershipId: null,
      orgId: input.payment.providerOrgId,
    },
  });

  if (input.payment.status === 'SUCCEEDED') {
    publishNotification({
      userId: input.payment.recipientUserId,
      providerOrgId: input.payment.providerOrgId,
      therapistId: input.appointment.therapistId,
      appointmentId: input.appointment.id,
      title: 'Payment confirmed',
      message: 'Your payment has been confirmed securely through Razorpay.',
      tone: 'success',
      href: '/appointments',
      actor: {
        userId: null,
        membershipId: null,
        orgId: input.payment.providerOrgId,
      },
    });
  }

  if (input.payment.status === 'FAILED') {
    publishNotification({
      userId: input.payment.recipientUserId,
      providerOrgId: input.payment.providerOrgId,
      therapistId: input.appointment.therapistId,
      appointmentId: input.appointment.id,
      title: 'Payment failed',
      message: 'Razorpay reported that your payment failed. Please retry payment from your appointment.',
      tone: 'error',
      href: '/appointments',
      actor: {
        userId: null,
        membershipId: null,
        orgId: input.payment.providerOrgId,
      },
    });
  }
}

export async function storeVerifiedRazorpayWebhook(
  input: StoreRazorpayWebhookInput
): Promise<StoreRazorpayWebhookResult> {
  const provider = getProviderFromEnv();
  const webhookSecret = getWebhookSecret();

  verifyRazorpayWebhookSignature({
    rawBody: input.rawBody,
    signatureHeader: input.signatureHeader,
    webhookSecret,
  });

  const payload = parseWebhookPayload(input.rawBody);
  const identifiers = extractWebhookIdentifiers(payload, input.rawBody);

  const existing = await getWebhookEventByProviderEventId(
    provider,
    identifiers.eventId
  );

  if (existing) {
    return {
      event: existing,
      duplicate: true,
    };
  }

  const now = new Date();

  const event = await createWebhookEvent({
    id: randomUUID(),
    provider,
    eventId: identifiers.eventId,
    eventType: identifiers.eventType,
    status: 'RECEIVED',
    signatureHeader: input.signatureHeader?.trim() ?? null,
    razorpayOrderId: identifiers.razorpayOrderId,
    razorpayPaymentId: identifiers.razorpayPaymentId,
    razorpayRefundId: identifiers.razorpayRefundId,
    payload: payload as unknown as Record<string, unknown>,
    receivedAt: now,
    processedAt: null,
    processingError: null,
    createdAt: now,
    updatedAt: now,
  });

  return {
    event,
    duplicate: false,
  };
}

export async function reconcileRazorpayWebhookEvent(
  webhookEventId: string
): Promise<ReconcileWebhookResult> {
  let publishPayload:
    | {
        payment: Payment;
        invoice: Invoice;
        appointment: Appointment;
        event: WebhookEvent;
      }
    | null = null;

  const result = await getDb().transaction(
    async (trx: Knex.Transaction): Promise<ReconcileWebhookResult> => {
      const event = await getWebhookEventByIdForUpdate(webhookEventId, trx);

      if (!event) {
        throw new Error('WEBHOOK_EVENT_NOT_FOUND');
      }

      if (event.status === 'PROCESSED') {
        return {
          event,
          reconciled: false,
          duplicate: true,
          ignored: false,
          reason: 'WEBHOOK_ALREADY_PROCESSED',
        };
      }

      if (event.status === 'IGNORED') {
        return {
          event,
          reconciled: false,
          duplicate: true,
          ignored: true,
          reason: event.processingError ?? 'WEBHOOK_ALREADY_IGNORED',
        };
      }

      const payload = assertWebhookPayloadObject(event.payload);

      const payment = await findPaymentForEvent(event, trx);

      if (!payment) {
        const ignoredEvent = await markWebhookIgnored({
          event,
          reason: 'PAYMENT_NOT_FOUND_FOR_WEBHOOK',
          trx,
        });

        return {
          event: ignoredEvent,
          reconciled: false,
          duplicate: false,
          ignored: true,
          reason: 'PAYMENT_NOT_FOUND_FOR_WEBHOOK',
        };
      }

      const invoice = await getInvoiceByIdForUpdate(payment.invoiceId, trx);

      if (!invoice) {
        const failedEvent = await markWebhookFailed({
          event,
          error: 'INVOICE_NOT_FOUND_FOR_PAYMENT',
          trx,
        });

        return {
          event: failedEvent,
          reconciled: false,
          duplicate: false,
          ignored: false,
          reason: 'INVOICE_NOT_FOUND_FOR_PAYMENT',
        };
      }

      const reconciliation = await reconcileKnownEvent({
        event,
        payload,
        payment,
        invoice,
        now: new Date(),
        trx,
      });

      if (!reconciliation) {
        const ignoredEvent = await markWebhookIgnored({
          event,
          reason: `UNHANDLED_WEBHOOK_EVENT:${event.eventType}`,
          trx,
        });

        return {
          event: ignoredEvent,
          reconciled: false,
          duplicate: false,
          ignored: true,
          reason: `UNHANDLED_WEBHOOK_EVENT:${event.eventType}`,
        };
      }

      const processedEvent = await markWebhookProcessed({
        event,
        trx,
      });

      publishPayload = {
        payment: reconciliation.payment,
        invoice: reconciliation.invoice,
        appointment: reconciliation.appointment,
        event: processedEvent,
      };

      return {
        event: processedEvent,
        reconciled: true,
        duplicate: false,
        ignored: false,
        reason: null,
      };
    }
  );

  if (publishPayload) {
    publishReconciliation(publishPayload);
  }

  return result;
}

export async function storeAndReconcileVerifiedRazorpayWebhook(
  input: StoreRazorpayWebhookInput
): Promise<ReconcileWebhookResult> {
  const stored = await storeVerifiedRazorpayWebhook(input);

  if (stored.duplicate) {
    return {
      event: stored.event,
      reconciled: false,
      duplicate: true,
      ignored: stored.event.status === 'IGNORED',
      reason:
        stored.event.status === 'PROCESSED'
          ? 'WEBHOOK_ALREADY_PROCESSED'
          : stored.event.processingError,
    };
  }

  return reconcileRazorpayWebhookEvent(stored.event.id);
}