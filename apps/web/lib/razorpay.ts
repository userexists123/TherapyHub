import type {
  RazorpayCheckoutFailureResponse,
  RazorpayCheckoutPayload,
  RazorpayCheckoutResult,
  RazorpayCheckoutSuccessResponse,
} from '@/types/payment';

const RAZORPAY_CHECKOUT_SCRIPT_ID = 'razorpay-checkout-js';
const RAZORPAY_CHECKOUT_SCRIPT_SRC =
  'https://checkout.razorpay.com/v1/checkout.js';

type RazorpayInstance = {
  open: () => void;
  on: (
    eventName: 'payment.failed',
    handler: (response: RazorpayCheckoutFailureResponse) => void
  ) => void;
};

type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: {
    email: string;
  };
  notes: Record<string, string>;
  handler: (response: RazorpayCheckoutSuccessResponse) => void;
  modal: {
    ondismiss: () => void;
  };
  theme: {
    color: string;
  };
};

type RazorpayConstructor = new (
  options: RazorpayOptions
) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

function assertBrowser() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('RAZORPAY_BROWSER_REQUIRED');
  }
}

export function formatAmountMinor(amountMinor: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amountMinor / 100);
  } catch {
    return `${currency} ${(amountMinor / 100).toFixed(2)}`;
  }
}

export function loadRazorpayCheckoutScript() {
  assertBrowser();

  if (window.Razorpay) {
    return Promise.resolve();
  }

  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.getElementById(
      RAZORPAY_CHECKOUT_SCRIPT_ID
    ) as HTMLScriptElement | null;

    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(), { once: true });
      existingScript.addEventListener(
        'error',
        () => reject(new Error('RAZORPAY_SCRIPT_LOAD_FAILED')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.id = RAZORPAY_CHECKOUT_SCRIPT_ID;
    script.src = RAZORPAY_CHECKOUT_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('RAZORPAY_SCRIPT_LOAD_FAILED'));

    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

export async function openRazorpayCheckout(
  checkout: RazorpayCheckoutPayload
): Promise<RazorpayCheckoutResult> {
  assertBrowser();
  await loadRazorpayCheckoutScript();

  const RazorpayCheckout = window.Razorpay;

  if (!RazorpayCheckout) {
    throw new Error('RAZORPAY_NOT_AVAILABLE');
  }

  return new Promise<RazorpayCheckoutResult>((resolve, reject) => {
    let settled = false;

    const instance = new RazorpayCheckout({
      key: checkout.keyId,
      amount: checkout.amountMinor,
      currency: checkout.currency,
      name: checkout.name,
      description: checkout.description,
      order_id: checkout.orderId,
      prefill: {
        email: checkout.prefill.email,
      },
      notes: checkout.notes,
      theme: {
        color: '#4A4036',
      },
      handler: (response) => {
        if (settled) {
          return;
        }

        settled = true;

        try {
          sessionStorage.setItem(
            `razorpay:checkout:${checkout.orderId}`,
            JSON.stringify({
              orderId: checkout.orderId,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
              submittedAt: new Date().toISOString(),
            })
          );
        } catch {
          // Session storage is a convenience only. Server-side verification remains authoritative.
        }

        resolve({
          status: 'submitted',
          response,
        });
      },
      modal: {
        ondismiss: () => {
          if (settled) {
            return;
          }

          settled = true;
          resolve({ status: 'dismissed' });
        },
      },
    });

    instance.on('payment.failed', (response) => {
      if (settled) {
        return;
      }

      settled = true;

      const description =
        response.error?.description ||
        response.error?.reason ||
        'Payment failed. Please try another payment method.';

      reject(new Error(description));
    });

    instance.open();
  });
}