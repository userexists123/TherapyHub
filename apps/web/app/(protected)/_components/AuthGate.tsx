'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { LoadingPanel } from './Polish';

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, activeContext, loading, onboardingRequired } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;

    if (!user) {
      const next = encodeURIComponent(pathname || '/dashboard');
      router.replace(`/login?reason=auth-required&next=${next}`);
      return;
    }

    if (onboardingRequired || !activeContext) {
      router.replace('/onboarding/choose-path');
    }
  }, [activeContext, loading, onboardingRequired, user, router, pathname]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F1E8] px-4 py-10 text-[#4A4036]">
        <main className="mx-auto max-w-3xl">
          <LoadingPanel label="Checking your session..." />
        </main>
      </div>
    );
  }

  if (!user || onboardingRequired || !activeContext) return null;

  return <>{children}</>;
}