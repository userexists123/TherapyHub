'use client';

import { useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import {
  formatAmountMinor,
  openRazorpayCheckout,
} from '@/lib/razorpay';
import type { PaymentStatus } from '@/types/appointment';
import type {
  SelfPayCheckoutResponse,
  SelfPayPaymentStatusResponse,
} from '@/types/payment';

type SelfPayCheckoutButtonProps = {
  appointmentId: string;
  paymentStatus?: PaymentStatus;
  className?: string;
  onPaymentSubmitted?: () => Promise<void> | void;
  onPaymentConfirmed?: () => Promise<void> | void;
  onPaymentFailed?: (message: string) => Promise<void> | void;
  onDismissed?: () => Promise<void> | void;
  onError?: (message: string) => void;
};

const POLL_ATTEMPTS = 12;
const POLL_DELAY_MS = 2500;

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getButtonLabel(
  loading: boolean,
  paymentStatus: PaymentStatus | undefined,
  amountLabel: string
) {
  if (loading) {
    return 'Opening secure checkout...';
  }

  if (paymentStatus === 'FAILED' || paymentStatus === 'CANCELLED') {
    return `Retry payment ${amountLabel}`;
  }

  return `Pay securely ${amountLabel}`;
}

async function pollPaymentStatus(appointmentId: string) {
  let latest: SelfPayPaymentStatusResponse | null = null;

  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    if (attempt > 0) {
      await sleep(POLL_DELAY_MS);
    }

    latest = await apiFetch<SelfPayPaymentStatusResponse>(
      `/payments/appointments/${appointmentId}/status`
    );

    const appointmentPaymentStatus = latest.data.appointment.paymentStatus;
    const paymentRecordStatus = latest.data.payment?.status;

    if (
      appointmentPaymentStatus === 'PAID' ||
      paymentRecordStatus === 'SUCCEEDED' ||
      paymentRecordStatus === 'CAPTURED'
    ) {
      return latest;
    }

    if (
      appointmentPaymentStatus === 'FAILED' ||
      paymentRecordStatus === 'FAILED'
    ) {
      return latest;
    }
  }

  return latest;
}

export function SelfPayCheckoutButton({
  appointmentId,
  paymentStatus,
  className,
  onPaymentSubmitted,
  onPaymentConfirmed,
  onPaymentFailed,
  onDismissed,
  onError,
}: SelfPayCheckoutButtonProps) {
  const [loading, setLoading] = useState(false);
  const [amountLabel, setAmountLabel] = useState('');

  async function handleCheckout() {
    try {
      setLoading(true);

      const data = await apiFetch<SelfPayCheckoutResponse>(
        `/payments/appointments/${appointmentId}/checkout`,
        {
          method: 'POST',
        }
      );

      const nextAmountLabel = formatAmountMinor(
        data.data.checkout.amountMinor,
        data.data.checkout.currency
      );

      setAmountLabel(nextAmountLabel);

      const result = await openRazorpayCheckout(data.data.checkout);

      if (result.status === 'dismissed') {
        await onDismissed?.();
        return;
      }

      await onPaymentSubmitted?.();

      const status = await pollPaymentStatus(appointmentId);

      if (
        status?.data.appointment.paymentStatus === 'PAID' ||
        status?.data.payment?.status === 'SUCCEEDED' ||
        status?.data.payment?.status === 'CAPTURED'
      ) {
        await onPaymentConfirmed?.();
        return;
      }

      if (
        status?.data.appointment.paymentStatus === 'FAILED' ||
        status?.data.payment?.status === 'FAILED'
      ) {
        await onPaymentFailed?.(
          status.data.payment?.failureMessage ??
            'Payment failed. Please try again.'
        );
      }
    } catch (err) {
      const message =
        err instanceof ApiError
          ? getErrorMessage(err.code, err.message)
          : err instanceof Error
            ? err.message
            : 'Unable to start secure payment checkout.';

      onError?.(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCheckout()}
      disabled={loading || paymentStatus === 'PAID'}
      className={
        className ??
        'rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70'
      }
    >
      {getButtonLabel(loading, paymentStatus, amountLabel)}
    </button>
  );
}