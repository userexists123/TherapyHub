import type { Knex } from 'knex';

jest.mock('crypto', () => ({
  randomUUID: jest
    .fn()
    .mockReturnValueOnce('invoice_1')
    .mockReturnValueOnce('payment_1')
    .mockReturnValue('transaction_1'),
}));

jest.mock('../../src/config/env', () => ({
  validateEnv: jest.fn(),
}));

jest.mock('../../src/db/knex', () => ({
  getDb: jest.fn(),
}));

jest.mock('../../src/lib/redisLock', () => ({
  acquireRedisLock: jest.fn(),
  releaseRedisLock: jest.fn(),
}));

jest.mock('../../src/models/appointment.model', () => ({
  getAppointmentByIdForMemberMembership: jest.fn(),
  getAppointmentByIdForMemberMembershipForUpdate: jest.fn(),
  updateAppointmentForMemberMembership: jest.fn(),
}));

jest.mock('../../src/models/payment.model', () => ({
  createInvoice: jest.fn(),
  createPayment: jest.fn(),
  createPaymentTransaction: jest.fn(),
  getAppointmentPaymentSummary: jest.fn(),
  getInvoiceByAppointmentIdForUpdate: jest.fn(),
  getPaymentByAppointmentIdForUpdate: jest.fn(),
  updateInvoice: jest.fn(),
  updatePayment: jest.fn(),
}));

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: jest.fn(),
}));

jest.mock('../../src/realtime/publishers', () => ({
  publishNotification: jest.fn(),
  publishPaymentChanged: jest.fn(),
}));

jest.mock('../../src/services/paymentGateway.service', () => ({
  createPaymentGateway: jest.fn(),
}));

import { randomUUID } from 'crypto';
import { validateEnv, type ValidatedEnv } from '../../src/config/env';
import { getDb } from '../../src/db/knex';
import { acquireRedisLock, releaseRedisLock } from '../../src/lib/redisLock';
import {
  getAppointmentByIdForMemberMembership,
  getAppointmentByIdForMemberMembershipForUpdate,
  updateAppointmentForMemberMembership,
  type Appointment,
} from '../../src/models/appointment.model';
import {
  createInvoice,
  createPayment,
  createPaymentTransaction,
  getAppointmentPaymentSummary,
  getInvoiceByAppointmentIdForUpdate,
  getPaymentByAppointmentIdForUpdate,
  updateInvoice,
  updatePayment,
  type AppointmentPaymentSummary,
  type Invoice,
  type Payment,
} from '../../src/models/payment.model';
import { writeAuditLog } from '../../src/services/auditLog.service';
import {
  publishNotification,
  publishPaymentChanged,
} from '../../src/realtime/publishers';
import { createPaymentGateway } from '../../src/services/paymentGateway.service';
import {
  createSelfPayCheckoutForAppointment,
  getAppointmentPaymentStatusForMember,
} from '../../src/services/payment.service';

const mockedRandomUUID = jest.mocked(randomUUID);
const mockedValidateEnv = jest.mocked(validateEnv);
const mockedGetDb = jest.mocked(getDb);
const mockedAcquireRedisLock = jest.mocked(acquireRedisLock);
const mockedReleaseRedisLock = jest.mocked(releaseRedisLock);
const mockedGetAppointmentByIdForMemberMembership = jest.mocked(
  getAppointmentByIdForMemberMembership
);
const mockedGetAppointmentByIdForMemberMembershipForUpdate = jest.mocked(
  getAppointmentByIdForMemberMembershipForUpdate
);
const mockedUpdateAppointmentForMemberMembership = jest.mocked(
  updateAppointmentForMemberMembership
);
const mockedCreateInvoice = jest.mocked(createInvoice);
const mockedCreatePayment = jest.mocked(createPayment);
const mockedCreatePaymentTransaction = jest.mocked(createPaymentTransaction);
const mockedGetAppointmentPaymentSummary = jest.mocked(
  getAppointmentPaymentSummary
);
const mockedGetInvoiceByAppointmentIdForUpdate = jest.mocked(
  getInvoiceByAppointmentIdForUpdate
);
const mockedGetPaymentByAppointmentIdForUpdate = jest.mocked(
  getPaymentByAppointmentIdForUpdate
);
const mockedUpdateInvoice = jest.mocked(updateInvoice);
const mockedUpdatePayment = jest.mocked(updatePayment);
const mockedWriteAuditLog = jest.mocked(writeAuditLog);
const mockedPublishNotification = jest.mocked(publishNotification);
const mockedPublishPaymentChanged = jest.mocked(publishPaymentChanged);
const mockedCreatePaymentGateway = jest.mocked(createPaymentGateway);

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

const trx = {} as Knex.Transaction;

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
  paymentStatus: 'PENDING',
  invoiceId: null,
  paymentId: null,
  paymentRequiredAt: null,
  paymentCompletedAt: null,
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
  status: 'DRAFT',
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
  status: 'REQUIRES_CHECKOUT',
  amountMinor: 150000,
  currency: 'INR',
  razorpayOrderId: null,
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

const openInvoice: Invoice = {
  ...invoice,
  status: 'OPEN',
  metadata: {
    ...invoice.metadata,
    razorpayOrderId: 'order_1',
  },
};

const checkoutPayment: Payment = {
  ...payment,
  status: 'CHECKOUT_CREATED',
  razorpayOrderId: 'order_1',
  metadata: {
    ...payment.metadata,
    razorpayOrder: {
      id: 'order_1',
    },
  },
};

const appointmentWithPayment: Appointment = {
  ...appointment,
  invoiceId: 'invoice_1',
  paymentId: 'payment_1',
  paymentStatus: 'PENDING',
  paymentRequiredAt: new Date('2026-07-19T10:05:00.000Z'),
};

function setupTransaction() {
  mockedGetDb.mockReturnValue({
    transaction: jest.fn(async (callback: (tx: Knex.Transaction) => unknown) =>
      callback(trx)
    ),
  } as unknown as ReturnType<typeof getDb>);
}

describe('payment service checkout and state visibility', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockedRandomUUID
      .mockReturnValueOnce('invoice_1' as ReturnType<typeof randomUUID>)
      .mockReturnValueOnce('payment_1' as ReturnType<typeof randomUUID>)
      .mockReturnValue('transaction_1' as ReturnType<typeof randomUUID>);

    mockedValidateEnv.mockReturnValue(env);

    mockedAcquireRedisLock.mockResolvedValue({
      key: 'payment:checkout:appointment_1',
      token: 'lock-token',
    });

    mockedReleaseRedisLock.mockResolvedValue(undefined);

    setupTransaction();

    mockedGetAppointmentByIdForMemberMembershipForUpdate.mockResolvedValue(
      appointment
    );

    mockedGetInvoiceByAppointmentIdForUpdate.mockResolvedValue(null);

    mockedGetPaymentByAppointmentIdForUpdate
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(payment);

    mockedCreateInvoice.mockResolvedValue(invoice);
    mockedCreatePayment.mockResolvedValue(payment);

    mockedCreatePaymentGateway.mockReturnValue({
      provider: 'razorpay_live',
      createOrder: jest.fn().mockResolvedValue({
        provider: 'razorpay_live',
        keyId: 'rzp_live_key',
        orderId: 'order_1',
        amountMinor: 150000,
        currency: 'INR',
        receipt: 'th_payment_1',
        notes: {
          appointmentId: 'appointment_1',
          invoiceId: 'invoice_1',
          paymentId: 'payment_1',
          providerOrgId: 'provider_org_1',
          recipientUserId: 'member_user_1',
          recipientMembershipId: 'member_membership_1',
        },
        raw: {
          id: 'order_1',
        },
      }),
    });

    mockedUpdateInvoice.mockResolvedValue(openInvoice);
    mockedUpdatePayment.mockResolvedValue(checkoutPayment);

    mockedCreatePaymentTransaction.mockResolvedValue({
      id: 'transaction_1',
      paymentId: 'payment_1',
      invoiceId: 'invoice_1',
      appointmentId: 'appointment_1',
      provider: 'razorpay_live',
      type: 'ORDER_CREATED',
      status: 'SUCCEEDED',
      razorpayOrderId: 'order_1',
      razorpayPaymentId: null,
      razorpayRefundId: null,
      providerTransactionId: 'order_1',
      amountMinor: 150000,
      currency: 'INR',
      processedAt: new Date(),
      failureCode: null,
      failureMessage: null,
      rawPayload: {
        id: 'order_1',
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    mockedUpdateAppointmentForMemberMembership.mockResolvedValue(
      appointmentWithPayment
    );
  });

  it('creates invoice, payment, Razorpay order, transaction, appointment payment state, audit, and realtime events for self-pay checkout', async () => {
    const result = await createSelfPayCheckoutForAppointment({
      userId: 'member_user_1',
      userEmail: 'member@example.com',
      memberMembershipId: 'member_membership_1',
      appointmentId: 'appointment_1',
    });

    expect(result.appointment).toBe(appointmentWithPayment);
    expect(result.invoice).toBe(openInvoice);
    expect(result.payment).toBe(checkoutPayment);

    expect(result.checkout).toEqual(
      expect.objectContaining({
        provider: 'razorpay_live',
        keyId: 'rzp_live_key',
        orderId: 'order_1',
        amountMinor: 150000,
        currency: 'INR',
        name: 'TherapyHub',
        description: 'TherapyHub self-pay appointment appointment_1',
        prefill: {
          email: 'member@example.com',
        },
      })
    );

    expect(mockedCreateInvoice).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'invoice_1',
        appointmentId: 'appointment_1',
        customerUserId: 'member_user_1',
        customerMembershipId: 'member_membership_1',
        type: 'SELF_PAY',
        status: 'DRAFT',
        totalAmountMinor: 150000,
        currency: 'INR',
      }),
      trx
    );

    expect(mockedCreatePayment).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'payment_1',
        invoiceId: 'invoice_1',
        appointmentId: 'appointment_1',
        provider: 'razorpay_live',
        status: 'REQUIRES_CHECKOUT',
        amountMinor: 150000,
      }),
      trx
    );

    expect(mockedUpdatePayment).toHaveBeenCalledWith(
      'payment_1',
      expect.objectContaining({
        status: 'CHECKOUT_CREATED',
        razorpayOrderId: 'order_1',
      }),
      trx
    );

    expect(mockedUpdateAppointmentForMemberMembership).toHaveBeenCalledWith(
      'member_membership_1',
      'appointment_1',
      expect.objectContaining({
        invoiceId: 'invoice_1',
        paymentId: 'payment_1',
        paymentStatus: 'PENDING',
        paymentFailedAt: null,
      }),
      trx
    );

    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'provider_org_1',
        action: 'payment.order_created',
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
        status: 'CHECKOUT_CREATED',
      })
    );

    expect(mockedPublishNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'member_user_1',
        title: 'Payment checkout ready',
        tone: 'info',
      })
    );

    expect(mockedReleaseRedisLock).toHaveBeenCalledWith({
      key: 'payment:checkout:appointment_1',
      token: 'lock-token',
    });
  });

  it('returns an existing checkout order without creating a duplicate Razorpay order', async () => {
    const existingPayment: Payment = {
      ...checkoutPayment,
      status: 'CHECKOUT_CREATED',
      razorpayOrderId: 'order_existing',
    };

    mockedGetPaymentByAppointmentIdForUpdate.mockReset();
    mockedGetPaymentByAppointmentIdForUpdate.mockResolvedValue(existingPayment);

    const gatewayCreateOrder = jest.fn();

    mockedCreatePaymentGateway.mockReturnValue({
      provider: 'razorpay_live',
      createOrder: gatewayCreateOrder,
    });

    const result = await createSelfPayCheckoutForAppointment({
      userId: 'member_user_1',
      userEmail: 'member@example.com',
      memberMembershipId: 'member_membership_1',
      appointmentId: 'appointment_1',
    });

    expect(result.payment).toBe(existingPayment);
    expect(result.checkout.orderId).toBe('order_existing');
    expect(gatewayCreateOrder).not.toHaveBeenCalled();
    expect(mockedCreatePaymentTransaction).not.toHaveBeenCalled();
    expect(mockedUpdatePayment).not.toHaveBeenCalled();
  });

  it('rejects checkout when a concurrent lock cannot be acquired', async () => {
    mockedAcquireRedisLock.mockResolvedValue(null);

    await expect(
      createSelfPayCheckoutForAppointment({
        userId: 'member_user_1',
        userEmail: 'member@example.com',
        memberMembershipId: 'member_membership_1',
        appointmentId: 'appointment_1',
      })
    ).rejects.toThrow('PAYMENT_CHECKOUT_LOCK_BUSY');

    expect(mockedCreatePaymentGateway).not.toHaveBeenCalled();
    expect(mockedReleaseRedisLock).not.toHaveBeenCalled();
  });

  it('rejects checkout for org-benefit funded appointments', async () => {
    mockedGetAppointmentByIdForMemberMembershipForUpdate.mockResolvedValue({
      ...appointment,
      bookingFundingType: 'ORG_BENEFIT',
      benefitEnrollmentId: 'enrollment_1',
      sponsorOrgId: 'consumer_org_1',
      paymentStatus: 'NOT_REQUIRED',
    });

    await expect(
      createSelfPayCheckoutForAppointment({
        userId: 'member_user_1',
        userEmail: 'member@example.com',
        memberMembershipId: 'member_membership_1',
        appointmentId: 'appointment_1',
      })
    ).rejects.toThrow('PAYMENT_NOT_REQUIRED');

    expect(mockedCreateInvoice).not.toHaveBeenCalled();
    expect(mockedCreatePayment).not.toHaveBeenCalled();
  });

  it('rejects checkout for already-paid appointments', async () => {
    mockedGetAppointmentByIdForMemberMembershipForUpdate.mockResolvedValue({
      ...appointment,
      paymentStatus: 'PAID',
    });

    await expect(
      createSelfPayCheckoutForAppointment({
        userId: 'member_user_1',
        userEmail: 'member@example.com',
        memberMembershipId: 'member_membership_1',
        appointmentId: 'appointment_1',
      })
    ).rejects.toThrow('PAYMENT_ALREADY_COMPLETED');
  });

  it('returns member-scoped payment status for personal appointments', async () => {
    const summary: AppointmentPaymentSummary = {
      appointmentId: 'appointment_1',
      invoice,
      payment: checkoutPayment,
      latestTransaction: null,
    };

    mockedGetAppointmentByIdForMemberMembership.mockResolvedValue(
      appointmentWithPayment
    );

    mockedGetAppointmentPaymentSummary.mockResolvedValue(summary);

    const result = await getAppointmentPaymentStatusForMember({
      memberMembershipId: 'member_membership_1',
      appointmentId: 'appointment_1',
    });

    expect(result).toEqual({
      appointment: appointmentWithPayment,
      paymentSummary: summary,
    });

    expect(mockedGetAppointmentByIdForMemberMembership).toHaveBeenCalledWith(
      'member_membership_1',
      'appointment_1'
    );
  });

  it('does not expose payment status for benefit-funded appointments', async () => {
    mockedGetAppointmentByIdForMemberMembership.mockResolvedValue({
      ...appointment,
      bookingFundingType: 'ORG_BENEFIT',
      paymentStatus: 'NOT_REQUIRED',
    });

    await expect(
      getAppointmentPaymentStatusForMember({
        memberMembershipId: 'member_membership_1',
        appointmentId: 'appointment_1',
      })
    ).rejects.toThrow('PAYMENT_NOT_REQUIRED');

    expect(mockedGetAppointmentPaymentSummary).not.toHaveBeenCalled();
  });
});