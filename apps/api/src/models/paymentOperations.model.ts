import { getDb } from '../db/knex';

export type PaymentOpsSummary = {
  generatedAt: Date;
  providerOrgId: string;
  windows: {
    recentHours: number;
    staleCheckoutMinutes: number;
    refundLookbackDays: number;
  };
  counts: {
    successfulPaymentsLast24h: number;
    failedPaymentsLast24h: number;
    refundedPaymentsLast30d: number;
    staleCheckoutPayments: number;
    failedWebhooksLast24h: number;
    unprocessedWebhooksOlderThan5m: number;
    mismatchWebhookFailuresLast24h: number;
  };
  recentIssues: PaymentOpsIssue[];
};

export type PaymentOpsIssue = {
  id: string;
  kind: 'payment' | 'webhook';
  severity: 'warning' | 'critical';
  status: string;
  title: string;
  message: string;
  appointmentId: string | null;
  paymentId: string | null;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  occurredAt: Date;
};

const RECENT_HOURS = 24;
const STALE_CHECKOUT_MINUTES = 30;
const UNPROCESSED_WEBHOOK_MINUTES = 5;
const REFUND_LOOKBACK_DAYS = 30;

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

function minutesAgo(minutes: number) {
  return new Date(Date.now() - minutes * 60 * 1000);
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function countPaymentRows(
  providerOrgId: string,
  statuses: string[],
  since?: Date
) {
  const query = getDb()('Payment')
    .where('providerOrgId', providerOrgId)
    .whereIn('status', statuses)
    .count<{ count: string }>({ count: '*' })
    .first();

  if (since) {
    query.andWhere('createdAt', '>=', since);
  }

  const row = await query;
  return Number(row?.count ?? 0);
}

async function countStaleCheckoutPayments(providerOrgId: string, cutoff: Date) {
  const row = await getDb()('Payment as payment')
    .join('Appointment as appointment', 'appointment.id', 'payment.appointmentId')
    .where('payment.providerOrgId', providerOrgId)
    .whereIn('payment.status', [
      'REQUIRES_CHECKOUT',
      'CHECKOUT_CREATED',
      'AUTHORIZED',
    ])
    .andWhere('payment.createdAt', '<', cutoff)
    .andWhereNot('appointment.paymentStatus', 'PAID')
    .count<{ count: string }>({ count: '*' })
    .first();

  return Number(row?.count ?? 0);
}

function applyWebhookProviderOrgFilter(providerOrgId: string) {
  return getDb()('WebhookEvent as webhook')
    .leftJoin(
      'Payment as paymentByOrder',
      'paymentByOrder.razorpayOrderId',
      'webhook.razorpayOrderId'
    )
    .leftJoin(
      'Payment as paymentByPayment',
      'paymentByPayment.razorpayPaymentId',
      'webhook.razorpayPaymentId'
    )
    .whereRaw(
      'coalesce("paymentByOrder"."providerOrgId", "paymentByPayment"."providerOrgId") = ?',
      [providerOrgId]
    );
}

async function countWebhookRows(input: {
  providerOrgId: string;
  statuses: string[];
  since?: Date;
  olderThan?: Date;
  processingErrorPattern?: string;
}) {
  const query = applyWebhookProviderOrgFilter(input.providerOrgId)
    .whereIn('webhook.status', input.statuses)
    .count<{ count: string }>({ count: '*' })
    .first();

  if (input.since) {
    query.andWhere('webhook.createdAt', '>=', input.since);
  }

  if (input.olderThan) {
    query.andWhere('webhook.createdAt', '<', input.olderThan);
  }

  if (input.processingErrorPattern) {
    query.andWhereILike('webhook.processingError', input.processingErrorPattern);
  }

  const row = await query;
  return Number(row?.count ?? 0);
}

async function listRecentPaymentIssues(
  providerOrgId: string,
  recentSince: Date,
  staleCutoff: Date
): Promise<PaymentOpsIssue[]> {
  const rows = await getDb()('Payment as payment')
    .join('Appointment as appointment', 'appointment.id', 'payment.appointmentId')
    .where('payment.providerOrgId', providerOrgId)
    .andWhere((builder) => {
      builder
        .where((failedBuilder) => {
          failedBuilder
            .whereIn('payment.status', ['FAILED', 'CANCELLED'])
            .andWhere('payment.updatedAt', '>=', recentSince);
        })
        .orWhere((staleBuilder) => {
          staleBuilder
            .whereIn('payment.status', [
              'REQUIRES_CHECKOUT',
              'CHECKOUT_CREATED',
              'AUTHORIZED',
            ])
            .andWhere('payment.createdAt', '<', staleCutoff)
            .andWhereNot('appointment.paymentStatus', 'PAID');
        });
    })
    .select(
      'payment.id as paymentId',
      'payment.appointmentId',
      'payment.status',
      'payment.failureCode',
      'payment.failureMessage',
      'payment.razorpayOrderId',
      'payment.razorpayPaymentId',
      'payment.createdAt',
      'payment.updatedAt'
    )
    .orderBy('payment.updatedAt', 'desc')
    .limit(20);

  return rows.map((row) => {
    const isStale = ['REQUIRES_CHECKOUT', 'CHECKOUT_CREATED', 'AUTHORIZED'].includes(
      row.status
    );

    return {
      id: `payment:${row.paymentId}`,
      kind: 'payment',
      severity: row.status === 'FAILED' ? 'critical' : 'warning',
      status: row.status,
      title: isStale ? 'Stale payment checkout' : 'Payment needs review',
      message:
        row.failureMessage ??
        row.failureCode ??
        (isStale
          ? 'Checkout was started but has not reached a final paid or failed state.'
          : 'Payment has a non-successful status and should be checked.'),
      appointmentId: row.appointmentId,
      paymentId: row.paymentId,
      razorpayOrderId: row.razorpayOrderId,
      razorpayPaymentId: row.razorpayPaymentId,
      occurredAt: row.updatedAt ?? row.createdAt,
    } satisfies PaymentOpsIssue;
  });
}

async function listRecentWebhookIssues(
  providerOrgId: string,
  recentSince: Date,
  unprocessedCutoff: Date
): Promise<PaymentOpsIssue[]> {
  const rows = await applyWebhookProviderOrgFilter(providerOrgId)
    .where((builder) => {
      builder
        .where((failedBuilder) => {
          failedBuilder
            .where('webhook.status', 'FAILED')
            .andWhere('webhook.createdAt', '>=', recentSince);
        })
        .orWhere((unprocessedBuilder) => {
          unprocessedBuilder
            .whereIn('webhook.status', ['RECEIVED', 'PROCESSING'])
            .andWhere('webhook.createdAt', '<', unprocessedCutoff);
        });
    })
    .select(
      'webhook.id',
      'webhook.eventType',
      'webhook.status',
      'webhook.processingError',
      'webhook.razorpayOrderId',
      'webhook.razorpayPaymentId',
      'webhook.createdAt',
      'webhook.processedAt',
      getDb().raw(
        'coalesce("paymentByOrder"."id", "paymentByPayment"."id") as "paymentId"'
      ),
      getDb().raw(
        'coalesce("paymentByOrder"."appointmentId", "paymentByPayment"."appointmentId") as "appointmentId"'
      )
    )
    .orderBy('webhook.createdAt', 'desc')
    .limit(20);

  return rows.map((row) => ({
    id: `webhook:${row.id}`,
    kind: 'webhook',
    severity: row.status === 'FAILED' ? 'critical' : 'warning',
    status: row.status,
    title:
      row.status === 'FAILED'
        ? `Webhook failed: ${row.eventType}`
        : `Webhook pending: ${row.eventType}`,
    message:
      row.processingError ??
      'Webhook has not reached PROCESSED or IGNORED state yet.',
    appointmentId: row.appointmentId ?? null,
    paymentId: row.paymentId ?? null,
    razorpayOrderId: row.razorpayOrderId,
    razorpayPaymentId: row.razorpayPaymentId,
    occurredAt: row.processedAt ?? row.createdAt,
  }));
}

export async function getProviderPaymentOpsSummary(
  providerOrgId: string
): Promise<PaymentOpsSummary> {
  const recentSince = hoursAgo(RECENT_HOURS);
  const staleCheckoutCutoff = minutesAgo(STALE_CHECKOUT_MINUTES);
  const unprocessedWebhookCutoff = minutesAgo(UNPROCESSED_WEBHOOK_MINUTES);
  const refundSince = daysAgo(REFUND_LOOKBACK_DAYS);

  const [
    successfulPaymentsLast24h,
    failedPaymentsLast24h,
    refundedPaymentsLast30d,
    staleCheckoutPayments,
    failedWebhooksLast24h,
    unprocessedWebhooksOlderThan5m,
    mismatchWebhookFailuresLast24h,
    paymentIssues,
    webhookIssues,
  ] = await Promise.all([
    countPaymentRows(providerOrgId, ['SUCCEEDED', 'CAPTURED'], recentSince),
    countPaymentRows(providerOrgId, ['FAILED', 'CANCELLED'], recentSince),
    countPaymentRows(providerOrgId, ['REFUNDED'], refundSince),
    countStaleCheckoutPayments(providerOrgId, staleCheckoutCutoff),
    countWebhookRows({
      providerOrgId,
      statuses: ['FAILED'],
      since: recentSince,
    }),
    countWebhookRows({
      providerOrgId,
      statuses: ['RECEIVED', 'PROCESSING'],
      olderThan: unprocessedWebhookCutoff,
    }),
    countWebhookRows({
      providerOrgId,
      statuses: ['FAILED'],
      since: recentSince,
      processingErrorPattern: '%MISMATCH%',
    }),
    listRecentPaymentIssues(providerOrgId, recentSince, staleCheckoutCutoff),
    listRecentWebhookIssues(providerOrgId, recentSince, unprocessedWebhookCutoff),
  ]);

  const recentIssues = [...paymentIssues, ...webhookIssues]
    .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime())
    .slice(0, 20);

  return {
    generatedAt: new Date(),
    providerOrgId,
    windows: {
      recentHours: RECENT_HOURS,
      staleCheckoutMinutes: STALE_CHECKOUT_MINUTES,
      refundLookbackDays: REFUND_LOOKBACK_DAYS,
    },
    counts: {
      successfulPaymentsLast24h,
      failedPaymentsLast24h,
      refundedPaymentsLast30d,
      staleCheckoutPayments,
      failedWebhooksLast24h,
      unprocessedWebhooksOlderThan5m,
      mismatchWebhookFailuresLast24h,
    },
    recentIssues,
  };
}