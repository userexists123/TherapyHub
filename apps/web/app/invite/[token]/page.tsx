'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, ApiError } from '@/lib/api';
import { resetCsrfToken } from '@/lib/csrf';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/lib/error-messages';
import type { InvitePreview, InvitePreviewResponse } from '@/types/invite';
import type { AuthResponse } from '@/types/auth';

function normalizeEmail(email?: string | null) {
  return email?.trim().toLowerCase() ?? '';
}

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const { user, isAuthenticated, loading: authLoading, refreshAuth, logout } = useAuth();

  const token = useMemo(() => {
    const raw = params?.token;
    return Array.isArray(raw) ? raw[0] : raw;
  }, [params]);

  const invitePath = token ? `/invite/${encodeURIComponent(token)}` : '/login';
  const loginHref = `/login?next=${encodeURIComponent(invitePath)}`;

  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(true);

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [submitLoading, setSubmitLoading] = useState(false);
  const [signOutLoading, setSignOutLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loggedInEmailMatchesInvite =
    Boolean(invite?.email) && normalizeEmail(user?.email) === normalizeEmail(invite?.email);
  const loggedInEmailMismatch =
    Boolean(invite?.email && user?.email) && !loggedInEmailMatchesInvite;

  useEffect(() => {
    async function loadInvite() {
      setError('');

      if (!token) {
        setError('Invite token is missing.');
        setLoadingInvite(false);
        return;
      }

      try {
        const data = await apiFetch<InvitePreviewResponse>(`/invites/${token}`);
        setInvite(data.invite);
      } catch (err: unknown) {
        if (err instanceof ApiError) {
          setError(getErrorMessage(err.code, err.message || 'Failed to load invite.'));
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Failed to load invite.');
        }
      } finally {
        setLoadingInvite(false);
      }
    }

    void loadInvite();
  }, [token]);

  function getSubmitErrorMessage(err: unknown) {
    if (err instanceof ApiError) {
      return getErrorMessage(err.code, err.message || 'Failed to accept invite.');
    }

    if (err instanceof Error) {
      return err.message;
    }

    return 'Failed to accept invite.';
  }

  async function finalizeAcceptedInvite(message: string) {
    resetCsrfToken();
    await refreshAuth();

    setSuccessMessage(message);
    router.replace('/dashboard');
    router.refresh();
  }

  async function handleAcceptNewAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || submitLoading) return;

    setError('');
    setSuccessMessage('');
    setSubmitLoading(true);

    try {
      await apiFetch<AuthResponse>('/invites/accept', {
        method: 'POST',
        body: JSON.stringify({
          token,
          fullName,
          password,
        }),
      });

      await finalizeAcceptedInvite('Invite accepted. Redirecting to dashboard...');
    } catch (err: unknown) {
      setError(getSubmitErrorMessage(err));
    } finally {
      setSubmitLoading(false);
    }
  }

  async function handleAcceptExistingAccount() {
    if (!token || submitLoading) return;

    setError('');
    setSuccessMessage('');
    setSubmitLoading(true);

    try {
      await apiFetch<AuthResponse>('/invites/accept-existing', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });

      await finalizeAcceptedInvite('Invite accepted. Redirecting to dashboard...');
    } catch (err: unknown) {
      setError(getSubmitErrorMessage(err));
    } finally {
      setSubmitLoading(false);
    }
  }

  async function handleSignOut() {
    if (signOutLoading) return;

    setSignOutLoading(true);
    setError('');

    try {
      await logout();
    } catch (err: unknown) {
      setError(getSubmitErrorMessage(err));
    } finally {
      setSignOutLoading(false);
    }
  }

  function renderStateCard() {
    if (loadingInvite || authLoading) {
      return (
        <div className="bg-[#FFFDF9] rounded-2xl shadow-lg p-8 border border-[#E5DDD2]">
          <p className="text-sm text-[#7B6F63]">Loading invite...</p>
        </div>
      );
    }

    if (error && !invite) {
      return (
        <div className="bg-[#FFFDF9] rounded-2xl shadow-lg p-8 border border-[#E5DDD2] space-y-4">
          <h1 className="text-2xl font-semibold text-[#4A4036]">Invite unavailable</h1>
          <div className="bg-[#FBECEC] text-[#9B4B4B] text-sm px-4 py-3 rounded-lg border border-[#E8CFCF]">
            {error}
          </div>
          <Link href="/login" className="text-sm text-[#A89278] hover:underline">
            Go to login
          </Link>
        </div>
      );
    }

    if (!invite) return null;

    if (invite.status !== 'valid') {
      const messageMap: Record<string, string> = {
        expired: 'This invite has expired.',
        used: 'This invite has already been used.',
        revoked: 'This invite has been revoked.',
        invalid: 'This invite is invalid.',
      };

      return (
        <div className="bg-[#FFFDF9] rounded-2xl shadow-lg p-8 border border-[#E5DDD2] space-y-4">
          <h1 className="text-2xl font-semibold text-[#4A4036]">Invite unavailable</h1>
          <div className="bg-[#FBECEC] text-[#9B4B4B] text-sm px-4 py-3 rounded-lg border border-[#E8CFCF]">
            {messageMap[invite.status] ?? 'This invite cannot be used.'}
          </div>
          <p className="text-sm text-[#7B6F63]">
            Ask your organization admin to create a new invite.
          </p>
          <Link href="/login" className="text-sm text-[#A89278] hover:underline">
            Go to login
          </Link>
        </div>
      );
    }

    return (
      <div className="w-full max-w-md bg-[#FFFDF9] rounded-2xl shadow-lg p-8 space-y-6 border border-[#E5DDD2]">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-semibold text-[#4A4036]">Accept your invite</h1>
          <p className="text-sm text-[#7B6F63]">
            Join <span className="font-medium text-[#4A4036]">{invite.orgName}</span> as{' '}
            <span className="font-medium text-[#4A4036]">{invite.roles.join(', ')}</span>
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-3 space-y-1">
          <p className="text-xs uppercase tracking-wide text-[#9A8E82]">Invited email</p>
          <p className="text-sm text-[#4A4036]">{invite.email}</p>
        </div>

        {isAuthenticated && user?.email && (
          <div className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-3 space-y-1">
            <p className="text-xs uppercase tracking-wide text-[#9A8E82]">Signed in as</p>
            <p className="text-sm text-[#4A4036]">{user.email}</p>
          </div>
        )}

        {error && (
          <div className="bg-[#FBECEC] text-[#9B4B4B] text-sm px-4 py-2 rounded-lg border border-[#E8CFCF]">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="bg-[#EDF7ED] text-[#35643A] text-sm px-4 py-2 rounded-lg border border-[#CFE6D1]">
            {successMessage}
          </div>
        )}

        {loggedInEmailMismatch && (
          <div className="space-y-4">
            <div className="bg-[#FFF5E6] text-[#7A5730] text-sm px-4 py-3 rounded-lg border border-[#E8D7B8]">
              This invite was sent to {invite.email}. Sign out and log in with that email to accept it.
            </div>
            <button
              type="button"
              disabled={signOutLoading}
              onClick={handleSignOut}
              className="w-full rounded-xl bg-[#8B6B55] text-[#FFF8F1] py-2 font-semibold hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] transition disabled:opacity-60"
            >
              {signOutLoading ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        )}

        {loggedInEmailMatchesInvite && (
          <div className="space-y-4">
            <p className="text-sm text-[#7B6F63]">
              You are already signed in with the invited email. Accepting will add this organization to your account and switch you to that context.
            </p>
            <button
              type="button"
              disabled={submitLoading}
              onClick={handleAcceptExistingAccount}
              className="w-full rounded-xl bg-[#8B6B55] text-[#FFF8F1] py-2 font-semibold hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] transition disabled:opacity-60"
            >
              {submitLoading ? 'Accepting invite...' : 'Accept Invite'}
            </button>
          </div>
        )}

        {!isAuthenticated && (
          <>
            <form onSubmit={handleAcceptNewAccount} className="space-y-5">
              <div>
                <label className="text-sm text-[#6B5F53]">Full Name</label>
                <input
                  required
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <p className="mt-1 text-xs text-[#8A7D71]">Use at least 8 characters.</p>
              </div>

              <button
                type="submit"
                disabled={submitLoading}
                className="w-full rounded-xl bg-[#8B6B55] text-[#FFF8F1] py-2 font-semibold hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] transition disabled:opacity-60"
              >
                {submitLoading ? 'Accepting invite...' : 'Accept Invite'}
              </button>
            </form>

            <p className="text-sm text-center text-[#7B6F63]">
              Already have an account?{' '}
              <Link href={loginHref} className="text-[#A89278] hover:underline">
                Sign in to accept
              </Link>
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
      {renderStateCard()}
    </div>
  );
}