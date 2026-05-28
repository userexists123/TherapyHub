'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';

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

export default function LoginPageClient() {
  const { login, isAuthenticated, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reason = searchParams.get('reason');
  const next = searchParams.get('next');
  const reasonMessage = useMemo(() => getReasonMessage(reason), [reason]);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      if (next) {
        router.replace(decodeURIComponent(next));
      } else {
        router.replace('/dashboard');
      }
    }
  }, [authLoading, isAuthenticated, next, router]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitting) return;

    setError('');
    setSubmitting(true);

    try {
      await login({ email, password });

      if (next) {
        router.replace(decodeURIComponent(next));
      } else {
        router.replace('/dashboard');
      }

      router.refresh();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message || 'Login failed.'));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Something went wrong.');
      }
    } finally {
      setSubmitting(false);
    }
  }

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

        {error && (
          <div className="bg-[#FBECEC] text-[#9B4B4B] text-sm px-4 py-2 rounded-lg border border-[#E8CFCF]">
            {error}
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