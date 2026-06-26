import { randomUUID } from 'crypto';
import type { Knex } from 'knex';
import { validateEnv } from '../config/env';
import { getDb } from '../db/knex';
import {
  getAppointmentByIdForMemberMembership,
  getAppointmentByIdForMemberMembershipForUpdate,
  updateAppointmentForMemberMembership,
  type Appointment,
} from '../models/appointment.model';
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
} from '../models/payment.model';
import {
  acquireRedisLock,
  releaseRedisLock,
} from '../lib/redisLock';
import { writeAuditLog } from './auditLog.service';
import { publishNotification, publishPaymentChanged } from '../realtime/publishers';
import { createPaymentGateway } from './paymentGateway.service';
import type { RazorpayCheckoutOrder } from '../types/payment';

const PAYMENT_CHECKOUT_LOCK_TTL_MS = 10000;
const PAYMENT_CHECKOUT_LOCK_WAIT_MS = 2500;

const CHECKOUT_ALLOWED_PAYMENT_STATUSES = new Set([
  'REQUIRES_CHECKOUT',
  'CHECKOUT_CREATED',
  'FAILED',
]);

const CHECKOUT_BLOCKED_APPOINTMENT_STATUSES = new Set([
  'declined',
  'cancelled',
  'completed',
  'no_show',
]);

export type SelfPayCheckoutResult = {
  appointment: Appointment;
  invoice: Invoice;
  payment: Payment;
  checkout: {
    provider: 'razorpay_test' | 'razorpay_live';
    keyId: string;
    orderId: string;
    amountMinor: number;
    currency: string;
    name: string;
    description: string;
    receipt: string;
    notes: Record<string, string>;
    prefill: {
      email: string;
    };
  };
};

export type AppointmentPaymentStatusResult = {
  appointment: Appointment;
  paymentSummary: AppointmentPaymentSummary;
};

function createPaymentCheckoutLockKey(appointmentId: string) {
  return `payment:checkout:${appointmentId}`;
}

function createInvoiceNumber(now: Date, invoiceId: string) {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const suffix = invoiceId.replace(/-/g, '').slice(0, 12).toUpperCase();

  return `INV-${year}${month}-${suffix}`;
}

function createRazorpayReceipt(paymentId: string) {
  return `th_${paymentId.replace(/-/g, '').slice(0, 32)}`;
}

function assertCheckoutAllowed(appointment: Appointment) {
  if (appointment.bookingFundingType !== 'PERSONAL') {
    throw new Error('PAYMENT_NOT_REQUIRED');
  }

  if (appointment.paymentStatus === 'PAID') {
    throw new Error('PAYMENT_ALREADY_COMPLETED');
  }

  if (appointment.paymentStatus === 'NOT_REQUIRED') {
    throw new Error('PAYMENT_NOT_REQUIRED');
  }

  if (CHECKOUT_BLOCKED_APPOINTMENT_STATUSES.has(appointment.status)) {
    throw new Error('APPOINTMENT_STATUS_INVALID');
  }
}

function assertExistingPaymentCanStartCheckout(payment: Payment) {
  if (payment.status === 'SUCCEEDED' || payment.status === 'CAPTURED') {
    throw new Error('PAYMENT_ALREADY_COMPLETED');
  }

  if (!CHECKOUT_ALLOWED_PAYMENT_STATUSES.has(payment.status)) {
    throw new Error('PAYMENT_CHECKOUT_STATUS_INVALID');
  }
}

function buildCheckoutPayload(input: {
  appointment: Appointment;
  payment: Payment;
  order: RazorpayCheckoutOrder;
  customerEmail: string;
}): SelfPayCheckoutResult['checkout'] {
  return {
    provider: input.order.provider,
    keyId: input.order.keyId,
    orderId: input.order.orderId,
    amountMinor: input.order.amountMinor,
    currency: input.order.currency,
    name: 'TherapyHub',
    description: `TherapyHub self-pay appointment ${input.appointment.id}`,
    receipt: input.order.receipt,
    notes: input.order.notes,
    prefill: {
      email: input.customerEmail,
    },
  };
}

async function ensureSelfPayInvoice(input: {
  appointment: Appointment;
  amountMinor: number;
  currency: string;
  now: Date;
  trx: Knex.Transaction;
}): Promise<Invoice> {
  const existingInvoice = await getInvoiceByAppointmentIdForUpdate(
    input.appointment.id,
    input.trx
  );

  if (existingInvoice) {
    return existingInvoice;
  }

  const invoiceId = randomUUID();

  return createInvoice(
    {
      id: invoiceId,
      invoiceNumber: createInvoiceNumber(input.now, invoiceId),
      providerOrgId: input.appointment.orgId,
      appointmentId: input.appointment.id,
      customerUserId: input.appointment.recipientUserId,
      customerMembershipId: input.appointment.recipientMembershipId,
      customerOrgId: null,
      sponsorOrgId: null,
      type: 'SELF_PAY',
      status: 'DRAFT',
      currency: input.currency,
      subtotalAmountMinor: input.amountMinor,
      discountAmountMinor: 0,
      taxAmountMinor: 0,
      totalAmountMinor: input.amountMinor,
      amountPaidMinor: 0,
      dueAt: null,
      paidAt: null,
      voidedAt: null,
      metadata: {
        source: 'self_pay_checkout',
        appointmentId: input.appointment.id,
      },
      createdAt: input.now,
      updatedAt: input.now,
    },
    input.trx
  );
}

async function ensureSelfPayPayment(input: {
  appointment: Appointment;
  invoice: Invoice;
  amountMinor: number;
  currency: string;
  provider: 'razorpay_test' | 'razorpay_live';
  now: Date;
  trx: Knex.Transaction;
}): Promise<Payment> {
  const existingPayment = await getPaymentByAppointmentIdForUpdate(
    input.appointment.id,
    input.trx
  );

  if (existingPayment) {
    assertExistingPaymentCanStartCheckout(existingPayment);
    return existingPayment;
  }

  return createPayment(
    {
      id: randomUUID(),
      invoiceId: input.invoice.id,
      appointmentId: input.appointment.id,
      providerOrgId: input.appointment.orgId,
      recipientUserId: input.appointment.recipientUserId,
      recipientMembershipId: input.appointment.recipientMembershipId,
      provider: input.provider,
      status: 'REQUIRES_CHECKOUT',
      amountMinor: input.amountMinor,
      currency: input.currency,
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
        appointmentId: input.appointment.id,
      },
      createdAt: input.now,
      updatedAt: input.now,
    },
    input.trx
  );
}

async function prepareCheckoutRecords(input: {
  memberMembershipId: string;
  appointmentId: string;
}): Promise<{
  appointment: Appointment;
  invoice: Invoice;
  payment: Payment;
}> {
  const env = validateEnv();
  const now = new Date();

  return getDb().transaction(async (trx: Knex.Transaction) => {
    const appointment = await getAppointmentByIdForMemberMembershipForUpdate(
      input.memberMembershipId,
      input.appointmentId,
      trx
    );

    if (!appointment) {
      throw new Error('APPOINTMENT_NOT_FOUND');
    }

    assertCheckoutAllowed(appointment);

    const invoice = await ensureSelfPayInvoice({
      appointment,
      amountMinor: env.SELF_PAY_APPOINTMENT_AMOUNT_MINOR,
      currency: env.PAYMENT_CURRENCY,
      now,
      trx,
    });

    const payment = await ensureSelfPayPayment({
      appointment,
      invoice,
      amountMinor: env.SELF_PAY_APPOINTMENT_AMOUNT_MINOR,
      currency: env.PAYMENT_CURRENCY,
      provider: env.PAYMENT_GATEWAY_PROVIDER,
      now,
      trx,
    });

    return {
      appointment,
      invoice,
      payment,
    };
  });
}

export async function createSelfPayCheckoutForAppointment(input: {
  userId: string;
  userEmail: string;
  memberMembershipId: string;
  appointmentId: string;
}): Promise<SelfPayCheckoutResult> {
  const lock = await acquireRedisLock(
    createPaymentCheckoutLockKey(input.appointmentId),
    {
      ttlMs: PAYMENT_CHECKOUT_LOCK_TTL_MS,
      waitMs: PAYMENT_CHECKOUT_LOCK_WAIT_MS,
    }
  );

  if (!lock) {
    throw new Error('PAYMENT_CHECKOUT_LOCK_BUSY');
  }

  try {
    const env = validateEnv();
    const gateway = createPaymentGateway(env);
    const prepared = await prepareCheckoutRecords({
      memberMembershipId: input.memberMembershipId,
      appointmentId: input.appointmentId,
    });

    if (
      prepared.payment.razorpayOrderId &&
      prepared.payment.status === 'CHECKOUT_CREATED'
    ) {
      const checkout = buildCheckoutPayload({
        appointment: prepared.appointment,
        payment: prepared.payment,
        order: {
          provider: prepared.payment.provider,
          keyId: env.RAZORPAY_KEY_ID,
          orderId: prepared.payment.razorpayOrderId,
          amountMinor: prepared.payment.amountMinor,
          currency: prepared.payment.currency,
          receipt: createRazorpayReceipt(prepared.payment.id),
          notes: {
            appointmentId: prepared.appointment.id,
            invoiceId: prepared.invoice.id,
            paymentId: prepared.payment.id,
            providerOrgId: prepared.appointment.orgId,
            recipientMembershipId: prepared.appointment.recipientMembershipId,
          },
          raw: {},
        },
        customerEmail: input.userEmail,
      });

      return {
        appointment: prepared.appointment,
        invoice: prepared.invoice,
        payment: prepared.payment,
        checkout,
      };
    }

    const receipt = createRazorpayReceipt(prepared.payment.id);

    const order = await gateway.createOrder({
      amountMinor: prepared.payment.amountMinor,
      currency: prepared.payment.currency,
      receipt,
      notes: {
        appointmentId: prepared.appointment.id,
        invoiceId: prepared.invoice.id,
        paymentId: prepared.payment.id,
        providerOrgId: prepared.appointment.orgId,
        recipientUserId: prepared.appointment.recipientUserId,
        recipientMembershipId: prepared.appointment.recipientMembershipId,
      },
    });

    const result = await getDb().transaction(
      async (trx: Knex.Transaction): Promise<SelfPayCheckoutResult> => {
        const lockedPayment = await getPaymentByAppointmentIdForUpdate(
          prepared.appointment.id,
          trx
        );

        if (!lockedPayment) {
          throw new Error('PAYMENT_NOT_FOUND');
        }

        assertExistingPaymentCanStartCheckout(lockedPayment);

        const updatedInvoice = await updateInvoice(
          prepared.invoice.id,
          {
            status: 'OPEN',
            metadata: {
              ...prepared.invoice.metadata,
              razorpayOrderId: order.orderId,
            },
          },
          trx
        );

        if (!updatedInvoice) {
          throw new Error('INVOICE_NOT_FOUND');
        }

        const updatedPayment = await updatePayment(
          lockedPayment.id,
          {
            status: 'CHECKOUT_CREATED',
            razorpayOrderId: order.orderId,
            checkoutUrl: null,
            checkoutExpiresAt: null,
            failureCode: null,
            failureMessage: null,
            metadata: {
              ...lockedPayment.metadata,
              razorpayOrder: order.raw,
            },
          },
          trx
        );

        if (!updatedPayment) {
          throw new Error('PAYMENT_NOT_FOUND');
        }

        await createPaymentTransaction(
          {
            id: randomUUID(),
            paymentId: updatedPayment.id,
            invoiceId: updatedInvoice.id,
            appointmentId: prepared.appointment.id,
            provider: updatedPayment.provider,
            type: 'ORDER_CREATED',
            status: 'SUCCEEDED',
            razorpayOrderId: order.orderId,
            razorpayPaymentId: null,
            razorpayRefundId: null,
            providerTransactionId: order.orderId,
            amountMinor: updatedPayment.amountMinor,
            currency: updatedPayment.currency,
            processedAt: new Date(),
            failureCode: null,
            failureMessage: null,
            rawPayload: order.raw,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          trx
        );

        const updatedAppointment = await updateAppointmentForMemberMembership(
          prepared.appointment.recipientMembershipId,
          prepared.appointment.id,
          {
            invoiceId: updatedInvoice.id,
            paymentId: updatedPayment.id,
            paymentStatus: 'PENDING',
            paymentRequiredAt: prepared.appointment.paymentRequiredAt ?? new Date(),
            paymentFailedAt: null,
          },
          trx
        );

        if (!updatedAppointment) {
          throw new Error('APPOINTMENT_NOT_FOUND');
        }

        await writeAuditLog(
          {
            orgId: prepared.appointment.orgId,
            actor: {
              userId: input.userId,
              membershipId: input.memberMembershipId,
            },
            action: 'payment.order_created',
            targetType: 'Payment',
            targetId: updatedPayment.id,
            metadata: {
              appointmentId: updatedAppointment.id,
              invoiceId: updatedInvoice.id,
              razorpayOrderId: order.orderId,
              amountMinor: updatedPayment.amountMinor,
              currency: updatedPayment.currency,
              provider: updatedPayment.provider,
            },
          },
          trx
        );

        return {
          appointment: updatedAppointment,
          invoice: updatedInvoice,
          payment: updatedPayment,
          checkout: buildCheckoutPayload({
            appointment: updatedAppointment,
            payment: updatedPayment,
            order,
            customerEmail: input.userEmail,
          }),
        };
      }
    );

    publishPaymentChanged({
      appointmentId: result.appointment.id,
      paymentId: result.payment.id,
      invoiceId: result.invoice.id,
      orgId: result.appointment.orgId,
      userId: result.appointment.recipientUserId,
      status: result.payment.status,
      actor: {
        userId: input.userId,
        membershipId: input.memberMembershipId,
        orgId: null,
      },
    });

    publishNotification({
      userId: result.appointment.recipientUserId,
      providerOrgId: result.appointment.orgId,
      therapistId: result.appointment.therapistId,
      appointmentId: result.appointment.id,
      title: 'Payment checkout ready',
      message: 'Complete your self-pay appointment payment through Razorpay.',
      tone: 'info',
      href: '/appointments',
      actor: {
        userId: input.userId,
        membershipId: input.memberMembershipId,
        orgId: null,
      },
    });

    return result;
  } finally {
    await releaseRedisLock(lock);
  }
}

export async function getAppointmentPaymentStatusForMember(input: {
  memberMembershipId: string;
  appointmentId: string;
}): Promise<AppointmentPaymentStatusResult> {
  const appointment = await getAppointmentByIdForMemberMembership(
    input.memberMembershipId,
    input.appointmentId
  );

  if (!appointment) {
    throw new Error('APPOINTMENT_NOT_FOUND');
  }

  if (appointment.bookingFundingType !== 'PERSONAL') {
    throw new Error('PAYMENT_NOT_REQUIRED');
  }

  const paymentSummary = await getAppointmentPaymentSummary(appointment.id);

  return {
    appointment,
    paymentSummary,
  };
}