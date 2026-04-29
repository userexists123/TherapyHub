'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthGate from './_components/AuthGate';
import { useAuth } from '@/context/AuthContext';

function ProtectedNav() {
  const { user, orgContext, logout } = useAuth();
  const router = useRouter();

  if (!user) return null;

  const role = orgContext?.role;

  async function handleLogout() {
    await logout();
    router.replace('/login');
    router.refresh();
  }

  return (
    <header className="border-b border-[#E5DDD2] bg-[#FFFDF9]">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="font-semibold text-[#4A4036]">
            TherapyHub
          </Link>

          <nav className="flex items-center gap-4 text-sm text-[#6B5F53]">
            <Link href="/dashboard" className="hover:text-[#4A4036]">
              Dashboard
            </Link>

            {(role === 'Member' || role === 'OrgAdmin') && (
              <Link href="/therapists" className="hover:text-[#4A4036]">
                Find Therapists
              </Link>
            )}

            {(role === 'Member' || role === 'OrgAdmin') && (
              <Link href="/benefits" className="hover:text-[#4A4036]">
                Benefits
              </Link>
            )}

            {role === 'Therapist' && (
              <>
                <Link href="/therapist/profile" className="hover:text-[#4A4036]">
                  My Profile
                </Link>
                <Link href="/therapist/availability" className="hover:text-[#4A4036]">
                  Availability
                </Link>
              </>
            )}

            {role === 'OrgAdmin' && (
              <>
                <Link href="/invites" className="hover:text-[#4A4036]">
                  Invites
                </Link>
                <Link href="/audit-logs" className="hover:text-[#4A4036]">
                  Audit Logs
                </Link>
                <Link href="/org/settings" className="hover:text-[#4A4036]">
                  Org Settings
                </Link>
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-4 text-sm">
          <span className="text-[#7B6F63]">
            {user.email}
            {role ? ` · ${role}` : ' · No org yet'}
          </span>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate>
      <div className="min-h-screen bg-[#F6F1E8] text-[#4A4036]">
        <ProtectedNav />
        <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
      </div>
    </AuthGate>
  );
}