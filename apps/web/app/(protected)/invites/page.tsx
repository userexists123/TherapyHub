'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import type { CreateInviteResponse } from '@/types/invite';

const ROLE_OPTIONS = ['Member', 'Therapist', 'OrgAdmin'] as const;

export default function InvitesPage() {
  const { orgContext } = useAuth();

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<(typeof ROLE_OPTIONS)[number]>('Member');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInviteUrl('');
    setSuccessMessage('');

    try {
      const data = await apiFetch<CreateInviteResponse>('/invites', {
        method: 'POST',
        body: JSON.stringify({
          email,
          role,
        }),
      });

      setInviteUrl(data.invite.inviteUrl);
      setSuccessMessage(`Invite created for ${data.invite.email}.`);
      setEmail('');
      setRole('Member');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to create invite.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function copyInviteUrl() {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    setSuccessMessage('Invite link copied to clipboard.');
  }

  if (orgContext?.role !== 'OrgAdmin' && !orgContext?.role) {
    return null;
  }

  if (orgContext?.role !== 'OrgAdmin') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-[#4A4036]">Invites</h1>
        <section className="bg-[#FFFDF9] rounded-2xl border border-[#E5DDD2] shadow-sm p-6">
          <p className="text-sm text-[#9B4B4B]">
            Only organization admins can create invites.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-[#4A4036]">Invites</h1>

      <section className="bg-[#FFFDF9] rounded-2xl border border-[#E5DDD2] shadow-sm p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-[#4A4036]">Create organization invite</h2>
          <p className="text-sm text-[#7B6F63] mt-1">
            Invite a new member, therapist, or org admin to your organization.
          </p>
        </div>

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

        <form onSubmit={handleSubmit} className="space-y-5 max-w-xl">
          <div>
            <label className="text-sm text-[#6B5F53]">Invitee Email</label>
            <input
              type="email"
              required
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="person@example.com"
            />
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]">Role</label>
            <select
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
              value={role}
              onChange={(e) => setRole(e.target.value as (typeof ROLE_OPTIONS)[number])}
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-[#8B6B55] text-[#FFF8F1] px-4 py-2 text-sm font-medium hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] transition disabled:opacity-60"
          >
            {loading ? 'Creating invite...' : 'Create Invite'}
          </button>
        </form>

        {inviteUrl && (
          <div className="rounded-xl border border-[#E5DDD2] bg-white p-4 space-y-3">
            <p className="text-sm font-medium text-[#4A4036]">Invite link</p>
            <div className="break-all text-sm text-[#6B5F53]">{inviteUrl}</div>
            <button
              type="button"
              onClick={copyInviteUrl}
              className="rounded-xl border border-[#D8CCBF] bg-[#F8F4EE] px-4 py-2 text-sm text-[#4A4036] hover:bg-[#F1EADF] transition"
            >
              Copy Link
            </button>
          </div>
        )}
      </section>
    </div>
  );
}