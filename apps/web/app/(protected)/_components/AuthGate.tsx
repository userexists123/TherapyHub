'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { LoadingPanel } from './Polish';

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      const next = encodeURIComponent(pathname || '/dashboard');
      router.replace(`/login?reason=auth-required&next=${next}`);
    }
  }, [loading, user, router, pathname]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F1E8] px-4 py-10 text-[#4A4036]">
        <main className="mx-auto max-w-3xl">
          <LoadingPanel label="Checking your session..." />
        </main>
      </div>
    );
  }

  if (!user) return null;

  return <>{children}</>;
}