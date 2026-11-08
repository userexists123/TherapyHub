'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import AuthGate from './_components/AuthGate';
import EmailVerificationBanner from './_components/EmailVerificationBanner';
import { useAuth } from '@/context/AuthContext';
import { RealtimeProvider } from '@/components/Realtime/RealtimeProvider';
import {
  canAccessProtectedPath,
  getContextCapabilities,
  getContextKindLabel,
  getContextLabel,
  getRolesLabel,
} from '@/lib/context-capabilities';
import type { ActiveContext } from '@/types/auth';

function navLinkClasses(isActive: boolean) {
  return [
    'rounded-full px-3 py-1.5 transition',
    isActive
      ? 'bg-[#4A4036] text-white shadow-sm'
      : 'text-[#6B5F53] hover:bg-[#F6F1E8] hover:text-[#4A4036]',
  ].join(' ');
}

function getVisibleNavItems(activeContext: ActiveContext | null) {
  const capabilities = getContextCapabilities(activeContext);

  return [
    { href: '/dashboard', label: 'Dashboard', visible: true },
    {
      href: '/therapists',
      label: 'Find Therapists',
      visible: capabilities.findTherapists,
    },
    {
      href: '/benefits',
      label: 'Benefits',
      visible: capabilities.viewBenefits,
    },
    {
      href: '/therapist/profile',
      label: 'My Profile',
      visible: capabilities.manageTherapistProfile,
    },
    {
      href: '/therapist/availability',
      label: 'Availability',
      visible: capabilities.manageTherapistAvailability,
    },
    {
      href: '/payments',
      label: 'Payments',
      visible: capabilities.viewPayments,
    },
    {
      href: '/invites',
      label: 'Invites',
      visible: capabilities.manageInvites,
    },
    {
      href: '/audit-logs',
      label: 'Audit Logs',
      visible: capabilities.viewAuditLogs,
    },
    {
      href: '/org/settings',
      label: 'Org Settings',
      visible: capabilities.manageOrgSettings,
    },
  ].filter((item) => item.visible);
}

function ProtectedNav() {
  const {
    user,
    activeContext,
    contexts,
    contextsLoading,
    logout,
    switchContext,
  } = useAuth();

  const router = useRouter();
  const pathname = usePathname();

  const [switchingContextId, setSwitchingContextId] = useState('');
  const [contextSwitchError, setContextSwitchError] = useState('');

  if (!user) return null;

  const visibleNavItems = getVisibleNavItems(activeContext);

  const contextSummary = activeContext
    ? `${getContextKindLabel(activeContext.kind)} · ${getRolesLabel(activeContext.roles)}`
    : 'No active context';

  async function handleLogout() {
    await logout();
    router.replace('/login');
    router.refresh();
  }

  async function handleContextChange(membershipId: string) {
    if (
      !membershipId ||
      membershipId === activeContext?.membershipId ||
      switchingContextId
    ) {
      return;
    }

    const selectedContext = contexts.find(
      (context) => context.membershipId === membershipId
    );

    // Preserve the current URL only if the selected context
    // has permission to access that page.
    const nextLocation =
      selectedContext && canAccessProtectedPath(pathname, selectedContext)
        ? `${window.location.pathname}${window.location.search}${window.location.hash}`
        : '/dashboard';

    setSwitchingContextId(membershipId);
    setContextSwitchError('');

    try {
      // Update the active context in the server-side session.
      await switchContext(membershipId);

      // Perform a full browser reload after the server confirms
      // the new context.
      window.location.replace(nextLocation);
    } catch (error) {
      console.error('Context switch failed:', error);

      setContextSwitchError(
        error instanceof Error
          ? error.message
          : 'Unable to switch account context. Please try again.'
      );

      setSwitchingContextId('');
    }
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
            {visibleNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={navLinkClasses(pathname === item.href)}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between lg:justify-end">
          <div className="flex flex-col gap-1 sm:items-end">
            <span className="max-w-full truncate text-[#7B6F63] sm:max-w-88">
              {user.email}
            </span>

            <span className="max-w-full truncate text-xs text-[#9A8C7D] sm:max-w-88">
              {contextSummary}
            </span>
          </div>

          {contexts.length > 1 ? (
            <label
              className="sr-only"
              htmlFor="active-context-switcher"
            >
              Active context
            </label>
          ) : null}

          {contexts.length > 1 ? (
            <select
              id="active-context-switcher"
              value={activeContext?.membershipId ?? ''}
              onChange={(event) =>
                void handleContextChange(event.target.value)
              }
              disabled={contextsLoading || Boolean(switchingContextId)}
              aria-busy={Boolean(switchingContextId)}
              className="max-w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:cursor-not-allowed disabled:opacity-70 sm:max-w-[18rem]"
            >
              {contexts.map((context) => (
                <option
                  key={context.membershipId}
                  value={context.membershipId}
                >
                  {getContextLabel(context)}
                </option>
              ))}
            </select>
          ) : null}

          {switchingContextId ? (
            <span
              className="text-xs text-[#7B6F63]"
              role="status"
            >
              Switching account...
            </span>
          ) : null}

          {contextSwitchError ? (
            <span
              className="max-w-xs text-xs text-[#9B4B4B]"
              role="alert"
            >
              {contextSwitchError}
            </span>
          ) : null}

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
      <RealtimeProvider>
        <div className="min-h-screen bg-[#F6F1E8] text-[#4A4036]">
          <ProtectedNav />
          <EmailVerificationBanner />

          <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
            {children}
          </main>
        </div>
      </RealtimeProvider>
    </AuthGate>
  );
}