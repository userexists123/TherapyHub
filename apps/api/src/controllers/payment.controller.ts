import type { Request, Response } from 'express';
import {
  badRequest,
  conflict,
  forbidden,
  internalServerError,
  notFound,
} from '../utils/authResponses';
import { getActiveOrgContext } from '../utils/orgContext';
import {
  createSelfPayCheckoutForAppointment,
  getAppointmentPaymentStatusForMember,
} from '../services/payment.service';
import { storeAndReconcileVerifiedRazorpayWebhook } from '../services/paymentWebhook.service';

function parseAppointmentId(req: Request) {
  const appointmentId = req.params.appointmentId;

  if (!appointmentId?.trim()) {
    throw new Error('APPOINTMENT_ID_REQUIRED');
  }

  return appointmentId.trim();
}

function handlePaymentError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : 'UNKNOWN_ERROR';

  switch (message) {
    case 'APPOINTMENT_ID_REQUIRED':
      return badRequest(res, 'appointmentId is required.', 'VALIDATION_ERROR');

    case 'APPOINTMENT_NOT_FOUND':
      return notFound(res, 'Appointment not found.', 'APPOINTMENT_NOT_FOUND');

    case 'PAYMENT_NOT_REQUIRED':
      return conflict(
        res,
        'Payment is not required for this appointment.',
        'PAYMENT_NOT_REQUIRED'
      );

    case 'PAYMENT_ALREADY_COMPLETED':
      return conflict(
        res,
        'Payment is already completed for this appointment.',
        'PAYMENT_ALREADY_COMPLETED'
      );

    case 'APPOINTMENT_STATUS_INVALID':
      return conflict(
        res,
        'Checkout cannot be created for this appointment status.',
        'APPOINTMENT_STATUS_INVALID'
      );

    case 'PAYMENT_CHECKOUT_STATUS_INVALID':
      return conflict(
        res,
        'Checkout cannot be created for the current payment state.',
        'PAYMENT_CHECKOUT_STATUS_INVALID'
      );

    case 'PAYMENT_CHECKOUT_LOCK_BUSY':
      return conflict(
        res,
        'A checkout is already being prepared. Please try again in a moment.',
        'PAYMENT_CHECKOUT_LOCK_BUSY'
      );

    case 'PAYMENT_AMOUNT_INVALID':
      return internalServerError(
        res,
        'Payment amount is not configured correctly.',
        'PAYMENT_AMOUNT_INVALID'
      );

    case 'PAYMENT_CURRENCY_INVALID':
      return internalServerError(
        res,
        'Payment currency is not configured correctly.',
        'PAYMENT_CURRENCY_INVALID'
      );

    case 'PAYMENT_RECEIPT_REQUIRED':
    case 'PAYMENT_RECEIPT_TOO_LONG':
    case 'RAZORPAY_ORDER_CREATE_FAILED':
      return internalServerError(
        res,
        'Unable to create Razorpay checkout.',
        'RAZORPAY_ORDER_CREATE_FAILED'
      );

    case 'ACTIVE_ORG_CONTEXT_REQUIRED':
      return forbidden(
        res,
        [],
        'Active organization context is required.',
        'ACTIVE_ORG_CONTEXT_REQUIRED'
      );

    default:
      console.error('PAYMENT_CONTROLLER_ERROR:', err);

      return internalServerError(
        res,
        'Unable to process payment request.',
        'PAYMENT_REQUEST_FAILED'
      );
  }
}

function getRawWebhookBody(req: Request) {
  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }

  throw new Error('RAZORPAY_WEBHOOK_RAW_BODY_REQUIRED');
}

function getRazorpaySignature(req: Request) {
  const header = req.header('x-razorpay-signature');

  return header?.trim();
}

function handleWebhookError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : 'UNKNOWN_ERROR';

  switch (message) {
    case 'RAZORPAY_WEBHOOK_RAW_BODY_REQUIRED':
      return badRequest(
        res,
        'Webhook raw body is required.',
        'RAZORPAY_WEBHOOK_RAW_BODY_REQUIRED'
      );

    case 'RAZORPAY_WEBHOOK_SIGNATURE_REQUIRED':
      return badRequest(
        res,
        'Razorpay webhook signature is required.',
        'RAZORPAY_WEBHOOK_SIGNATURE_REQUIRED'
      );

    case 'RAZORPAY_WEBHOOK_SIGNATURE_INVALID':
      return forbidden(
        res,
        [],
        'Razorpay webhook signature is invalid.',
        'RAZORPAY_WEBHOOK_SIGNATURE_INVALID'
      );

    case 'RAZORPAY_WEBHOOK_JSON_INVALID':
      return badRequest(
        res,
        'Razorpay webhook payload must be valid JSON.',
        'RAZORPAY_WEBHOOK_JSON_INVALID'
      );

    case 'RAZORPAY_WEBHOOK_PAYLOAD_INVALID':
      return badRequest(
        res,
        'Razorpay webhook payload is invalid.',
        'RAZORPAY_WEBHOOK_PAYLOAD_INVALID'
      );

    case 'PAYMENT_CURRENCY_MISMATCH':
    case 'PAYMENT_AMOUNT_MISMATCH':
      return badRequest(
        res,
        'Webhook payment amount or currency does not match the stored payment.',
        message
      );

    default:
      console.error('RAZORPAY_WEBHOOK_ERROR:', err);

      return internalServerError(
        res,
        'Unable to reconcile Razorpay webhook.',
        'RAZORPAY_WEBHOOK_RECONCILE_FAILED'
      );
  }
}

export async function createSelfPayCheckoutHandler(req: Request, res: Response) {
  try {
    const activeContext = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const result = await createSelfPayCheckoutForAppointment({
      userId: activeContext.userId,
      userEmail: activeContext.email,
      memberMembershipId: activeContext.membershipId,
      appointmentId,
    });

    return res.status(201).json({
      ok: true,
      data: {
        appointment: {
          id: result.appointment.id,
          paymentStatus: result.appointment.paymentStatus,
          status: result.appointment.status,
          startsAt: result.appointment.startsAt,
          endsAt: result.appointment.endsAt,
        },
        invoice: {
          id: result.invoice.id,
          invoiceNumber: result.invoice.invoiceNumber,
          status: result.invoice.status,
          totalAmountMinor: result.invoice.totalAmountMinor,
          currency: result.invoice.currency,
        },
        payment: {
          id: result.payment.id,
          status: result.payment.status,
          provider: result.payment.provider,
          amountMinor: result.payment.amountMinor,
          currency: result.payment.currency,
          razorpayOrderId: result.payment.razorpayOrderId,
        },
        checkout: result.checkout,
      },
    });
  } catch (err) {
    return handlePaymentError(res, err);
  }
}

export async function getSelfPayPaymentStatusHandler(req: Request, res: Response) {
  try {
    const activeContext = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const result = await getAppointmentPaymentStatusForMember({
      memberMembershipId: activeContext.membershipId,
      appointmentId,
    });

    return res.status(200).json({
      ok: true,
      data: {
        appointment: {
          id: result.appointment.id,
          paymentStatus: result.appointment.paymentStatus,
          status: result.appointment.status,
          startsAt: result.appointment.startsAt,
          endsAt: result.appointment.endsAt,
          paymentRequiredAt: result.appointment.paymentRequiredAt ?? null,
          paymentCompletedAt: result.appointment.paymentCompletedAt ?? null,
          paymentFailedAt: result.appointment.paymentFailedAt ?? null,
        },
        invoice: result.paymentSummary.invoice
          ? {
              id: result.paymentSummary.invoice.id,
              invoiceNumber: result.paymentSummary.invoice.invoiceNumber,
              status: result.paymentSummary.invoice.status,
              totalAmountMinor: result.paymentSummary.invoice.totalAmountMinor,
              amountPaidMinor: result.paymentSummary.invoice.amountPaidMinor,
              currency: result.paymentSummary.invoice.currency,
              paidAt: result.paymentSummary.invoice.paidAt,
            }
          : null,
        payment: result.paymentSummary.payment
          ? {
              id: result.paymentSummary.payment.id,
              status: result.paymentSummary.payment.status,
              provider: result.paymentSummary.payment.provider,
              amountMinor: result.paymentSummary.payment.amountMinor,
              currency: result.paymentSummary.payment.currency,
              razorpayOrderId: result.paymentSummary.payment.razorpayOrderId,
              razorpayPaymentId: result.paymentSummary.payment.razorpayPaymentId,
              paidAt: result.paymentSummary.payment.paidAt,
              failedAt: result.paymentSummary.payment.failedAt,
              failureCode: result.paymentSummary.payment.failureCode,
              failureMessage: result.paymentSummary.payment.failureMessage,
            }
          : null,
        latestTransaction: result.paymentSummary.latestTransaction
          ? {
              id: result.paymentSummary.latestTransaction.id,
              type: result.paymentSummary.latestTransaction.type,
              status: result.paymentSummary.latestTransaction.status,
              amountMinor: result.paymentSummary.latestTransaction.amountMinor,
              currency: result.paymentSummary.latestTransaction.currency,
              processedAt: result.paymentSummary.latestTransaction.processedAt,
              failureCode: result.paymentSummary.latestTransaction.failureCode,
              failureMessage: result.paymentSummary.latestTransaction.failureMessage,
            }
          : null,
      },
    });
  } catch (err) {
    return handlePaymentError(res, err);
  }
}

export async function razorpayWebhookHandler(req: Request, res: Response) {
  try {
    const result = await storeAndReconcileVerifiedRazorpayWebhook({
      rawBody: getRawWebhookBody(req),
      signatureHeader: getRazorpaySignature(req),
    });

    return res.status(200).json({
      ok: true,
      data: {
        eventId: result.event.eventId,
        eventType: result.event.eventType,
        status: result.event.status,
        reconciled: result.reconciled,
        duplicate: result.duplicate,
        ignored: result.ignored,
        reason: result.reason,
      },
    });
  } catch (err) {
    return handleWebhookError(res, err);
  }
}