import Link from 'next/link';

export default function PaymentCancelledPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
          Payment cancelled
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#4A4036]">
          Checkout was closed
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#7B6F63]">
          Your appointment payment was not completed. You can retry payment from
          the appointment dashboard.
        </p>
      </div>

      <section className="rounded-2xl border border-[#E8CFCF] bg-[#FBECEC] p-5 text-sm text-[#9B4B4B] shadow-sm">
        Payment is still pending until Razorpay confirms a successful payment to
        the backend.
      </section>

      <Link
        href="/dashboard"
        className="inline-flex rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D]"
      >
        Back to dashboard
      </Link>
    </div>
  );
}