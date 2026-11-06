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

function getFullNameError(value: string, submitted: boolean): string | null {
  if (!value.trim()) return submitted ? 'Full name is required.' : null;
  if (value.trim().length < 2) return 'Full name must be at least 2 characters.';
  if (value.trim().length > 120) return 'Full name must be 120 characters or less.';
  if (!/\p{L}/u.test(value.trim())) return 'Full name must include at least one letter.';
  return null;
}

function getPasswordError(value: string, submitted: boolean): string | null {
  if (!value) return submitted ? 'Password is required.' : null;
  if (value.length < 8) return 'Password must be at least 8 characters.';
  if (value.length > 128) return 'Password must be 128 characters or less.';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

function validateEmailFormat(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim().toLowerCase());
}

function getOrganizationNameError(
  value: string,
  required: boolean,
  submitted: boolean
): string | null {
  if (!required) return null;
  if (!value.trim()) return submitted ? 'Organization name is required.' : null;
  if (value.trim().length < 2) {
    return 'Organization name must be at least 2 characters.';
  }
  return null;
}

/**
 * Displays the existing validation icon and, for invalid fields, an accessible
 * tooltip containing the reason. The tooltip opens on hover and keyboard focus.
 */
function ValidationIndicator({
  state,
  message,
  fieldLabel,
  tooltipId,
}: {
  state: FieldState;
  message?: string | null;
  fieldLabel: string;
  tooltipId: string;
}) {
  if (state === 'empty') return null;

  if (state === 'checking') {
    return (
      <span
        aria-label={`Checking ${fieldLabel.toLowerCase()}`}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#A89278]"
      >
        …
      </span>
    );
  }

  if (state === 'valid') {
    return (
      <span
        aria-label={`${fieldLabel} is valid`}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#2F7D4E]"
      >
        ✓
      </span>
    );
  }

  return (
    <span className="group absolute right-2 top-1/2 z-20 -translate-y-1/2">
      <button
        type="button"
        aria-label={`Why ${fieldLabel.toLowerCase()} is invalid`}
        aria-describedby={tooltipId}
        className="grid h-7 w-7 place-items-center rounded-full text-base font-bold leading-none text-[#B94747] outline-none transition hover:bg-[#FBECEC] focus-visible:ring-2 focus-visible:ring-[#B94747] focus-visible:ring-offset-1"
      >
        <span aria-hidden="true">×</span>
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className="pointer-events-none absolute right-0 top-full w-max max-w-[min(18rem,calc(100vw-3rem))] translate-y-0.5 rounded-lg border border-[#E8CFCF] bg-[#FFFDF9] px-3 py-2 text-xs font-medium leading-relaxed text-[#9B4B4B] opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {message || `${fieldLabel} is invalid. Please check the value.`}
      </span>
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
  const [fullNameServerError, setFullNameServerError] = useState<string | null>(null);
  const [passwordServerError, setPasswordServerError] = useState<string | null>(null);
  const [organizationNameServerError, setOrganizationNameServerError] =
    useState<string | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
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

  const fullNameError =
    fullNameServerError ?? getFullNameError(fullName, submitAttempted);
  const passwordError =
    passwordServerError ?? getPasswordError(password, submitAttempted);
  const organizationNameError =
    organizationNameServerError ??
    getOrganizationNameError(organizationName, needsOrganizationName, submitAttempted);

  const fullNameState: FieldState =
    !fullName && !submitAttempted
      ? 'empty'
      : fullNameError
        ? 'invalid'
        : 'valid';

  const passwordState: FieldState =
    !password && !submitAttempted
      ? 'empty'
      : passwordError
        ? 'invalid'
        : 'valid';

  const organizationNameState: FieldState =
    !needsOrganizationName
      ? 'empty'
      : !organizationName && !submitAttempted
        ? 'empty'
        : organizationNameError
          ? 'invalid'
          : 'valid';

  const emailFormatError = !trimmedEmail
    ? submitAttempted
      ? 'Email address is required.'
      : null
    : !validateEmailFormat(trimmedEmail)
      ? 'Enter a valid email address.'
      : null;
  const emailTooltipMessage = emailFormatError ?? emailError;
  const emailDisplayState: FieldState =
    emailFormatError
      ? 'invalid'
      : !trimmedEmail && !submitAttempted
        ? 'empty'
        : emailState;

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

    if (!trimmedEmail) {
      setEmailState('empty');
      return;
    }

    if (!validateEmailFormat(trimmedEmail)) {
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
              err.message || 'We could not verify this email address. Please try again.'
            )
          );
        } else {
          setEmailError(
            'We could not verify this email address. Check your connection and try again.'
          );
        }
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [trimmedEmail]);

  function getClientValidationError(): string | null {
    if (fullNameServerError) return fullNameServerError;
    if (getFullNameError(fullName, true)) return getFullNameError(fullName, true);
    if (!trimmedEmail) return 'Email address is required.';
    if (!validateEmailFormat(trimmedEmail)) return 'Enter a valid email address.';
    if (emailState === 'checking') return 'Please wait while we verify your email address.';
    if (emailState !== 'valid') {
      return emailError ?? 'We could not verify this email address. Please try again.';
    }
    if (passwordServerError) return passwordServerError;
    if (getPasswordError(password, true)) return getPasswordError(password, true);
    if (needsOrganizationName && organizationNameServerError) {
      return organizationNameServerError;
    }
    if (needsOrganizationName && getOrganizationNameError(organizationName, true, true)) {
      return getOrganizationNameError(organizationName, true, true);
    }
    return null;
  }

  function applyRegistrationFieldError(apiError: ApiError): boolean {
    const message = getErrorMessage(
      apiError.code,
      apiError.message || 'Registration failed. Please try again.'
    );

    switch (apiError.code) {
      case 'FULL_NAME_REQUIRED':
      case 'FULL_NAME_TOO_SHORT':
      case 'FULL_NAME_TOO_LONG':
      case 'FULL_NAME_INVALID':
        setFullNameServerError(message);
        return true;
      case 'EMAIL_EXISTS':
      case 'EMAIL_ALREADY_EXISTS':
      case 'EMAIL_INVALID':
      case 'EMAIL_DOMAIN_INVALID':
      case 'EMAIL_DOMAIN_CANNOT_RECEIVE_MAIL':
        setEmailError(message);
        setEmailState('invalid');
        return true;
      case 'PASSWORD_REQUIRED':
      case 'PASSWORD_TOO_SHORT':
      case 'PASSWORD_TOO_LONG':
      case 'PASSWORD_WEAK':
        setPasswordServerError(message);
        return true;
      case 'ORG_NAME_REQUIRED':
        setOrganizationNameServerError(message);
        return true;
      default:
        return false;
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitting) return;

    setSubmitAttempted(true);
    setError(null);

    const clientValidationError = getClientValidationError();

    if (clientValidationError) {
      if (emailState === 'checking') {
        setEmailError('Please wait while we verify your email address.');
      }
      return;
    }

    setSubmitting(true);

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
        const mappedToField = applyRegistrationFieldError(err);
        if (!mappedToField) {
          setError(
            getErrorMessage(err.code, err.message || 'Registration failed.')
          );
        }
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
          <div
            role="alert"
            className="bg-[#FBECEC] text-[#9B4B4B] text-sm px-4 py-2 rounded-lg border border-[#E8CFCF]"
          >
            {displayError}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <div>
            <label htmlFor="register-full-name" className="text-sm text-[#6B5F53]">
              Full name
            </label>
            <div className="relative mt-1">
              <input
                id="register-full-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setFullNameServerError(null);
                  setError(null);
                }}
                required
                aria-invalid={fullNameState === 'invalid'}
                aria-describedby={fullNameState === 'invalid' ? 'full-name-validation-tooltip' : undefined}
                className="w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 pr-10 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              />
              <ValidationIndicator
                state={fullNameState}
                message={fullNameError}
                fieldLabel="Full name"
                tooltipId="full-name-validation-tooltip"
              />
            </div>
          </div>

          <div>
            <label htmlFor="register-email" className="text-sm text-[#6B5F53]">
              Email
            </label>
            <div className="relative mt-1">
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  const nextEmail = e.target.value;
                  const normalizedEmail = nextEmail.trim();
                  setEmail(nextEmail);
                  setEmailError(null);
                  setEmailState(
                    !normalizedEmail
                      ? 'empty'
                      : validateEmailFormat(normalizedEmail)
                        ? 'checking'
                        : 'invalid'
                  );
                  setError(null);
                }}
                required
                aria-invalid={emailDisplayState === 'invalid'}
                aria-describedby={emailDisplayState === 'invalid' ? 'email-validation-tooltip' : undefined}
                className="w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 pr-10 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              />
              <ValidationIndicator
                state={emailDisplayState}
                message={emailTooltipMessage}
                fieldLabel="Email address"
                tooltipId="email-validation-tooltip"
              />
            </div>
          </div>

          <div>
            <label htmlFor="register-password" className="text-sm text-[#6B5F53]">
              Password
            </label>
            <div className="relative mt-1">
              <input
                id="register-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setPasswordServerError(null);
                  setError(null);
                }}
                required
                aria-invalid={passwordState === 'invalid'}
                aria-describedby={passwordState === 'invalid' ? 'password-validation-tooltip' : undefined}
                className="w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 pr-10 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              />
              <ValidationIndicator
                state={passwordState}
                message={passwordError}
                fieldLabel="Password"
                tooltipId="password-validation-tooltip"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="register-account-setup" className="text-sm text-[#6B5F53]">
              Account setup
            </label>
            <select
              id="register-account-setup"
              value={accountMode}
              onChange={(e) => {
                setAccountMode(e.target.value as AccountMode);
                setOrganizationNameServerError(null);
                setError(null);
              }}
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
              <label
                htmlFor="register-organization-name"
                className="text-sm text-[#6B5F53]"
              >
                Organization name
              </label>
              <div className="relative mt-1">
                <input
                  id="register-organization-name"
                  type="text"
                  value={organizationName}
                  onChange={(e) => {
                    setOrganizationName(e.target.value);
                    setOrganizationNameServerError(null);
                    setError(null);
                  }}
                  required={needsOrganizationName}
                  aria-invalid={organizationNameState === 'invalid'}
                  aria-describedby={organizationNameState === 'invalid' ? 'organization-name-validation-tooltip' : undefined}
                  className="w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 pr-10 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                  placeholder={
                    accountMode === 'company'
                      ? 'Acme Benefits'
                      : 'Northside Wellness'
                  }
                />
                <ValidationIndicator
                  state={organizationNameState}
                  message={organizationNameError}
                  fieldLabel="Organization name"
                  tooltipId="organization-name-validation-tooltip"
                />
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
