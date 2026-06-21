import { createHmac, timingSafeEqual, createHash, randomUUID } from 'crypto';
import { validateEnv } from '../config/env';
import {
  createWebhookEvent,
  getWebhookEventByProviderEventId,
  type WebhookEvent,
} from '../models/payment.model';
import type {
  PaymentGatewayProvider,
  RazorpayPaymentEntity,
  RazorpayRefundEntity,
  RazorpayWebhookPayload,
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