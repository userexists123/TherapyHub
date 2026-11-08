
'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { canAccessProtectedPath } from '@/lib/context-capabilities';
import { LoadingPanel } from './Polish';

type AuthGateProps = {
  children: React.ReactNode;
};

export default function AuthGate({ children }: AuthGateProps) {
  const { user, activeContext, loading, onboardingRequired } = useAuth();
  const router = useRouter();
  const pathname = usePathname() || '/';

  const hasValidContext = Boolean(
    user && activeContext && !onboardingRequired
  );

  const isAuthorized = Boolean(
    hasValidContext &&
    canAccessProtectedPath(pathname, activeContext)
  );

  useEffect(() => {
    if (loading) return;

    // Unauthenticated users must sign in.
    if (!user) {
      const next = encodeURIComponent(pathname || '/dashboard');

      router.replace(
        `/login?reason=auth-required&next=${next}`
      );
      return;
    }

    // Users without an active context must complete onboarding.
    if (onboardingRequired || !activeContext) {
      router.replace('/onboarding/choose-path');
      return;
    }

    // Authenticated users without permission go to the public home page.
    if (!canAccessProtectedPath(pathname, activeContext)) {
      router.replace('/');
    }
  }, [
    activeContext,
    loading,
    onboardingRequired,
    pathname,
    router,
    user,
  ]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F1E8] px-4 py-10 text-[#4A4036]">
        <main className="mx-auto max-w-3xl">
          <LoadingPanel label="Checking your session..." />
        </main>
      </div>
    );
  }

  // Never render protected content while redirecting.
  if (!user || onboardingRequired || !activeContext || !isAuthorized) {
    return null;
  }

  return <>{children}</>;
}
