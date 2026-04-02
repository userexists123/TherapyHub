'use client';

import AuthGate from './_components/AuthGate';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { logout, orgContext } = useAuth();
  const router = useRouter();

  const logoutFunction = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <AuthGate>
      <div className="min-h-screen bg-[#F6F1E8]">
        <header className="border-b border-[#E5DDD2] bg-[#FFFDF9]">
          <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-6">
              <h1 className="text-[#4A4036] font-semibold">TherapyHub</h1>

              <nav className="flex items-center gap-4 text-sm">
                <Link href="/dashboard" className="text-[#6B5F53] hover:text-[#4A4036]">
                  Dashboard
                </Link>

                {orgContext?.role === 'OrgAdmin' && (
                  <Link href="/invites" className="text-[#6B5F53] hover:text-[#4A4036]">
                    Invites
                  </Link>
                )}
              </nav>
            </div>

            <button
              onClick={() => {
                logoutFunction();
              }}
              className="rounded-xl bg-[#8B6B55] text-[#FFF8F1] px-4 py-2 text-sm font-medium
                         hover:bg-[#7B5E4B]
                         focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]
                         transition"
            >
              Logout
            </button>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-6 py-8">{children}</main>
      </div>
    </AuthGate>
  );
}