import { createHmac, randomUUID } from 'crypto';
import type { Knex } from 'knex';

jest.mock('crypto', () => ({
  ...jest.requireActual('crypto'),
  randomUUID: jest.fn(() => 'webhook_event_1'),
}));

jest.mock('../../src/config/env', () => ({
  validateEnv: jest.fn(),
}));

jest.mock('../../src/db/knex', () => ({
  getDb: jest.fn(),
}));

jest.mock('../../src/models/payment.model', () => ({
  createPaymentTransaction: jest.fn(),
  createWebhookEvent: jest.fn(),
  getInvoiceByIdForUpdate: jest.fn(),
  getPaymentByRazorpayOrderIdForUpdate: jest.fn(),
  getPaymentByRazorpayPaymentIdForUpdate: jest.fn(),
  getPaymentTransactionByProviderTransactionId: jest.fn(),
  getWebhookEventByIdForUpdate: jest.fn(),
  getWebhookEventByProviderEventId: jest.fn(),
  updateInvoice: jest.fn(),
  updatePayment: jest.fn(),
  updateWebhookEvent: jest.fn(),
}));

jest.mock('../../src/models/appointment.model', () => ({
  updateAppointmentGlobal: jest.fn(),
}));

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: jest.fn(),
}));

jest.mock('../../src/realtime/publishers', () => ({
  publishNotification: jest.fn(),
  publishPaymentChanged: jest.fn(),
}));

import { validateEnv, type ValidatedEnv } from '../../src/config/env';
import { getDb } from '../../src/db/knex';
import {
  updateAppointmentGlobal,
  type Appointment,
} from '../../src/models/appointment.model';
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
  type PaymentTransaction,
  type WebhookEvent,
} from '../../src/models/payment.model';
import {
  publishNotification,
  publishPaymentChanged,
} from '../../src/realtime/publishers';
import { writeAuditLog } from '../../src/services/auditLog.service';
import {
  reconcileRazorpayWebhookEvent,
  storeAndReconcileVerifiedRazorpayWebhook,
  storeVerifiedRazorpayWebhook,
} from '../../src/services/paymentWebhook.service';
import type { RazorpayWebhookPayload } from '../../src/types/payment';

const mockedRandomUUID = jest.mocked(randomUUID);
const mockedValidateEnv = jest.mocked(validateEnv);
const mockedGetDb = jest.mocked(getDb);
const mockedUpdateAppointmentGlobal = jest.mocked(updateAppointmentGlobal);
const mockedCreatePaymentTransaction = jest.mocked(createPaymentTransaction);
const mockedCreateWebhookEvent = jest.mocked(createWebhookEvent);
const mockedGetInvoiceByIdForUpdate = jest.mocked(getInvoiceByIdForUpdate);
const mockedGetPaymentByRazorpayOrderIdForUpdate = jest.mocked(
  getPaymentByRazorpayOrderIdForUpdate
);
const mockedGetPaymentByRazorpayPaymentIdForUpdate = jest.mocked(
  getPaymentByRazorpayPaymentIdForUpdate
);
const mockedGetPaymentTransactionByProviderTransactionId = jest.mocked(
  getPaymentTransactionByProviderTransactionId
);
const mockedGetWebhookEventByIdForUpdate = jest.mocked(
  getWebhookEventByIdForUpdate
);
const mockedGetWebhookEventByProviderEventId = jest.mocked(
  getWebhookEventByProviderEventId
);
const mockedUpdateInvoice = jest.mocked(updateInvoice);
const mockedUpdatePayment = jest.mocked(updatePayment);
const mockedUpdateWebhookEvent = jest.mocked(updateWebhookEvent);
const mockedWriteAuditLog = jest.mocked(writeAuditLog);
const mockedPublishNotification = jest.mocked(publishNotification);
const mockedPublishPaymentChanged = jest.mocked(publishPaymentChanged);

const trx = {} as Knex.Transaction;

const env: ValidatedEnv = {
  NODE_ENV: 'production',
  PORT: 4000,
  API_BASE_URL: 'https://api.therapyhut.in',
  WEB_ORIGIN: 'https://www.therapyhut.in',
  APP_BASE_URL: 'https://www.therapyhut.in',
  SESSION_SECRET: 'session-secret',
  REDIS_URL: 'redis://localhost:6379',
  USE_MOCK_DB: false,
  COOKIE_DOMAIN: '.therapyhut.in',
  COOKIE_SECURE: true,
  COOKIE_SAME_SITE: 'lax',
  MAIL_PROVIDER: 'aws_ses',
  MAIL_FROM_EMAIL: 'no-reply@therapyhut.in',
  MAIL_FROM_NAME: 'TherapyHub',
  AWS_REGION: 'ap-south-1',
  AWS_ACCESS_KEY_ID: 'aws-key',
  AWS_SECRET_ACCESS_KEY: 'aws-secret',
  PAYMENT_GATEWAY_PROVIDER: 'razorpay_live',
  PAYMENT_CURRENCY: 'INR',
  SELF_PAY_APPOINTMENT_AMOUNT_MINOR: 150000,
  RAZORPAY_KEY_ID: 'rzp_live_key',
  RAZORPAY_KEY_SECRET: 'rzp_live_secret',
  RAZORPAY_WEBHOOK_SECRET: 'webhook-secret',
  PAYMENT_CHECKOUT_SUCCESS_URL: 'https://www.therapyhut.in/payments/success',
  PAYMENT_CHECKOUT_CANCEL_URL: 'https://www.therapyhut.in/payments/cancelled',
};

const invoice: Invoice = {
  id: 'invoice_1',
  invoiceNumber: 'INV-202607-INVOICE1',
  providerOrgId: 'provider_org_1',
  appointmentId: 'appointment_1',
  customerUserId: 'member_user_1',
  customerMembershipId: 'member_membership_1',
  customerOrgId: null,
  sponsorOrgId: null,
  type: 'SELF_PAY',
  status: 'OPEN',
  currency: 'INR',
  subtotalAmountMinor: 150000,
  discountAmountMinor: 0,
  taxAmountMinor: 0,
  totalAmountMinor: 150000,
  amountPaidMinor: 0,
  dueAt: null,
  paidAt: null,
  voidedAt: null,
  metadata: {
    source: 'self_pay_checkout',
  },
  createdAt: new Date('2026-07-19T10:00:00.000Z'),
  updatedAt: new Date('2026-07-19T10:00:00.000Z'),
};

const payment: Payment = {
  id: 'payment_1',
  invoiceId: 'invoice_1',
  appointmentId: 'appointment_1',
  providerOrgId: 'provider_org_1',
  recipientUserId: 'member_user_1',
  recipientMembershipId: 'member_membership_1',
  provider: 'razorpay_live',
  status: 'CHECKOUT_CREATED',
  amountMinor: 150000,
  currency: 'INR',
  razorpayOrderId: 'order_1',
  razorpayPaymentId: null,
  razorpaySignature: null,
  checkoutUrl: null,
  checkoutExpiresAt: null,
  authorizedAt: null,
  capturedAt: null,
  paidAt: null,
  failedAt: null,
  cancelledAt: null,
  refundedAt: null,
  failureCode: null,
  failureMessage: null,
  metadata: {
    source: 'self_pay_checkout',
  },
  createdAt: new Date('2026-07-19T10:00:00.000Z'),
  updatedAt: new Date('2026-07-19T10:00:00.000Z'),
};

const appointment: Appointment = {
  id: 'appointment_1',
  orgId: 'provider_org_1',
  therapistId: 'therapist_1',
  availabilitySlotId: 'slot_1',
  memberMembershipId: 'member_membership_1',
  recipientMembershipId: 'member_membership_1',
  benefitEnrollmentId: null,
  bookingFundingType: 'PERSONAL',
  sponsorOrgId: null,
  recipientUserId: 'member_user_1',
  paymentStatus: 'PAID',
  invoiceId: 'invoice_1',
  paymentId: 'payment_1',
  paymentRequiredAt: new Date('2026-07-19T10:05:00.000Z'),
  paymentCompletedAt: new Date('2026-07-19T10:10:00.000Z'),
  paymentFailedAt: null,
  status: 'pending',
  startsAt: new Date('2026-07-20T10:00:00.000Z'),
  endsAt: new Date('2026-07-20T11:00:00.000Z'),
  sessionMode: 'virtual',
  bookedAt: new Date('2026-07-19T10:00:00.000Z'),
  cancelledAt: null,
  cancellationReason: null,
  createdAt: new Date('2026-07-19T10:00:00.000Z'),
  updatedAt: new Date('2026-07-19T10:00:00.000Z'),
};

function makeWebhookPayload(
  overrides: Partial<RazorpayWebhookPayload & { id: string }> = {}
): RazorpayWebhookPayload & { id: string } {
  return {
    id: 'evt_1',
    entity: 'event',
    event: 'payment.captured',
    contains: ['payment'],
    payload: {
      payment: {
        entity: {
          id: 'pay_1',
          entity: 'payment',
          amount: 150000,
          currency: 'INR',
          status: 'captured',
          order_id: 'order_1',
          captured: true,
        },
      },
    },
    ...overrides,
  };
}

function makeRawBody(payload: Record<string, unknown>) {
  return Buffer.from(JSON.stringify(payload));
}

function sign(rawBody: Buffer) {
  return createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
}

function makeWebhookEvent(overrides: Partial<WebhookEvent> = {}): WebhookEvent {
  const payload = makeWebhookPayload({
    event: overrides.eventType ?? 'payment.captured',
  });

  return {
    id: 'webhook_event_1',
    provider: 'razorpay_live',
    eventId: 'evt_1',
    eventType: 'payment.captured',
    status: 'RECEIVED',
    signatureHeader: 'valid-signature',
    razorpayOrderId: 'order_1',
    razorpayPaymentId: 'pay_1',
    razorpayRefundId: null,
    payload: payload as unknown as Record<string, unknown>,
    receivedAt: new Date('2026-07-19T10:00:00.000Z'),
    processedAt: null,
    processingError: null,
    createdAt: new Date('2026-07-19T10:00:00.000Z'),
    updatedAt: new Date('2026-07-19T10:00:00.000Z'),
    ...overrides,
  };
}

function makeTransaction(
  overrides: Partial<PaymentTransaction> = {}
): PaymentTransaction {
  return {
    id: 'transaction_1',
    paymentId: 'payment_1',
    invoiceId: 'invoice_1',
    appointmentId: 'appointment_1',
    provider: 'razorpay_live',
    type: 'PAYMENT_CAPTURED',
    status: 'SUCCEEDED',
    razorpayOrderId: 'order_1',
    razorpayPaymentId: 'pay_1',
    razorpayRefundId: null,
    providerTransactionId: 'evt_1:PAYMENT_CAPTURED',
    amountMinor: 150000,
    currency: 'INR',
    processedAt: new Date('2026-07-19T10:10:00.000Z'),
    failureCode: null,
    failureMessage: null,
    rawPayload: makeWebhookPayload() as unknown as Record<string, unknown>,
    createdAt: new Date('2026-07-19T10:10:00.000Z'),
    updatedAt: new Date('2026-07-19T10:10:00.000Z'),
    ...overrides,
  };
}

function setupTransaction() {
  mockedGetDb.mockReturnValue({
    transaction: jest.fn(async (callback: (tx: Knex.Transaction) => unknown) =>
      callback(trx)
    ),
  } as unknown as ReturnType<typeof getDb>);
}

describe('payment webhook service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedRandomUUID.mockReturnValue(
      'webhook_event_1' as ReturnType<typeof randomUUID>
    );
    mockedValidateEnv.mockReturnValue(env);
    setupTransaction();
  });

  it('verifies Razorpay signature and stores a raw webhook event once', async () => {
    const payload = makeWebhookPayload();
    const rawBody = makeRawBody(payload as unknown as Record<string, unknown>);
    const signatureHeader = sign(rawBody);
    const storedEvent = makeWebhookEvent();

    mockedGetWebhookEventByProviderEventId.mockResolvedValue(null);
    mockedCreateWebhookEvent.mockResolvedValue(storedEvent);

    const result = await storeVerifiedRazorpayWebhook({
      rawBody,
      signatureHeader,
    });

    expect(result).toEqual({
      event: storedEvent,
      duplicate: false,
    });

    expect(mockedCreateWebhookEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'webhook_event_1',
        provider: 'razorpay_live',
        eventId: 'evt_1',
        eventType: 'payment.captured',
        status: 'RECEIVED',
        signatureHeader,
        razorpayOrderId: 'order_1',
        razorpayPaymentId: 'pay_1',
        razorpayRefundId: null,
      })
    );
  });

  it('returns the existing webhook event without storing duplicate raw events', async () => {
    const payload = makeWebhookPayload();
    const rawBody = makeRawBody(payload as unknown as Record<string, unknown>);
    const existingEvent = makeWebhookEvent({ status: 'PROCESSED' });

    mockedGetWebhookEventByProviderEventId.mockResolvedValue(existingEvent);

    const result = await storeVerifiedRazorpayWebhook({
      rawBody,
      signatureHeader: sign(rawBody),
    });

    expect(result).toEqual({
      event: existingEvent,
      duplicate: true,
    });

    expect(mockedCreateWebhookEvent).not.toHaveBeenCalled();
  });

  it('rejects invalid webhook signatures before storing anything', async () => {
    const rawBody = makeRawBody(
      makeWebhookPayload() as unknown as Record<string, unknown>
    );

    await expect(
      storeVerifiedRazorpayWebhook({
        rawBody,
        signatureHeader: '0'.repeat(64),
      })
    ).rejects.toThrow('RAZORPAY_WEBHOOK_SIGNATURE_INVALID');

    expect(mockedGetWebhookEventByProviderEventId).not.toHaveBeenCalled();
    expect(mockedCreateWebhookEvent).not.toHaveBeenCalled();
  });

  it('reconciles captured payment webhooks idempotently into paid payment, invoice, appointment, audit, and realtime events', async () => {
    const event = makeWebhookEvent();

    const paidPayment: Payment = {
      ...payment,
      status: 'SUCCEEDED',
      razorpayPaymentId: 'pay_1',
      capturedAt: expect.any(Date) as Date,
      paidAt: expect.any(Date) as Date,
      metadata: {
        ...payment.metadata,
        lastSuccessfulWebhookEventId: 'evt_1',
        lastSuccessfulWebhookEventType: 'payment.captured',
      },
    };

    const paidInvoice: Invoice = {
      ...invoice,
      status: 'PAID',
      amountPaidMinor: 150000,
      paidAt: expect.any(Date) as Date,
      metadata: {
        ...invoice.metadata,
        lastSuccessfulWebhookEventId: 'evt_1',
      },
    };

    const paidAppointment: Appointment = {
      ...appointment,
      paymentStatus: 'PAID',
    };

    const processedEvent = makeWebhookEvent({
      status: 'PROCESSED',
      processedAt: new Date('2026-07-19T10:10:00.000Z'),
    });

    mockedGetWebhookEventByIdForUpdate.mockResolvedValue(event);
    mockedGetPaymentByRazorpayPaymentIdForUpdate.mockResolvedValue(payment);
    mockedGetInvoiceByIdForUpdate.mockResolvedValue(invoice);
    mockedGetPaymentTransactionByProviderTransactionId.mockResolvedValue(null);
    mockedCreatePaymentTransaction.mockResolvedValue(makeTransaction());
    mockedUpdatePayment.mockResolvedValue(paidPayment);
    mockedUpdateInvoice.mockResolvedValue(paidInvoice);
    mockedUpdateAppointmentGlobal.mockResolvedValue(paidAppointment);
    mockedUpdateWebhookEvent.mockResolvedValue(processedEvent);

    const result = await reconcileRazorpayWebhookEvent('webhook_event_1');

    expect(result).toEqual({
      event: processedEvent,
      reconciled: true,
      duplicate: false,
      ignored: false,
      reason: null,
    });

    expect(mockedGetPaymentTransactionByProviderTransactionId).toHaveBeenCalledWith(
      'razorpay_live',
      'evt_1:PAYMENT_CAPTURED',
      trx
    );

    expect(mockedCreatePaymentTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentId: 'payment_1',
        invoiceId: 'invoice_1',
        appointmentId: 'appointment_1',
        provider: 'razorpay_live',
        type: 'PAYMENT_CAPTURED',
        status: 'SUCCEEDED',
        razorpayOrderId: 'order_1',
        razorpayPaymentId: 'pay_1',
        providerTransactionId: 'evt_1:PAYMENT_CAPTURED',
        amountMinor: 150000,
        currency: 'INR',
      }),
      trx
    );

    expect(mockedUpdatePayment).toHaveBeenCalledWith(
      'payment_1',
      expect.objectContaining({
        status: 'SUCCEEDED',
        razorpayPaymentId: 'pay_1',
        failedAt: null,
        failureCode: null,
        failureMessage: null,
      }),
      trx
    );

    expect(mockedUpdateInvoice).toHaveBeenCalledWith(
      'invoice_1',
      expect.objectContaining({
        status: 'PAID',
        amountPaidMinor: 150000,
      }),
      trx
    );

    expect(mockedUpdateAppointmentGlobal).toHaveBeenCalledWith(
      'appointment_1',
      expect.objectContaining({
        paymentStatus: 'PAID',
        invoiceId: 'invoice_1',
        paymentId: 'payment_1',
        paymentFailedAt: null,
      }),
      trx
    );

    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'provider_org_1',
        action: 'payment.captured',
        targetType: 'Payment',
        targetId: 'payment_1',
      }),
      trx
    );

    expect(mockedPublishPaymentChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentId: 'appointment_1',
        paymentId: 'payment_1',
        invoiceId: 'invoice_1',
        orgId: 'provider_org_1',
        userId: 'member_user_1',
        status: 'SUCCEEDED',
      })
    );

    expect(mockedPublishNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'member_user_1',
        title: 'Payment confirmed',
        tone: 'success',
      })
    );
  });

  it('does not create a duplicate transaction if the provider transaction id was already recorded', async () => {
    const event = makeWebhookEvent();
    const existingTransaction = makeTransaction();

    const paidPayment: Payment = {
      ...payment,
      status: 'SUCCEEDED',
      razorpayPaymentId: 'pay_1',
      capturedAt: new Date(),
      paidAt: new Date(),
    };

    const paidInvoice: Invoice = {
      ...invoice,
      status: 'PAID',
      amountPaidMinor: 150000,
      paidAt: new Date(),
    };

    const processedEvent = makeWebhookEvent({ status: 'PROCESSED' });

    mockedGetWebhookEventByIdForUpdate.mockResolvedValue(event);
    mockedGetPaymentByRazorpayPaymentIdForUpdate.mockResolvedValue(payment);
    mockedGetInvoiceByIdForUpdate.mockResolvedValue(invoice);
    mockedGetPaymentTransactionByProviderTransactionId.mockResolvedValue(
      existingTransaction
    );
    mockedUpdatePayment.mockResolvedValue(paidPayment);
    mockedUpdateInvoice.mockResolvedValue(paidInvoice);
    mockedUpdateAppointmentGlobal.mockResolvedValue(appointment);
    mockedUpdateWebhookEvent.mockResolvedValue(processedEvent);

    await reconcileRazorpayWebhookEvent('webhook_event_1');

    expect(mockedCreatePaymentTransaction).not.toHaveBeenCalled();

    expect(mockedUpdateWebhookEvent).toHaveBeenCalledWith(
      'webhook_event_1',
      expect.objectContaining({ status: 'PROCESSED' }),
      trx
    );
  });

  it('returns duplicate without side effects for already processed webhook events', async () => {
    const processedEvent = makeWebhookEvent({ status: 'PROCESSED' });

    mockedGetWebhookEventByIdForUpdate.mockResolvedValue(processedEvent);

    const result = await reconcileRazorpayWebhookEvent('webhook_event_1');

    expect(result).toEqual({
      event: processedEvent,
      reconciled: false,
      duplicate: true,
      ignored: false,
      reason: 'WEBHOOK_ALREADY_PROCESSED',
    });

    expect(mockedGetPaymentByRazorpayPaymentIdForUpdate).not.toHaveBeenCalled();
    expect(mockedUpdatePayment).not.toHaveBeenCalled();
    expect(mockedPublishPaymentChanged).not.toHaveBeenCalled();
  });

  it('updates failed payment state and notifies the member for payment.failed events', async () => {
    const failedPayload = makeWebhookPayload({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_failed_1',
            entity: 'payment',
            amount: 150000,
            currency: 'INR',
            status: 'failed',
            order_id: 'order_1',
            error_code: 'BAD_REQUEST_ERROR',
            error_description: 'Payment was declined.',
            error_reason: 'payment_failed',
          },
        },
      },
    });

    const failedEvent = makeWebhookEvent({
      eventType: 'payment.failed',
      razorpayPaymentId: 'pay_failed_1',
      payload: failedPayload as unknown as Record<string, unknown>,
    });

    const failedPayment: Payment = {
      ...payment,
      status: 'FAILED',
      razorpayPaymentId: 'pay_failed_1',
      failedAt: new Date(),
      failureCode: 'BAD_REQUEST_ERROR',
      failureMessage: 'Payment was declined.',
    };

    const failedAppointment: Appointment = {
      ...appointment,
      paymentStatus: 'FAILED',
      paymentFailedAt: new Date(),
    };

    const processedEvent = makeWebhookEvent({
      status: 'PROCESSED',
      eventType: 'payment.failed',
    });

    mockedGetWebhookEventByIdForUpdate.mockResolvedValue(failedEvent);
    mockedGetPaymentByRazorpayPaymentIdForUpdate.mockResolvedValue(payment);
    mockedGetInvoiceByIdForUpdate.mockResolvedValue(invoice);
    mockedGetPaymentTransactionByProviderTransactionId.mockResolvedValue(null);
    mockedCreatePaymentTransaction.mockResolvedValue(
      makeTransaction({
        type: 'PAYMENT_FAILED',
        status: 'FAILED',
        razorpayPaymentId: 'pay_failed_1',
        providerTransactionId: 'evt_1:PAYMENT_FAILED',
        failureCode: 'BAD_REQUEST_ERROR',
        failureMessage: 'Payment was declined.',
      })
    );
    mockedUpdatePayment.mockResolvedValue(failedPayment);
    mockedUpdateAppointmentGlobal.mockResolvedValue(failedAppointment);
    mockedUpdateWebhookEvent.mockResolvedValue(processedEvent);

    const result = await reconcileRazorpayWebhookEvent('webhook_event_1');

    expect(result.reconciled).toBe(true);
    expect(mockedUpdateInvoice).not.toHaveBeenCalled();

    expect(mockedUpdatePayment).toHaveBeenCalledWith(
      'payment_1',
      expect.objectContaining({
        status: 'FAILED',
        razorpayPaymentId: 'pay_failed_1',
        failureCode: 'BAD_REQUEST_ERROR',
        failureMessage: 'Payment was declined.',
      }),
      trx
    );

    expect(mockedUpdateAppointmentGlobal).toHaveBeenCalledWith(
      'appointment_1',
      expect.objectContaining({
        paymentStatus: 'FAILED',
        invoiceId: 'invoice_1',
        paymentId: 'payment_1',
      }),
      trx
    );

    expect(mockedPublishPaymentChanged).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'FAILED' })
    );

    expect(mockedPublishNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'member_user_1',
        title: 'Payment failed',
        tone: 'error',
      })
    );
  });

  it('updates refund state for refund.processed events', async () => {
    const refundPayload = makeWebhookPayload({
      event: 'refund.processed',
      payload: {
        refund: {
          entity: {
            id: 'rfnd_1',
            entity: 'refund',
            amount: 150000,
            currency: 'INR',
            payment_id: 'pay_1',
            status: 'processed',
          },
        },
      },
    });

    const refundEvent = makeWebhookEvent({
      eventType: 'refund.processed',
      razorpayPaymentId: 'pay_1',
      razorpayRefundId: 'rfnd_1',
      payload: refundPayload as unknown as Record<string, unknown>,
    });

    const refundedPayment: Payment = {
      ...payment,
      status: 'REFUNDED',
      razorpayPaymentId: 'pay_1',
      refundedAt: new Date(),
      metadata: {
        ...payment.metadata,
        lastRefundWebhookEventId: 'evt_1',
        razorpayRefundId: 'rfnd_1',
      },
    };

    const voidInvoice: Invoice = {
      ...invoice,
      status: 'VOID',
      metadata: {
        ...invoice.metadata,
        lastRefundWebhookEventId: 'evt_1',
      },
    };

    const refundedAppointment: Appointment = {
      ...appointment,
      paymentStatus: 'REFUNDED',
    };

    const processedEvent = makeWebhookEvent({
      status: 'PROCESSED',
      eventType: 'refund.processed',
    });

    mockedGetWebhookEventByIdForUpdate.mockResolvedValue(refundEvent);
    mockedGetPaymentByRazorpayPaymentIdForUpdate.mockResolvedValue(payment);
    mockedGetInvoiceByIdForUpdate.mockResolvedValue(invoice);
    mockedGetPaymentTransactionByProviderTransactionId.mockResolvedValue(null);
    mockedCreatePaymentTransaction.mockResolvedValue(
      makeTransaction({
        type: 'REFUND_PROCESSED',
        razorpayRefundId: 'rfnd_1',
        providerTransactionId: 'evt_1:REFUND_PROCESSED',
      })
    );
    mockedUpdatePayment.mockResolvedValue(refundedPayment);
    mockedUpdateInvoice.mockResolvedValue(voidInvoice);
    mockedUpdateAppointmentGlobal.mockResolvedValue(refundedAppointment);
    mockedUpdateWebhookEvent.mockResolvedValue(processedEvent);

    const result = await reconcileRazorpayWebhookEvent('webhook_event_1');

    expect(result.reconciled).toBe(true);

    expect(mockedUpdatePayment).toHaveBeenCalledWith(
      'payment_1',
      expect.objectContaining({
        status: 'REFUNDED',
      }),
      trx
    );

    expect(mockedUpdateInvoice).toHaveBeenCalledWith(
      'invoice_1',
      expect.objectContaining({ status: 'VOID' }),
      trx
    );

    expect(mockedUpdateAppointmentGlobal).toHaveBeenCalledWith(
      'appointment_1',
      expect.objectContaining({ paymentStatus: 'REFUNDED' }),
      trx
    );
  });

  it('ignores unhandled webhook event types without payment side effects', async () => {
    const unknownEvent = makeWebhookEvent({ eventType: 'payment.authorized' });

    const ignoredEvent = makeWebhookEvent({
      eventType: 'payment.authorized',
      status: 'IGNORED',
      processingError: 'UNHANDLED_WEBHOOK_EVENT:payment.authorized',
    });

    mockedGetWebhookEventByIdForUpdate.mockResolvedValue(unknownEvent);
    mockedGetPaymentByRazorpayPaymentIdForUpdate.mockResolvedValue(payment);
    mockedGetInvoiceByIdForUpdate.mockResolvedValue(invoice);
    mockedUpdateWebhookEvent.mockResolvedValue(ignoredEvent);

    const result = await reconcileRazorpayWebhookEvent('webhook_event_1');

    expect(result).toEqual({
      event: ignoredEvent,
      reconciled: false,
      duplicate: false,
      ignored: true,
      reason: 'UNHANDLED_WEBHOOK_EVENT:payment.authorized',
    });

    expect(mockedUpdatePayment).not.toHaveBeenCalled();
    expect(mockedUpdateInvoice).not.toHaveBeenCalled();
    expect(mockedUpdateAppointmentGlobal).not.toHaveBeenCalled();
    expect(mockedPublishPaymentChanged).not.toHaveBeenCalled();
  });

  it('ignores webhook events that cannot be matched to a payment', async () => {
    const event = makeWebhookEvent();

    const ignoredEvent = makeWebhookEvent({
      status: 'IGNORED',
      processingError: 'PAYMENT_NOT_FOUND_FOR_WEBHOOK',
    });

    mockedGetWebhookEventByIdForUpdate.mockResolvedValue(event);
    mockedGetPaymentByRazorpayPaymentIdForUpdate.mockResolvedValue(null);
    mockedGetPaymentByRazorpayOrderIdForUpdate.mockResolvedValue(null);
    mockedUpdateWebhookEvent.mockResolvedValue(ignoredEvent);

    const result = await reconcileRazorpayWebhookEvent('webhook_event_1');

    expect(result).toEqual({
      event: ignoredEvent,
      reconciled: false,
      duplicate: false,
      ignored: true,
      reason: 'PAYMENT_NOT_FOUND_FOR_WEBHOOK',
    });

    expect(mockedGetInvoiceByIdForUpdate).not.toHaveBeenCalled();
    expect(mockedUpdatePayment).not.toHaveBeenCalled();
  });

  it('stores and reconciles a verified webhook in one production endpoint flow', async () => {
    const payload = makeWebhookPayload({
      id: 'evt_store_reconcile',
    });

    const rawBody = makeRawBody(payload as unknown as Record<string, unknown>);

    const receivedEvent = makeWebhookEvent({
      id: 'webhook_event_1',
      eventId: 'evt_store_reconcile',
      payload: payload as unknown as Record<string, unknown>,
    });

    const processedEvent: WebhookEvent = {
      ...receivedEvent,
      status: 'PROCESSED',
      processedAt: new Date('2026-07-19T10:10:00.000Z'),
    };

    const paidPayment: Payment = {
      ...payment,
      status: 'SUCCEEDED',
      razorpayPaymentId: 'pay_1',
      capturedAt: new Date(),
      paidAt: new Date(),
    };

    const paidInvoice: Invoice = {
      ...invoice,
      status: 'PAID',
      amountPaidMinor: 150000,
      paidAt: new Date(),
    };

    mockedGetWebhookEventByProviderEventId.mockResolvedValue(null);
    mockedCreateWebhookEvent.mockResolvedValue(receivedEvent);
    mockedGetWebhookEventByIdForUpdate.mockResolvedValue(receivedEvent);
    mockedGetPaymentByRazorpayPaymentIdForUpdate.mockResolvedValue(payment);
    mockedGetInvoiceByIdForUpdate.mockResolvedValue(invoice);
    mockedGetPaymentTransactionByProviderTransactionId.mockResolvedValue(null);
    mockedCreatePaymentTransaction.mockResolvedValue(makeTransaction());
    mockedUpdatePayment.mockResolvedValue(paidPayment);
    mockedUpdateInvoice.mockResolvedValue(paidInvoice);
    mockedUpdateAppointmentGlobal.mockResolvedValue(appointment);
    mockedUpdateWebhookEvent.mockResolvedValue(processedEvent);

    const result = await storeAndReconcileVerifiedRazorpayWebhook({
      rawBody,
      signatureHeader: sign(rawBody),
    });

    expect(result.reconciled).toBe(true);
    expect(mockedCreateWebhookEvent).toHaveBeenCalledTimes(1);

    expect(mockedUpdateWebhookEvent).toHaveBeenCalledWith(
      'webhook_event_1',
      expect.objectContaining({ status: 'PROCESSED' }),
      trx
    );
  });
});