// apps/web/app/(protected)/layout.tsx
'use client';

import Link from 'next/link';
import AuthGate from './_components/AuthGate';
import { useAuth } from '@/context/AuthContext';

function ProtectedNav() {
  const { user, orgContext, logout } = useAuth();

  if (!user) return null;

  const role = orgContext?.role;

  return (
    <header className="border-b bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="font-semibold">
            TherapyHub
          </Link>

          <nav className="flex items-center gap-4 text-sm text-neutral-700">
            <Link href="/dashboard">Dashboard</Link>

            {role === 'OrgAdmin' && (
              <>
                <Link href="/invites">Invites</Link>
                <Link href="/org/settings">Org Settings</Link>
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-4 text-sm">
          <span className="text-neutral-500">
            {user.email}
            {role ? ` · ${role}` : ''}
          </span>

          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-md border px-3 py-1.5 text-sm hover:bg-neutral-50"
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
      <div className="min-h-screen bg-neutral-50">
        <ProtectedNav />
        <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
      </div>
    </AuthGate>
  );
}