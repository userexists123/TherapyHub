import Link from 'next/link';

type PaymentSuccessPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function readQueryValue(
  searchParams: Record<string, string | string[] | undefined>,
  key: string
) {
  const value = searchParams[key];
  return Array.isArray(value) ? value[0] : value;
}

export default async function PaymentSuccessPage({
  searchParams,
}: PaymentSuccessPageProps) {
  const resolvedSearchParams = await searchParams;
  const paymentId = readQueryValue(resolvedSearchParams, 'payment_id');
  const checkoutSessionId = readQueryValue(
    resolvedSearchParams,
    'checkout_session_id'
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
          Payment submitted
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#4A4036]">
          We are confirming your payment
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#7B6F63]">
          Your checkout was submitted. TherapyHub will mark the appointment as
          paid after the backend receives a verified Razorpay confirmation.
        </p>
      </div>

      <section className="rounded-2xl border border-[#D8E4D1] bg-[#F3F8EF] p-5 text-sm text-[#4E6B46] shadow-sm">
        <p className="font-medium">Secure confirmation pending</p>
        <p className="mt-2">
          You can return to your dashboard. The payment status will update after
          server-side reconciliation.
        </p>

        {paymentId || checkoutSessionId ? (
          <div className="mt-4 rounded-xl bg-white/60 p-3 text-xs text-[#4E6B46]">
            {paymentId ? <p>Payment reference: {paymentId}</p> : null}
            {checkoutSessionId ? <p>Checkout reference: {checkoutSessionId}</p> : null}
          </div>
        ) : null}
      </section>

      <Link
        href="/dashboard"
        className="inline-flex rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D]"
      >
        Go to dashboard
      </Link>
    </div>
  );
}