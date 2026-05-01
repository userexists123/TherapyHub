'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import AuthGate from './_components/AuthGate';
import { useAuth } from '@/context/AuthContext';

function navLinkClasses(isActive: boolean) {
  return [
    'rounded-full px-3 py-1.5 transition',
    isActive
      ? 'bg-[#4A4036] text-white shadow-sm'
      : 'text-[#6B5F53] hover:bg-[#F6F1E8] hover:text-[#4A4036]',
  ].join(' ');
}

function ProtectedNav() {
  const { user, orgContext, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  if (!user) return null;

  const role = orgContext?.role;

  async function handleLogout() {
    await logout();
    router.replace('/login');
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5DDD2] bg-[#FFFDF9]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-6">
          <Link
            href="/dashboard"
            className="inline-flex w-fit items-center rounded-full bg-[#4A4036] px-3 py-1.5 text-sm font-semibold text-white shadow-sm"
          >
            TherapyHub
          </Link>

          <nav className="flex flex-wrap items-center gap-2 text-sm">
            <Link
              href="/dashboard"
              className={navLinkClasses(pathname === '/dashboard')}
            >
              Dashboard
            </Link>

            {(role === 'Member' || role === 'OrgAdmin') && (
              <Link
                href="/therapists"
                className={navLinkClasses(pathname === '/therapists')}
              >
                Find Therapists
              </Link>
            )}

            {(role === 'Member' || role === 'OrgAdmin') && (
              <Link
                href="/benefits"
                className={navLinkClasses(pathname === '/benefits')}
              >
                Benefits
              </Link>
            )}

            {role === 'Therapist' && (
              <>
                <Link
                  href="/therapist/profile"
                  className={navLinkClasses(pathname === '/therapist/profile')}
                >
                  My Profile
                </Link>
                <Link
                  href="/therapist/availability"
                  className={navLinkClasses(pathname === '/therapist/availability')}
                >
                  Availability
                </Link>
              </>
            )}

            {role === 'OrgAdmin' && (
              <>
                <Link
                  href="/invites"
                  className={navLinkClasses(pathname === '/invites')}
                >
                  Invites
                </Link>
                <Link
                  href="/audit-logs"
                  className={navLinkClasses(pathname === '/audit-logs')}
                >
                  Audit Logs
                </Link>
                <Link
                  href="/org/settings"
                  className={navLinkClasses(pathname === '/org/settings')}
                >
                  Org Settings
                </Link>
              </>
            )}
          </nav>
        </div>

        <div className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between lg:justify-end">
          <span className="max-w-full truncate text-[#7B6F63] sm:max-w-[22rem]">
            {user.email}
            {role ? ` · ${role}` : ' · No org yet'}
          </span>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-fit rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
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
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </AuthGate>
  );
}