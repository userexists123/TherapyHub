'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export default function EmailVerificationBanner() {
  const { user } = useAuth();
  const pathname = usePathname();

  if (!user || user.emailVerifiedAt) {
    return null;
  }

  const isVerifyPage = pathname === '/verify-email';

  return (
    <section className="border-b border-[#E6D7C5] bg-[#FFF7E8]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 text-sm text-[#5F4630] sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="font-semibold">Please verify your email.</p>
          <p className="mt-1 text-[#7B5F45]">
            You can continue browsing and booking. Invites, organization settings,
            benefit administration, provider profile changes, availability changes,
            and provider appointment decisions require a verified email.
          </p>
        </div>

        {!isVerifyPage ? (
          <Link
            href="/verify-email"
            className="inline-flex w-fit shrink-0 items-center justify-center rounded-xl bg-[#8B6B55] px-4 py-2 font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          >
            Verify now
          </Link>
        ) : null}
      </div>
    </section>
  );
}