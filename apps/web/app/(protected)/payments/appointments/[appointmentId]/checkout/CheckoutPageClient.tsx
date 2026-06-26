'use client';

import Link from 'next/link';
import { useState } from 'react';
import { SelfPayCheckoutButton } from '@/components/Payments/SelfPayCheckoutButton';

type CheckoutPageClientProps = {
  appointmentId: string;
};

export default function CheckoutPageClient({
  appointmentId,
}: CheckoutPageClientProps) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handlePaymentSubmitted() {
    setError('');
    setMessage(
      'Payment submitted successfully. We are waiting for secure Razorpay server confirmation before marking the appointment as paid.'
    );
  }

  async function handleDismissed() {
    setMessage('');
    setError('Checkout was closed before payment was submitted.');
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
          Secure payment
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#4A4036]">
          Complete self-pay appointment payment
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#7B6F63]">
          TherapyHub uses Razorpay Checkout for UPI, card, wallet, and other
          enabled payment methods. Payment is confirmed only after the server
          receives and verifies Razorpay confirmation.
        </p>
      </div>

      {error ? (
        <section className="rounded-2xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B] shadow-sm">
          {error}
        </section>
      ) : null}

      {message ? (
        <section className="rounded-2xl border border-[#D8E4D1] bg-[#F3F8EF] px-4 py-3 text-sm text-[#4E6B46] shadow-sm">
          {message}
        </section>
      ) : null}

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Appointment payment
        </h2>
        <p className="mt-2 text-sm text-[#7B6F63]">
          Appointment ID: <span className="font-mono">{appointmentId}</span>
        </p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <SelfPayCheckoutButton
            appointmentId={appointmentId}
            onPaymentSubmitted={handlePaymentSubmitted}
            onDismissed={handleDismissed}
            onError={setError}
          />

          <Link
            href="/dashboard"
            className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-center text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
          >
            Back to dashboard
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFCF7] p-5 text-sm leading-6 text-[#6B5F53]">
        <p className="font-medium text-[#4A4036]">Production safety note</p>
        <p className="mt-2">
          A successful Razorpay popup response is not treated as final payment
          settlement. The backend webhook reconciliation step will mark the
          appointment as paid only after Razorpay sends a verified server event.
        </p>
      </section>
    </div>
  );
}