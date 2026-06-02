'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import { startGoogleOAuth } from '@/lib/oauth';
import type { CheckEmailResponse } from '@/types/auth';

type AccountMode = 'individual' | 'solo' | 'clinic' | 'company';
type FieldState = 'empty' | 'valid' | 'invalid' | 'checking';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function validateFullName(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 2 && trimmed.length <= 120 && /\p{L}/u.test(trimmed);
}

function validatePassword(value: string): boolean {
  return (
    value.length >= 8 &&
    value.length <= 128 &&
    /[A-Za-z]/.test(value) &&
    /\d/.test(value)
  );
}

function validateEmailFormat(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim().toLowerCase());
}

function ValidationIcon({
  state,
  hideValid = false,
}: {
  state: FieldState;
  hideValid?: boolean;
}) {
  if (state === 'empty') return null;

  if (state === 'checking') {
    return (
      <span
        aria-label="Checking"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#A89278]"
      >
        …
      </span>
    );
  }

  if (state === 'valid') {
    if (hideValid) return null;

    return (
      <span
        aria-label="Valid"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#2F7D4E]"
      >
        ✓
      </span>
    );
  }

  return (
    <span
      aria-label="Invalid"
      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#B94747]"
    >
      ×
    </span>
  );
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

export default function RegisterPageClient() {
  const { register } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accountMode, setAccountMode] = useState<AccountMode>('individual');
  const [organizationName, setOrganizationName] = useState('');
  const [providerFounderIsTherapist, setProviderFounderIsTherapist] =
    useState(false);

  const [emailState, setEmailState] = useState<FieldState>('empty');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const oauthError = searchParams.get('error');
  const oauthErrorMessage = useMemo(
    () =>
      oauthError
        ? getErrorMessage(
            oauthError,
            'Google sign-up could not be completed. Please try again.'
          )
        : null,
    [oauthError]
  );

  const needsOrganizationName =
    accountMode === 'clinic' || accountMode === 'company';
  const trimmedFullName = fullName.trim();
  const trimmedEmail = email.trim().toLowerCase();

  const fullNameState: FieldState = !fullName
    ? 'empty'
    : validateFullName(fullName)
      ? 'valid'
      : 'invalid';

  const passwordState: FieldState = !password
    ? 'empty'
    : validatePassword(password)
      ? 'valid'
      : 'invalid';

  const organizationNameState: FieldState = !needsOrganizationName
    ? 'valid'
    : !organizationName
      ? 'empty'
      : organizationName.trim().length >= 2
        ? 'valid'
        : 'invalid';

  const helperText = useMemo(() => {
    if (accountMode === 'solo') {
      return 'Create a hidden solo provider context with profile and availability access. No organization name is required.';
    }

    if (accountMode === 'clinic') {
      return 'Create a provider workspace. You can also choose therapist access if you will personally provide services.';
    }

    if (accountMode === 'company') {
      return 'Create a consumer organization workspace for employees, students, or members.';
    }

    return 'Create a private personal consumer context so you can immediately search providers and book care.';
  }, [accountMode]);

  useEffect(() => {
    let cancelled = false;

    setEmailError(null);

    if (!email) {
      setEmailState('empty');
      return;
    }

    if (!validateEmailFormat(email)) {
      setEmailState('invalid');
      return;
    }

    setEmailState('checking');

    const timeout = window.setTimeout(async () => {
      try {
        await apiFetch<CheckEmailResponse>('/auth/check-email', {
          method: 'POST',
          body: JSON.stringify({ email: trimmedEmail }),
        });

        if (!cancelled) {
          setEmailState('valid');
          setEmailError(null);
        }
      } catch (err) {
        if (cancelled) return;

        setEmailState('invalid');

        if (err instanceof ApiError) {
          setEmailError(
            getErrorMessage(
              err.code,
              err.message || 'Enter a valid email address.'
            )
          );
        } else if (err instanceof Error) {
          setEmailError(err.message);
        } else {
          setEmailError('Enter a valid email address.');
        }
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [email, trimmedEmail]);

  function getClientValidationError(): string | null {
    if (fullNameState !== 'valid') return 'Enter your full name.';

    if (emailState !== 'valid') {
      return emailError ?? 'Enter a valid email address.';
    }

    if (passwordState !== 'valid') {
      return 'Password must be 8 to 128 characters and include at least one letter and one number.';
    }

    if (needsOrganizationName && organizationNameState !== 'valid') {
      return 'Organization name must be at least 2 characters.';
    }

    return null;
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitting) return;

    const clientValidationError = getClientValidationError();

    if (clientValidationError) {
      setError(clientValidationError);
      return;
    }

    setSubmitting(true);
    setError(null);

    const orgSetup =
      accountMode === 'solo'
        ? { type: 'solo' as const }
        : accountMode === 'clinic' || accountMode === 'company'
          ? {
              name: organizationName.trim(),
              type: accountMode,
              providerFounderIsTherapist:
                accountMode === 'clinic' && providerFounderIsTherapist,
            }
          : undefined;

    try {
      const response = await register({
        fullName: trimmedFullName,
        email: trimmedEmail,
        password,
        orgSetup,
      });

      const sent = response.verification?.emailSent ? '1' : '0';

      router.replace(`/verify-email?sent=${sent}`);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          getErrorMessage(err.code, err.message || 'Registration failed.')
        );
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Something went wrong. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

    function handleGoogleSignup() {
    startGoogleOAuth({
      intent: 'signup',
      returnTo: '/onboarding/choose-path',
    });
  }

  const displayError = error || oauthErrorMessage;

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
      <div className="w-full max-w-md bg-[#FFFDF9] rounded-2xl shadow-lg p-8 space-y-6 border border-[#E5DDD2]">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-semibold text-[#4A4036]">
            Create account
          </h1>
          <p className="text-sm text-[#7B6F63]">
            Start as an individual consumer, or create an organization during
            signup.
          </p>
        </div>

        {displayError && (
          <div className="bg-[#FBECEC] text-[#9B4B4B] text-sm px-4 py-2 rounded-lg border border-[#E8CFCF]">
            {displayError}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <div>
            <label className="text-sm text-[#6B5F53]">Full name</label>
            <div className="relative mt-1">
              <input
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 pr-10 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              />
              <ValidationIcon state={fullNameState} />
            </div>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]">Email</label>
            <div className="relative mt-1">
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 pr-10 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              />
              <ValidationIcon state={emailState} hideValid />
            </div>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]">Password</label>
            <div className="relative mt-1">
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 pr-10 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              />
              <ValidationIcon state={passwordState} />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm text-[#6B5F53]">Account setup</label>
            <select
              value={accountMode}
              onChange={(e) => setAccountMode(e.target.value as AccountMode)}
              className="w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
            >
              <option value="individual">Individual consumer</option>
              <option value="solo">Create a solo provider workspace</option>
              <option value="clinic">Create a clinic workspace</option>
              <option value="company">Create a consumer org workspace</option>
            </select>
            <p className="text-xs text-[#8A7C70]">{helperText}</p>
          </div>

          {needsOrganizationName ? (
            <div>
              <label className="text-sm text-[#6B5F53]">
                Organization name
              </label>
              <div className="relative mt-1">
                <input
                  type="text"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  required={needsOrganizationName}
                  className="w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 pr-10 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                  placeholder={
                    accountMode === 'company'
                      ? 'Acme Benefits'
                      : 'Northside Wellness'
                  }
                />
                <ValidationIcon state={organizationNameState} />
              </div>
            </div>
          ) : null}

          {accountMode === 'clinic' ? (
            <label className="flex items-start gap-3 rounded-xl border border-[#E5DDD2] bg-white px-4 py-3 text-sm text-[#6B5F53]">
              <input
                type="checkbox"
                checked={providerFounderIsTherapist}
                onChange={(e) =>
                  setProviderFounderIsTherapist(e.target.checked)
                }
                className="mt-1"
              />
              <span>
                I will also provide therapy services in this clinic. This gives
                your founder account both OrgAdmin and Therapist access.
              </span>
            </label>
          ) : null}

          <button
            type="submit"
            disabled={submitting || emailState === 'checking'}
            className="w-full rounded-xl bg-[#8B6B55] text-[#FFF8F1] py-2 font-semibold hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] transition disabled:opacity-60"
          >
            {submitting ? 'Creating account...' : 'Create account'}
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
            onClick={handleGoogleSignup}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#D8D0C5] bg-white px-4 py-2.5 text-sm font-semibold text-[#4A4036] shadow-sm transition hover:bg-[#FBF8F3] hover:border-[#CBBEAF] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          >
            <GoogleIcon />
            <span>Sign up with Google</span>
          </button>
        </div>

        <p className="text-sm text-center text-[#7B6F63]">
          Already have an account?{' '}
          <Link href="/login" className="text-[#A89278] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}