'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';

type AccountMode = 'individual' | 'solo' | 'clinic' | 'company';

type OnboardingOption = {
  value: AccountMode;
  title: string;
  description: string;
};

const OPTIONS: OnboardingOption[] = [
  {
    value: 'individual',
    title: 'Individual consumer',
    description:
      'Search providers, book sessions, and manage your own appointments privately.',
  },
  {
    value: 'solo',
    title: 'Solo therapist / provider',
    description:
      'Create a solo provider context with therapist profile and availability access.',
  },
  {
    value: 'company',
    title: 'Consumer organization founder',
    description:
      'Create a consumer organization for employees, students, or members. You will be OrgAdmin + Member.',
  },
  {
    value: 'clinic',
    title: 'Provider organization founder',
    description:
      'Create a provider organization for therapists and appointments. You will be OrgAdmin.',
  },
];

export default function ChoosePathClient() {
  const {
    user,
    activeContext,
    loading,
    onboardingRequired,
    completeOnboarding,
    refreshAuth,
  } = useAuth();
  const router = useRouter();

  const [accountMode, setAccountMode] = useState<AccountMode>('individual');
  const [organizationName, setOrganizationName] = useState('');
  const [providerFounderIsTherapist, setProviderFounderIsTherapist] =
    useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const needsOrganizationName =
    accountMode === 'clinic' || accountMode === 'company';

  const selectedOption = useMemo(
    () => OPTIONS.find((option) => option.value === accountMode),
    [accountMode]
  );

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace('/login?reason=auth-required&next=%2Fonboarding%2Fchoose-path');
      return;
    }

    if (!onboardingRequired && activeContext) {
      router.replace('/dashboard');
    }
  }, [activeContext, loading, onboardingRequired, router, user]);

  function getValidationError() {
    if (needsOrganizationName && organizationName.trim().length < 2) {
      return 'Organization name must be at least 2 characters.';
    }

    return null;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitting) return;

    const validationError = getValidationError();

    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError('');

    const orgSetup =
      accountMode === 'solo'
        ? { type: 'solo' as const }
        : accountMode === 'clinic' || accountMode === 'company'
          ? {
              type: accountMode,
              name: organizationName.trim(),
              providerFounderIsTherapist:
                accountMode === 'clinic' && providerFounderIsTherapist,
            }
          : undefined;

    try {
      await completeOnboarding({ orgSetup });
      await refreshAuth();

      router.replace('/dashboard');
      router.refresh();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message || 'Onboarding failed.'));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Onboarding failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || !user || (!onboardingRequired && activeContext)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
        <div className="w-full max-w-2xl bg-[#FFFDF9] rounded-2xl shadow-lg p-8 border border-[#E5DDD2]">
          <p className="text-sm text-[#7B6F63]">Preparing your account...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F1E8] px-4 py-10 text-[#4A4036]">
      <main className="mx-auto max-w-3xl">
        <div className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-lg sm:p-8">
          <div className="space-y-2 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#A89278]">
              Complete setup
            </p>
            <h1 className="text-2xl font-semibold text-[#4A4036]">
              Choose how you want to use TherapyHub
            </h1>
            <p className="text-sm leading-6 text-[#7B6F63]">
              Your Google account is connected as <strong>{user.email}</strong>.
              Now choose the right TherapyHub context before entering the app.
            </p>
          </div>

          {error ? (
            <div className="mt-6 rounded-xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B]">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-8 space-y-6">
            <fieldset className="grid gap-3">
              <legend className="sr-only">Account type</legend>

              {OPTIONS.map((option) => {
                const checked = accountMode === option.value;

                return (
                  <label
                    key={option.value}
                    className={`cursor-pointer rounded-2xl border px-4 py-4 transition ${
                      checked
                        ? 'border-[#C7AD93] bg-[#F8F4EE]'
                        : 'border-[#E5DDD2] bg-white hover:bg-[#FFFDF9]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="accountMode"
                        value={option.value}
                        checked={checked}
                        onChange={() => {
                          setAccountMode(option.value);
                          setError('');
                        }}
                        className="mt-1 h-4 w-4 border-[#D8CCBF] text-[#8B6B55] focus:ring-[#D6C3AE]"
                      />
                      <span>
                        <span className="block font-semibold text-[#4A4036]">
                          {option.title}
                        </span>
                        <span className="mt-1 block text-sm leading-6 text-[#7B6F63]">
                          {option.description}
                        </span>
                      </span>
                    </div>
                  </label>
                );
              })}
            </fieldset>

            {needsOrganizationName ? (
              <div>
                <label className="text-sm font-medium text-[#6B5F53]">
                  Organization name
                </label>
                <input
                  type="text"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  required
                  placeholder={
                    accountMode === 'company'
                      ? 'Acme Benefits'
                      : 'Northside Wellness'
                  }
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                />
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
                  I will also provide therapy services in this provider
                  organization. This gives your account both OrgAdmin and
                  Therapist access.
                </span>
              </label>
            ) : null}

            <div className="rounded-2xl border border-[#EEE4D8] bg-white px-4 py-3">
              <p className="text-sm font-semibold text-[#4A4036]">
                Selected setup
              </p>
              <p className="mt-1 text-sm leading-6 text-[#7B6F63]">
                {selectedOption?.description}
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#8B6B55] px-4 py-2.5 text-sm font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Completing setup...' : 'Complete setup'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}