'use client';

import { useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import { useAuth } from '@/context/AuthContext';
import { getContextCapabilities } from '@/lib/context-capabilities';
import type { CreateInviteResponse, InviteRole } from '@/types/invite';
import {
  EmptyState,
  FieldError,
  Notice,
  PageHeader,
  SectionCard,
  Toast,
} from '../_components/Polish';

const ROLE_OPTIONS: InviteRole[] = ['Member', 'Therapist', 'OrgAdmin'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ToastState = {
  tone: 'success' | 'error' | 'info' | 'warning';
  message: string;
} | null;

export default function InvitesPage() {
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const canManageInvites = getContextCapabilities(currentContext).manageInvites;

  const [email, setEmail] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<InviteRole[]>(['Member']);
  const [loading, setLoading] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [toast, setToast] = useState<ToastState>(null);

  const normalizedEmail = useMemo(() => email.trim().toLowerCase(), [email]);

  function validateForm() {
    if (!normalizedEmail) {
      setFieldError('Email is required.');
      return false;
    }

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setFieldError('Enter a valid email address.');
      return false;
    }

    if (!selectedRoles.length) {
      setFieldError('Select at least one role.');
      return false;
    }

    setFieldError('');
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (loading) return;
    if (!validateForm()) return;

    setLoading(true);
    setError('');
    setInviteUrl('');
    setToast(null);

    try {
      const data = await apiFetch<CreateInviteResponse>('/invites', {
        method: 'POST',
        body: JSON.stringify({
          email: normalizedEmail,
          roles: selectedRoles,
        }),
      });

      setInviteUrl(data.invite.inviteUrl);
      setToast({
        tone: 'success',
        message: `Invite created for ${data.invite.email}.`,
      });
      setEmail('');
      setSelectedRoles(['Member']);
    } catch (err: unknown) {
      const message =
        err instanceof ApiError
          ? getErrorMessage(err.code, err.message)
          : err instanceof Error
            ? err.message
            : 'Failed to create invite.';

      setError(message);
      setToast({
        tone: 'error',
        message,
      });
    } finally {
      setLoading(false);
    }
  }

  function toggleRole(role: InviteRole) {
    setSelectedRoles((current) => {
      if (current.includes(role)) {
        const next = current.filter((item) => item !== role);
        return next.length ? next : current;
      }

      return [...current, role];
    });

    if (fieldError) setFieldError('');
  }

  async function copyInviteUrl() {
    if (!inviteUrl) return;

    try {
      await navigator.clipboard.writeText(inviteUrl);
      setToast({
        tone: 'success',
        message: 'Invite link copied to clipboard.',
      });
    } catch {
      setToast({
        tone: 'warning',
        message: 'Copy failed. Select and copy the invite link manually.',
      });
    }
  }

  if (!currentContext) {
    return null;
  }

  if (!canManageInvites) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Access control"
          title="Invites"
          description="Invite management is restricted to organization admins in team-managed contexts."
        />

        <Notice tone="error">Only eligible organization admins can create invites.</Notice>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast ? (
        <Toast
          tone={toast.tone}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      ) : null}

      <PageHeader
        eyebrow="Organization onboarding"
        title="Invites"
        description="Create multi-role invite links for users joining this organization."
      />

      <SectionCard>
        <div className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
          <div>
            <h2 className="text-lg font-semibold text-[#4A4036]">
              Create organization invite
            </h2>
            <p className="mt-1 text-sm leading-6 text-[#7B6F63]">
              Choose the exact role set before sending the link. The backend will validate
              token expiry, one-time use, and organization attachment during acceptance.
            </p>

            {error ? (
              <div className="mt-5">
                <Notice tone="error">{error}</Notice>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-6 max-w-xl space-y-5">
              <div>
                <label className="text-sm font-medium text-[#6B5F53]">
                  Invitee email
                </label>
                <input
                  type="email"
                  required
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldError) setFieldError('');
                  }}
                  onBlur={validateForm}
                  placeholder="person@example.com"
                  aria-invalid={Boolean(fieldError)}
                />
                {fieldError ? <FieldError>{fieldError}</FieldError> : null}
              </div>

              <div>
                <fieldset className="space-y-3">
                  <legend className="text-sm font-medium text-[#6B5F53]">Roles</legend>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {ROLE_OPTIONS.map((option) => {
                      const checked = selectedRoles.includes(option);

                      return (
                        <label
                          key={option}
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                            checked
                              ? 'border-[#C7AD93] bg-[#F8F4EE] text-[#4A4036]'
                              : 'border-[#E5DDD2] bg-white text-[#6B5F53] hover:bg-[#FFFDF9]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRole(option)}
                            className="h-4 w-4 rounded border-[#D8CCBF] text-[#8B6B55] focus:ring-[#D6C3AE]"
                          />
                          <span>{option}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                <p className="mt-1 text-xs text-[#8A7C70]">
                  Multi-role invites are now supported. Use OrgAdmin only for trusted operators who should manage this workspace.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full justify-center rounded-xl bg-[#8B6B55] px-4 py-2.5 text-sm font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {loading ? 'Creating invite...' : 'Create invite'}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-[#EEE4D8] bg-white p-4">
            {inviteUrl ? (
              <div className="space-y-4">
                <div>
                  <p className="text-sm font-semibold text-[#4A4036]">
                    Latest invite link
                  </p>
                  <p className="mt-1 text-xs text-[#8A7C70]">
                    Copy this link now. The recipient can use it from the invite
                    acceptance page.
                  </p>
                </div>

                <div className="break-all rounded-xl border border-[#E5DDD2] bg-[#FFFDF9] p-3 text-sm leading-6 text-[#6B5F53]">
                  {inviteUrl}
                </div>

                <button
                  type="button"
                  onClick={() => void copyInviteUrl()}
                  className="w-full rounded-xl border border-[#D8CCBF] bg-[#F8F4EE] px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F1EADF] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                >
                  Copy link
                </button>
              </div>
            ) : (
              <EmptyState
                title="No invite generated yet"
                description="Create an invite to see the one-time acceptance link here."
              />
            )}
          </div>
        </div>
      </SectionCard>
    </div>
  );
}