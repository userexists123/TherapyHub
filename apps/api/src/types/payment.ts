export const PAYMENT_GATEWAY_PROVIDERS = [
  'razorpay_test',
  'razorpay_live',
] as const;

export type PaymentGatewayProvider = (typeof PAYMENT_GATEWAY_PROVIDERS)[number];

export function isPaymentGatewayProvider(
  value: unknown
): value is PaymentGatewayProvider {
  return (
    typeof value === 'string' &&
    PAYMENT_GATEWAY_PROVIDERS.includes(value as PaymentGatewayProvider)
  );
}

export const INVOICE_TYPES = ['SELF_PAY', 'ORG_INVOICE'] as const;

export type InvoiceType = (typeof INVOICE_TYPES)[number];

export function isInvoiceType(value: unknown): value is InvoiceType {
  return typeof value === 'string' && INVOICE_TYPES.includes(value as InvoiceType);
}

export const INVOICE_STATUSES = [
  'DRAFT',
  'OPEN',
  'PAID',
  'VOID',
  'UNCOLLECTIBLE',
] as const;

export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export function isInvoiceStatus(value: unknown): value is InvoiceStatus {
  return (
    typeof value === 'string' &&
    INVOICE_STATUSES.includes(value as InvoiceStatus)
  );
}

export const PAYMENT_RECORD_STATUSES = [
  'REQUIRES_CHECKOUT',
  'CHECKOUT_CREATED',
  'AUTHORIZED',
  'CAPTURED',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'REFUNDED',
] as const;

export type PaymentRecordStatus = (typeof PAYMENT_RECORD_STATUSES)[number];

export function isPaymentRecordStatus(
  value: unknown
): value is PaymentRecordStatus {
  return (
    typeof value === 'string' &&
    PAYMENT_RECORD_STATUSES.includes(value as PaymentRecordStatus)
  );
}

export const TRANSACTION_TYPES = [
  'ORDER_CREATED',
  'CHECKOUT_OPENED',
  'PAYMENT_AUTHORIZED',
  'PAYMENT_CAPTURED',
  'PAYMENT_FAILED',
  'PAYMENT_CANCELLED',
  'REFUND_CREATED',
  'REFUND_PROCESSED',
] as const;

export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export function isTransactionType(value: unknown): value is TransactionType {
  return (
    typeof value === 'string' &&
    TRANSACTION_TYPES.includes(value as TransactionType)
  );
}

export const TRANSACTION_STATUSES = [
  'PENDING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
] as const;

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export function isTransactionStatus(value: unknown): value is TransactionStatus {
  return (
    typeof value === 'string' &&
    TRANSACTION_STATUSES.includes(value as TransactionStatus)
  );
}

export const WEBHOOK_EVENT_STATUSES = [
  'RECEIVED',
  'PROCESSING',
  'PROCESSED',
  'FAILED',
  'IGNORED',
] as const;

export type WebhookEventStatus = (typeof WEBHOOK_EVENT_STATUSES)[number];

export function isWebhookEventStatus(
  value: unknown
): value is WebhookEventStatus {
  return (
    typeof value === 'string' &&
    WEBHOOK_EVENT_STATUSES.includes(value as WebhookEventStatus)
  );
}

export type RazorpayOrderSummary = {
  id: string;
  amount: number;
  amountPaid?: number;
  amountDue?: number;
  currency: string;
  receipt: string;
  status: string;
  attempts?: number;
  notes?: Record<string, string | number | boolean | null>;
  createdAt?: number;
};

export type RazorpayPaymentEntity = {
  id: string;
  entity?: 'payment';
  amount: number;
  currency: string;
  status: string;
  order_id: string | null;
  invoice_id?: string | null;
  international?: boolean;
  method?: string;
  amount_refunded?: number;
  refund_status?: string | null;
  captured?: boolean;
  description?: string | null;
  card_id?: string | null;
  bank?: string | null;
  wallet?: string | null;
  vpa?: string | null;
  email?: string | null;
  contact?: string | null;
  notes?: Record<string, string | number | boolean | null>;
  fee?: number | null;
  tax?: number | null;
  error_code?: string | null;
  error_description?: string | null;
  error_source?: string | null;
  error_step?: string | null;
  error_reason?: string | null;
  created_at?: number;
};

export type RazorpayRefundEntity = {
  id: string;
  entity?: 'refund';
  amount: number;
  currency: string;
  payment_id: string;
  status?: string;
  notes?: Record<string, string | number | boolean | null>;
  receipt?: string | null;
  created_at?: number;
};

export type RazorpayWebhookPayload = {
  entity: 'event';
  account_id?: string;
  event: string;
  contains?: string[];
  created_at?: number;
  payload?: {
    payment?: {
      entity?: RazorpayPaymentEntity;
    };
    refund?: {
      entity?: RazorpayRefundEntity;
    };
    order?: {
      entity?: RazorpayOrderSummary;
    };
  };
};

export type RazorpayCheckoutOrder = {
  provider: PaymentGatewayProvider;
  orderId: string;
  amountMinor: number;
  currency: string;
  receipt: string;
  keyId: string;
  notes: Record<string, string>;
  raw: Record<string, unknown>;
};