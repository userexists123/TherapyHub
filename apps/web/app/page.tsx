import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen bg-[#F6F1E8] px-4 py-10 text-[#4A4036] sm:px-6">
      <section className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl items-center">
        <div className="grid w-full gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div className="space-y-6">
            <div className="inline-flex rounded-full border border-[#E5DDD2] bg-[#FFFDF9] px-4 py-2 text-sm font-medium text-[#6B5F53] shadow-sm">
              Secure multi-tenant booking platform
            </div>

            <div>
              <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-[#4A4036] sm:text-5xl">
                Role-aware scheduling, benefits, auditability, and safer booking flows.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-[#6B5F53]">
                A portfolio-grade SaaS project focused on secure sessions, RBAC,
                tenant isolation, invite onboarding, booking safety, quota-aware usage,
                request observability, and clean operational workflows.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/login"
                className="inline-flex justify-center rounded-xl bg-[#8B6B55] px-5 py-3 text-sm font-semibold text-[#FFF8F1] shadow-sm transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex justify-center rounded-xl border border-[#D8CCBF] bg-[#FFFDF9] px-5 py-3 text-sm font-semibold text-[#4A4036] shadow-sm transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              >
                Create account
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-semibold text-[#4A4036]">
              V1 release highlights
            </h2>

            <div className="mt-5 grid gap-3">
              {[
                'Redis-backed session authentication with CSRF protection',
                'Organization-aware RBAC and invite onboarding',
                'Availability, discovery, booking, and cancellation flows',
                'Quota-aware booking logic for sponsored usage',
                'Race-condition protection with locks and DB constraints',
                'Audit logs, request timing, tests, docs, and polish',
              ].map((item) => (
                <div
                  key={item}
                  className="rounded-2xl border border-[#EEE4D8] bg-white px-4 py-3 text-sm leading-6 text-[#6B5F53]"
                >
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}