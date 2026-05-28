'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { apiFetch, ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import type { ForgotPasswordResponse } from '@/types/auth';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitting) return;

    setSubmitting(true);
    setMessage(null);
    setError(null);

    try {
      const response = await apiFetch<ForgotPasswordResponse>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        }
      );

      setMessage(response.message);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message || 'Could not request reset link.'));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Could not request reset link.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
      <div className="w-full max-w-md bg-[#FFFDF9] rounded-2xl shadow-lg p-8 space-y-6 border border-[#E5DDD2]">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-semibold text-[#4A4036]">Reset password</h1>
          <p className="text-sm text-[#7B6F63]">
            Enter your email and we’ll send a secure password reset link if an
            account exists.
          </p>
        </div>

        {message && (
          <div className="bg-[#EEF8EF] text-[#2F7D4E] text-sm px-4 py-3 rounded-lg border border-[#CDE8D1]">
            {message}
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
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#8B6B55] text-[#FFF8F1] py-2 font-semibold hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] transition disabled:opacity-60"
          >
            {submitting ? 'Sending...' : 'Send reset link'}
          </button>
        </form>

        <p className="text-sm text-center text-[#7B6F63]">
          Remember your password?{' '}
          <Link href="/login" className="text-[#A89278] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}