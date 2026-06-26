import Razorpay from 'razorpay';
import type { ValidatedEnv } from '../config/env';
import type {
  PaymentGatewayProvider,
  RazorpayCheckoutOrder,
} from '../types/payment';

type RazorpayOrderCreateInput = {
  amount: number;
  currency: string;
  receipt: string;
  notes: Record<string, string>;
};

type RazorpayOrderApiResponse = {
  id: string;
  entity: 'order';
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  offer_id: string | null;
  status: string;
  attempts: number;
  notes: Record<string, string>;
  created_at: number;
};

type RazorpayClient = {
  orders: {
    create(input: RazorpayOrderCreateInput): Promise<RazorpayOrderApiResponse>;
  };
};

export type CreateRazorpayOrderInput = {
  amountMinor: number;
  currency: string;
  receipt: string;
  notes: Record<string, string>;
};

export interface PaymentGateway {
  provider: PaymentGatewayProvider;
  createOrder(input: CreateRazorpayOrderInput): Promise<RazorpayCheckoutOrder>;
}

function assertPositiveAmount(amountMinor: number) {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new Error('PAYMENT_AMOUNT_INVALID');
  }
}

function assertCurrency(currency: string) {
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error('PAYMENT_CURRENCY_INVALID');
  }
}

function assertReceipt(receipt: string) {
  if (!receipt.trim()) {
    throw new Error('PAYMENT_RECEIPT_REQUIRED');
  }

  if (receipt.length > 40) {
    throw new Error('PAYMENT_RECEIPT_TOO_LONG');
  }
}

function normalizeNotes(notes: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(notes).map(([key, value]) => [
      key.slice(0, 256),
      value.slice(0, 256),
    ])
  );
}

export class RazorpayPaymentGateway implements PaymentGateway {
  readonly provider: PaymentGatewayProvider;
  private readonly client: RazorpayClient;

  constructor(private readonly env: ValidatedEnv) {
    this.provider = env.PAYMENT_GATEWAY_PROVIDER;

    this.client = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    }) as unknown as RazorpayClient;
  }

  async createOrder(
    input: CreateRazorpayOrderInput
  ): Promise<RazorpayCheckoutOrder> {
    assertPositiveAmount(input.amountMinor);
    assertCurrency(input.currency);
    assertReceipt(input.receipt);

    const order = await this.client.orders.create({
      amount: input.amountMinor,
      currency: input.currency,
      receipt: input.receipt,
      notes: normalizeNotes(input.notes),
    });

    if (!order.id?.startsWith('order_')) {
      throw new Error('RAZORPAY_ORDER_CREATE_FAILED');
    }

    return {
      provider: this.provider,
      orderId: order.id,
      amountMinor: order.amount,
      currency: order.currency,
      receipt: order.receipt,
      keyId: this.env.RAZORPAY_KEY_ID,
      notes: order.notes ?? {},
      raw: {
        id: order.id,
        entity: order.entity,
        amount: order.amount,
        amount_paid: order.amount_paid,
        amount_due: order.amount_due,
        currency: order.currency,
        receipt: order.receipt,
        offer_id: order.offer_id,
        status: order.status,
        attempts: order.attempts,
        notes: order.notes,
        created_at: order.created_at,
      },
    };
  }
}

export function createPaymentGateway(env: ValidatedEnv): PaymentGateway {
  return new RazorpayPaymentGateway(env);
}