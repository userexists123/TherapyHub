'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import type {
  ResendVerificationResponse,
  VerifyEmailResponse,
} from '@/types/auth';

type VerifyState = 'idle' | 'verifying' | 'success' | 'error';

function getRetryAfterSeconds(details: unknown): number | null {
  if (
    details &&
    typeof details === 'object' &&
    'retryAfterSeconds' in details &&
    typeof (details as { retryAfterSeconds?: unknown }).retryAfterSeconds === 'number'
  ) {
    return Math.max(1, Math.ceil((details as { retryAfterSeconds: number }).retryAfterSeconds));
  }

  return null;
}

export default function VerifyEmailClient() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const sent = searchParams.get('sent');

  const { user, isAuthenticated, refreshAuth } = useAuth();

  const [verifyState, setVerifyState] = useState<VerifyState>(
    token ? 'verifying' : 'idle'
  );
  const [message, setMessage] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);

  const isVerified = Boolean(user?.emailVerifiedAt);

  const introText = useMemo(() => {
    if (isVerified) {
      return 'Your email is verified. You can continue using TherapyHub.';
    }

    if (sent === '0') {
      return 'Your account was created, but we could not send the first verification email. You can request a new one below.';
    }

    return 'Check your inbox for the verification link we sent you.';
  }, [isVerified, sent]);

  useEffect(() => {
    let cancelled = false;

    async function verify() {
      if (!token) return;

      setVerifyState('verifying');
      setMessage(null);

      try {
        await apiFetch<VerifyEmailResponse>('/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });

        if (cancelled) return;

        await refreshAuth();

        if (cancelled) return;

        setVerifyState('success');
        setMessage('Your email has been verified successfully.');
      } catch (err) {
        if (cancelled) return;

        if (err instanceof ApiError) {
          setMessage(getErrorMessage(err.code, err.message || 'Verification failed.'));
        } else if (err instanceof Error) {
          setMessage(err.message);
        } else {
          setMessage('Verification failed. Please request a new link.');
        }

        setVerifyState('error');
      }
    }

    void verify();

    return () => {
      cancelled = true;
    };
  }, [token, refreshAuth]);

  async function handleResend() {
    if (resending) return;

    setResending(true);
    setResendMessage(null);
    setRetryAfterSeconds(null);

    try {
      const response = await apiFetch<ResendVerificationResponse>(
        '/auth/resend-verification',
        {
          method: 'POST',
        }
      );

      setResendMessage(
        response.emailSent
          ? 'Verification email sent. Please check your inbox.'
          : 'We could not send the verification email. Please try again later.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setRetryAfterSeconds(getRetryAfterSeconds(err.details));
        setResendMessage(
          getErrorMessage(err.code, err.message || 'Could not resend verification email.')
        );
      } else if (err instanceof Error) {
        setResendMessage(err.message);
      } else {
        setResendMessage('Could not resend verification email.');
      }
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
      <div className="w-full max-w-lg rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-8 shadow-lg">
        <div className="space-y-3 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#A89278]">
            Email verification
          </p>
          <h1 className="text-2xl font-semibold text-[#4A4036]">
            {verifyState === 'success' || isVerified
              ? 'Email verified'
              : token
                ? 'Verifying your email'
                : 'Verify your email'}
          </h1>
          <p className="text-sm text-[#7B6F63]">{message ?? introText}</p>
        </div>

        {verifyState === 'verifying' ? (
          <div className="mt-6 rounded-xl border border-[#E5DDD2] bg-white px-4 py-3 text-sm text-[#6B5F53]">
            Verifying your link...
          </div>
        ) : null}

        {verifyState === 'error' ? (
          <div className="mt-6 rounded-xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B]">
            {message}
          </div>
        ) : null}

        {resendMessage ? (
          <div className="mt-6 rounded-xl border border-[#E5DDD2] bg-white px-4 py-3 text-sm text-[#6B5F53]">
            <p>{resendMessage}</p>
            {retryAfterSeconds ? (
              <p className="mt-1 text-xs text-[#8A7C70]">
                Try again in about {retryAfterSeconds} seconds.
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-8 flex flex-col gap-3">
          {verifyState === 'success' || isVerified ? (
            <Link
              href="/dashboard"
              className="rounded-xl bg-[#8B6B55] px-4 py-2 text-center font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B]"
            >
              Continue to dashboard
            </Link>
          ) : null}

          {!isVerified && isAuthenticated ? (
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={resending}
              className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm font-medium text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {resending ? 'Sending...' : 'Resend verification email'}
            </button>
          ) : null}

          {!isAuthenticated ? (
            <Link
              href="/login"
              className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-center text-sm font-medium text-[#4A4036] transition hover:bg-[#F6F1E8]"
            >
              Sign in to request a new link
            </Link>
          ) : null}

          <Link
            href="/dashboard"
            className="text-center text-sm text-[#7B6F63] hover:underline"
          >
            Go to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}