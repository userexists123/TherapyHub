import type { Request, Response } from 'express';
import {
  badRequest,
  conflict,
  forbidden,
  internalServerError,
  notFound,
} from '../utils/authResponses';
import { getActiveOrgContext } from '../utils/orgContext';
import { createSelfPayCheckoutForAppointment } from '../services/payment.service';
import { storeVerifiedRazorpayWebhook } from '../services/paymentWebhook.service';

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
        'Unable to start payment checkout.',
        'PAYMENT_CHECKOUT_FAILED'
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

    default:
      console.error('RAZORPAY_WEBHOOK_ERROR:', err);

      return internalServerError(
        res,
        'Unable to store Razorpay webhook.',
        'RAZORPAY_WEBHOOK_STORE_FAILED'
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

export async function razorpayWebhookHandler(req: Request, res: Response) {
  try {
    const result = await storeVerifiedRazorpayWebhook({
      rawBody: getRawWebhookBody(req),
      signatureHeader: getRazorpaySignature(req),
    });

    return res.status(200).json({
      ok: true,
      data: {
        eventId: result.event.eventId,
        eventType: result.event.eventType,
        status: result.event.status,
        duplicate: result.duplicate,
      },
    });
  } catch (err) {
    return handleWebhookError(res, err);
  }
}