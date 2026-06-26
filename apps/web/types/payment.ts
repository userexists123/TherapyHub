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