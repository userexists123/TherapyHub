'use client';

import { FormEvent, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';

type AccountMode = 'individual' | 'solo' | 'clinic' | 'company';

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accountMode, setAccountMode] = useState<AccountMode>('individual');
  const [organizationName, setOrganizationName] = useState('');
  const [providerFounderIsTherapist, setProviderFounderIsTherapist] =
    useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsOrganizationName = accountMode === 'clinic' || accountMode === 'company';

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

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitting) return;

    if (needsOrganizationName && !organizationName.trim()) {
      setError('Organization name is required for clinic and consumer organization setup.');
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
        fullName,
        email,
        password,
        orgSetup,
      });

      const sent = response.verification?.emailSent ? '1' : '0';

      router.replace(`/verify-email?sent=${sent}`);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message || 'Registration failed.'));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Something went wrong. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
      <div className="w-full max-w-md bg-[#FFFDF9] rounded-2xl shadow-lg p-8 space-y-6 border border-[#E5DDD2]">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-semibold text-[#4A4036]">Create account</h1>
          <p className="text-sm text-[#7B6F63]">
            Start as an individual consumer, or create an organization during signup.
          </p>
        </div>

        {error && (
          <div className="bg-[#FBECEC] text-[#9B4B4B] text-sm px-4 py-2 rounded-lg border border-[#E8CFCF]">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-5">
          <div>
            <label className="text-sm text-[#6B5F53]">Full name</label>
            <input
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
            />
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]">Email</label>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
            />
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]">Password</label>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
            />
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
              <label className="text-sm text-[#6B5F53]">Organization name</label>
              <input
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                required={needsOrganizationName}
                className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                placeholder={
                  accountMode === 'company'
                    ? 'Acme Benefits'
                    : accountMode === 'clinic'
                      ? 'Northside Wellness'
                      : 'My Practice'
                }
              />
            </div>
          ) : null}

          {accountMode === 'clinic' ? (
            <label className="flex items-start gap-3 rounded-xl border border-[#E5DDD2] bg-white px-4 py-3 text-sm text-[#6B5F53]">
              <input
                type="checkbox"
                checked={providerFounderIsTherapist}
                onChange={(e) => setProviderFounderIsTherapist(e.target.checked)}
                className="mt-1"
              />
              <span>
                I will also provide therapy services in this clinic. This gives your
                founder account both OrgAdmin and Therapist access.
              </span>
            </label>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#8B6B55] text-[#FFF8F1] py-2 font-semibold hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] transition disabled:opacity-60"
          >
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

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