import type { Appointment } from './appointment';

export type PaymentGatewayProvider = 'razorpay_test' | 'razorpay_live';

export type InvoiceStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'PAID'
  | 'VOID'
  | 'UNCOLLECTIBLE';

export type PaymentRecordStatus =
  | 'REQUIRES_CHECKOUT'
  | 'CHECKOUT_CREATED'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED';

export type TransactionType =
  | 'ORDER_CREATED'
  | 'CHECKOUT_OPENED'
  | 'PAYMENT_AUTHORIZED'
  | 'PAYMENT_CAPTURED'
  | 'PAYMENT_FAILED'
  | 'PAYMENT_CANCELLED'
  | 'REFUND_CREATED'
  | 'REFUND_PROCESSED';

export type TransactionStatus =
  | 'PENDING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED';

export type RazorpayCheckoutPayload = {
  provider: PaymentGatewayProvider;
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

export type SelfPayCheckoutResponse = {
  ok: boolean;
  data: {
    appointment: Pick<
      Appointment,
      'id' | 'paymentStatus' | 'status' | 'startsAt' | 'endsAt'
    >;
    invoice: {
      id: string;
      invoiceNumber: string;
      status: InvoiceStatus;
      totalAmountMinor: number;
      currency: string;
    };
    payment: {
      id: string;
      status: PaymentRecordStatus;
      provider: PaymentGatewayProvider;
      amountMinor: number;
      currency: string;
      razorpayOrderId: string | null;
    };
    checkout: RazorpayCheckoutPayload;
  };
};

export type SelfPayPaymentStatusResponse = {
  ok: boolean;
  data: {
    appointment: Pick<
      Appointment,
      | 'id'
      | 'paymentStatus'
      | 'status'
      | 'startsAt'
      | 'endsAt'
      | 'paymentRequiredAt'
      | 'paymentCompletedAt'
      | 'paymentFailedAt'
    >;
    invoice: {
      id: string;
      invoiceNumber: string;
      status: InvoiceStatus;
      totalAmountMinor: number;
      amountPaidMinor: number;
      currency: string;
      paidAt: string | null;
    } | null;
    payment: {
      id: string;
      status: PaymentRecordStatus;
      provider: PaymentGatewayProvider;
      amountMinor: number;
      currency: string;
      razorpayOrderId: string | null;
      razorpayPaymentId: string | null;
      paidAt: string | null;
      failedAt: string | null;
      failureCode: string | null;
      failureMessage: string | null;
    } | null;
    latestTransaction: {
      id: string;
      type: TransactionType;
      status: TransactionStatus;
      amountMinor: number;
      currency: string;
      processedAt: string | null;
      failureCode: string | null;
      failureMessage: string | null;
    } | null;
  };
};

export type RazorpayCheckoutSuccessResponse = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

export type RazorpayCheckoutFailureResponse = {
  error?: {
    code?: string;
    description?: string;
    source?: string;
    step?: string;
    reason?: string;
    metadata?: {
      order_id?: string;
      payment_id?: string;
    };
  };
};

export type RazorpayCheckoutResult =
  | {
      status: 'submitted';
      response: RazorpayCheckoutSuccessResponse;
    }
  | {
      status: 'dismissed';
    };

export type CentralPaymentLedgerEntry = {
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
  checkoutExpiresAt: string | null;
  authorizedAt: string | null;
  capturedAt: string | null;
  paidAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  failureCode: string | null;
  failureMessage: string | null;
  paymentCreatedAt: string;
  paymentUpdatedAt: string;

  invoiceNumber: string;
  invoiceStatus: InvoiceStatus;
  invoiceTotalAmountMinor: number;
  invoiceAmountPaidMinor: number;
  invoicePaidAt: string | null;

  appointmentStatus: Appointment['status'];
  appointmentPaymentStatus: Appointment['paymentStatus'];
  bookingFundingType: Appointment['bookingFundingType'];
  startsAt: string;
  endsAt: string;
  sessionMode: Appointment['sessionMode'];
  paymentRequiredAt: string | null;
  paymentCompletedAt: string | null;
  paymentFailedAt: string | null;

  therapistId: string;
  therapistName: string | null;

  memberEmail: string | null;
  memberName: string | null;

  latestTransactionId: string | null;
  latestTransactionType: TransactionType | null;
  latestTransactionStatus: TransactionStatus | null;
  latestTransactionProcessedAt: string | null;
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

export type CentralPaymentLedgerResponse = {
  ok: boolean;
  data: {
    rows: CentralPaymentLedgerEntry[];
    summary: CentralPaymentLedgerSummary;
  };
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
  occurredAt: string;
};

export type PaymentOpsSummaryResponse = {
  ok: boolean;
  data: {
    generatedAt: string;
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
};