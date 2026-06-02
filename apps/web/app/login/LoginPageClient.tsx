'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import { startGoogleOAuth } from '@/lib/oauth';

function getReasonMessage(reason: string | null) {
  switch (reason) {
    case 'session-expired':
      return 'Your session expired. Please sign in again.';
    case 'auth-required':
      return 'Please sign in to continue.';
    case 'password-reset':
      return 'Your password was reset. Please sign in with your new password.';
    default:
      return null;
  }
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06L5.84 9.9C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}

export default function LoginPageClient() {
  const {
    login,
    isAuthenticated,
    onboardingRequired,
    loading: authLoading,
  } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reason = searchParams.get('reason');
  const next = searchParams.get('next');
  const oauthError = searchParams.get('error');
  const reasonMessage = useMemo(() => getReasonMessage(reason), [reason]);
  const oauthErrorMessage = useMemo(
    () =>
      oauthError
        ? getErrorMessage(oauthError, 'Google sign-in could not be completed. Please try again.')
        : null,
    [oauthError]
  );

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      if (onboardingRequired) {
        router.replace('/onboarding/choose-path');
      } else if (next) {
        router.replace(decodeURIComponent(next));
      } else {
        router.replace('/dashboard');
      }
    }
  }, [authLoading, isAuthenticated, next, onboardingRequired, router]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitting) return;

    setFormError('');
    setSubmitting(true);

    try {
      const response = await login({ email, password });

      if (response.onboardingRequired || !response.activeContext) {
        router.replace('/onboarding/choose-path');
      } else if (next) {
        router.replace(decodeURIComponent(next));
      } else {
        router.replace('/dashboard');
      }

      router.refresh();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFormError(getErrorMessage(err.code, err.message || 'Login failed.'));
      } else if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError('Something went wrong.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleGoogleLogin() {
    startGoogleOAuth({
      intent: 'login',
      returnTo: next ? decodeURIComponent(next) : '/dashboard',
    });
  }

  const displayError = formError || oauthErrorMessage;

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
      <div className="w-full max-w-md bg-[#FFFDF9] rounded-2xl shadow-lg p-8 space-y-6 border border-[#E5DDD2]">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-semibold text-[#4A4036]">Welcome Back</h1>
          <p className="text-sm text-[#7B6F63]">Sign in to your TherapyHub account</p>
        </div>

        {reasonMessage && (
          <div className="bg-[#FFF7E8] text-[#8A5A16] text-sm px-4 py-3 rounded-lg border border-[#E8D5B5]">
            {reasonMessage}
          </div>
        )}

        {displayError && (
          <div className="bg-[#FBECEC] text-[#9B4B4B] text-sm px-4 py-2 rounded-lg border border-[#E8CFCF]">
            {displayError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="text-sm text-[#6B5F53]">Email</label>
            <input
              type="email"
              required
              autoComplete="email"
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-4">
              <label className="text-sm text-[#6B5F53]">Password</label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-[#A89278] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              required
              autoComplete="current-password"
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#8B6B55] text-[#FFF8F1] py-2 font-semibold hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] transition disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-[#E5DDD2]" />
            <span className="text-xs font-medium uppercase tracking-[0.18em] text-[#9A8B7D]">
              or
            </span>
            <div className="h-px flex-1 bg-[#E5DDD2]" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#D8D0C5] bg-white px-4 py-2.5 text-sm font-semibold text-[#4A4036] shadow-sm transition hover:bg-[#FBF8F3] hover:border-[#CBBEAF] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          >
            <GoogleIcon />
            <span>Continue with Google</span>
          </button>
        </div>

        <p className="text-sm text-center text-[#7B6F63]">
          Don’t have an account?{' '}
          <Link href="/register" className="text-[#A89278] hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}