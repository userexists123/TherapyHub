'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import { useAuth } from '@/context/AuthContext';
import { getContextCapabilities } from '@/lib/context-capabilities';
import type {
  CreateInviteResponse,
  InviteLifecycleStatus,
  InviteListItem,
  InviteListResponse,
  InvitePagination,
  InviteRole,
  ResendInviteResponse,
  RevokeInviteResponse,
} from '@/types/invite';
import type { OrganizationKind } from '@/types/auth';
import {
  EmptyState,
  FieldError,
  Notice,
  PageHeader,
  SectionCard,
  Toast,
} from '../_components/Polish';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PAGE_SIZE = 20;

type InviteRoleOption = {
  label: string;
  description: string;
  roles: InviteRole[];
};

type ToastState = {
  tone: 'success' | 'error' | 'info' | 'warning';
  message: string;
} | null;

const ROLE_OPTIONS_BY_KIND: Partial<Record<OrganizationKind, InviteRoleOption[]>> = {
  consumer_org: [
    {
      label: 'Member',
      description: 'Can receive services and view their own benefit and booking information.',
      roles: ['Member'],
    },
    {
      label: 'Org admin + Member',
      description: 'Can manage consumer-org benefits and admin surfaces, and also receive services.',
      roles: ['OrgAdmin', 'Member'],
    },
  ],
  provider_org: [
    {
      label: 'Therapist',
      description: 'Can manage their profile, availability, and assigned appointments.',
      roles: ['Therapist'],
    },
    {
      label: 'Org admin',
      description: 'Can manage provider organization settings, team surfaces, and invites.',
      roles: ['OrgAdmin'],
    },
    {
      label: 'Org admin + Therapist',
      description: 'Can manage provider admin surfaces and also work as a therapist.',
      roles: ['OrgAdmin', 'Therapist'],
    },
  ],
};

const STATUS_LABELS: Record<InviteLifecycleStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  expired: 'Expired',
  revoked: 'Revoked',
};

const STATUS_BADGE_CLASSNAMES: Record<InviteLifecycleStatus, string> = {
  pending: 'border-[#E3D2B7] bg-[#FFF8EC] text-[#7B5E2A]',
  accepted: 'border-[#CFE6D1] bg-[#EDF7ED] text-[#35643A]',
  expired: 'border-[#E1D8CE] bg-[#F5F0EA] text-[#6F6258]',
  revoked: 'border-[#E8CFCF] bg-[#FBECEC] text-[#9B4B4B]',
};

function sameRoles(a: readonly InviteRole[], b: readonly InviteRole[]) {
  return a.length === b.length && a.every((role) => b.includes(role));
}

function formatDateTime(value: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getStatusDescription(invite: InviteListItem) {
  if (invite.status === 'accepted') {
    return `Accepted ${formatDateTime(invite.acceptedAt)}`;
  }

  if (invite.status === 'expired') {
    return `Expired ${formatDateTime(invite.expiresAt)}`;
  }

  if (invite.status === 'revoked') {
    return `Revoked ${formatDateTime(invite.revokedAt)}`;
  }

  return `Expires ${formatDateTime(invite.expiresAt)}`;
}

function getAllowedRoleOptions(kind?: OrganizationKind | null) {
  if (!kind) return [];
  return ROLE_OPTIONS_BY_KIND[kind] ?? [];
}

function canMutateInvite(invite: InviteListItem) {
  return invite.status === 'pending';
}

function getApiErrorMessage(err: unknown, fallback: string) {
  if (err instanceof ApiError) {
    return getErrorMessage(err.code, err.message);
  }

  if (err instanceof Error) {
    return err.message;
  }

  return fallback;
}

export default function InvitesPage() {
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const capabilities = getContextCapabilities(currentContext);
  const canManageInvites = capabilities.manageInvites;

  const roleOptions = useMemo(
    () => getAllowedRoleOptions(currentContext?.kind),
    [currentContext?.kind]
  );

  const [email, setEmail] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<InviteRole[]>([]);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [mutatingInviteId, setMutatingInviteId] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [toast, setToast] = useState<ToastState>(null);
  const [invites, setInvites] = useState<InviteListItem[]>([]);
  const [pagination, setPagination] = useState<InvitePagination>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const normalizedEmail = useMemo(() => email.trim().toLowerCase(), [email]);

  const selectedRoleOption = useMemo(
    () => roleOptions.find((option) => sameRoles(option.roles, selectedRoles)),
    [roleOptions, selectedRoles]
  );

  useEffect(() => {
    setSelectedRoles(roleOptions[0]?.roles ?? []);
  }, [roleOptions]);

  const loadInvites = useCallback(
    async (page = 1) => {
      if (!canManageInvites) return;

      setListLoading(true);

      try {
        const data = await apiFetch<InviteListResponse>(
          `/invites?page=${page}&pageSize=${PAGE_SIZE}`
        );

        setInvites(data.invites);
        setPagination(data.pagination);
      } catch (err: unknown) {
        setToast({
          tone: 'error',
          message: getApiErrorMessage(err, 'Failed to load invites.'),
        });
      } finally {
        setListLoading(false);
      }
    },
    [canManageInvites]
  );

  useEffect(() => {
    if (canManageInvites) {
      void loadInvites(1);
    }
  }, [canManageInvites, loadInvites]);

  function validateForm() {
    if (!normalizedEmail) {
      setFieldError('Email is required.');
      return false;
    }

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setFieldError('Enter a valid email address.');
      return false;
    }

    if (!selectedRoles.length || !selectedRoleOption) {
      setFieldError('Select a valid role option for this context.');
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

      setInviteUrl(data.invite.inviteUrl ?? '');
      setToast({
        tone: data.invite.emailSent ? 'success' : 'warning',
        message: data.invite.emailSent
          ? `Invite email sent to ${data.invite.email}.`
          : `Invite created for ${data.invite.email}, but email delivery was not confirmed. Copy the link manually.`,
      });
      setEmail('');
      setSelectedRoles(roleOptions[0]?.roles ?? []);
      await loadInvites(1);
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'Failed to create invite.');

      setError(message);
      setToast({
        tone: 'error',
        message,
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleResend(invite: InviteListItem) {
    if (!canMutateInvite(invite) || mutatingInviteId) return;

    setMutatingInviteId(invite.id);
    setToast(null);

    try {
      const data = await apiFetch<ResendInviteResponse>(`/invites/${invite.id}/resend`, {
        method: 'POST',
      });

      setInviteUrl(data.invite.inviteUrl ?? '');
      setToast({
        tone: data.invite.emailSent ? 'success' : 'warning',
        message: data.invite.emailSent
          ? `Invite email resent to ${data.invite.email}.`
          : `Invite was refreshed, but email delivery was not confirmed. Copy the latest link manually.`,
      });
      await loadInvites(pagination.page);
    } catch (err: unknown) {
      setToast({
        tone: 'error',
        message: getApiErrorMessage(err, 'Failed to resend invite.'),
      });
    } finally {
      setMutatingInviteId(null);
    }
  }

  async function handleRevoke(invite: InviteListItem) {
    if (!canMutateInvite(invite) || mutatingInviteId) return;

    const confirmed = window.confirm(`Revoke invite for ${invite.email}?`);
    if (!confirmed) return;

    setMutatingInviteId(invite.id);
    setToast(null);

    try {
      const data = await apiFetch<RevokeInviteResponse>(`/invites/${invite.id}/revoke`, {
        method: 'POST',
      });

      setToast({
        tone: 'success',
        message: `Invite revoked for ${data.invite.email}.`,
      });
      await loadInvites(pagination.page);
    } catch (err: unknown) {
      setToast({
        tone: 'error',
        message: getApiErrorMessage(err, 'Failed to revoke invite.'),
      });
    } finally {
      setMutatingInviteId(null);
    }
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
          description="Invite management is restricted to consumer and provider organization admins."
        />

        <Notice tone="error">
          Invites are disabled for personal consumer and solo provider contexts.
        </Notice>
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
        description="Create context-safe invite links, send them by email, and manage pending invite lifecycle actions."
      />

      <SectionCard>
        <div className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
          <div>
            <h2 className="text-lg font-semibold text-[#4A4036]">
              Create organization invite
            </h2>
            <p className="mt-1 text-sm leading-6 text-[#7B6F63]">
              Role options are restricted by the active context. Consumer orgs can invite
              members or consumer admins. Provider orgs can invite therapists, provider
              admins, or admin therapists.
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
                  <legend className="text-sm font-medium text-[#6B5F53]">
                    Role option
                  </legend>

                  <div className="grid gap-3">
                    {roleOptions.map((option) => {
                      const checked = sameRoles(option.roles, selectedRoles);

                      return (
                        <label
                          key={option.label}
                          className={`cursor-pointer rounded-xl border px-4 py-3 text-sm transition ${
                            checked
                              ? 'border-[#C7AD93] bg-[#F8F4EE] text-[#4A4036]'
                              : 'border-[#E5DDD2] bg-white text-[#6B5F53] hover:bg-[#FFFDF9]'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="radio"
                              name="invite-role-option"
                              checked={checked}
                              onChange={() => {
                                setSelectedRoles(option.roles);
                                if (fieldError) setFieldError('');
                              }}
                              className="mt-1 h-4 w-4 border-[#D8CCBF] text-[#8B6B55] focus:ring-[#D6C3AE]"
                            />
                            <span>
                              <span className="block font-semibold">{option.label}</span>
                              <span className="mt-1 block text-xs leading-5 text-[#8A7C70]">
                                {option.description}
                              </span>
                              <span className="mt-2 inline-flex rounded-full border border-[#E5DDD2] bg-white px-2 py-1 text-xs text-[#6B5F53]">
                                {option.roles.join(' + ')}
                              </span>
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              <button
                type="submit"
                disabled={loading || !roleOptions.length}
                className="inline-flex w-full justify-center rounded-xl bg-[#8B6B55] px-4 py-2.5 text-sm font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {loading ? 'Creating invite...' : 'Create and email invite'}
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
                    Keep this copy-link fallback for demos and email delivery failures.
                    Resending rotates the token and makes the previous link invalid.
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
                description="Create or resend an invite to see the latest one-time acceptance link here."
              />
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard>
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#4A4036]">Invite lifecycle</h2>
            <p className="mt-1 text-sm text-[#7B6F63]">
              Review pending, accepted, revoked, and expired invites for this active context.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadInvites(pagination.page)}
            disabled={listLoading}
            className="rounded-xl border border-[#D8CCBF] bg-[#F8F4EE] px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F1EADF] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {listLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {invites.length ? (
          <div className="overflow-hidden rounded-2xl border border-[#E5DDD2]">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#EDE3D7] text-sm">
                <thead className="bg-[#F8F4EE] text-left text-xs uppercase tracking-wide text-[#7B6F63]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Email</th>
                    <th className="px-4 py-3 font-semibold">Roles</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Created</th>
                    <th className="px-4 py-3 font-semibold">Lifecycle detail</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE3D7] bg-white">
                  {invites.map((invite) => {
                    const mutable = canMutateInvite(invite);
                    const isMutating = mutatingInviteId === invite.id;

                    return (
                      <tr key={invite.id}>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-[#4A4036]">
                          {invite.email}
                        </td>
                        <td className="px-4 py-3 text-[#6B5F53]">
                          {invite.roles.join(' + ')}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
                              STATUS_BADGE_CLASSNAMES[invite.status]
                            }`}
                          >
                            {STATUS_LABELS[invite.status]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[#6B5F53]">
                          {formatDateTime(invite.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[#6B5F53]">
                          <div>{getStatusDescription(invite)}</div>
                          <div className="text-xs text-[#8A7C70]">
                            Resent {invite.resendCount} time
                            {invite.resendCount === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              disabled={!mutable || Boolean(mutatingInviteId)}
                              onClick={() => void handleResend(invite)}
                              className="rounded-lg border border-[#D8CCBF] px-3 py-1.5 text-xs font-semibold text-[#4A4036] transition hover:bg-[#F8F4EE] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isMutating ? 'Working...' : 'Resend'}
                            </button>
                            <button
                              type="button"
                              disabled={!mutable || Boolean(mutatingInviteId)}
                              onClick={() => void handleRevoke(invite)}
                              className="rounded-lg border border-[#E8CFCF] px-3 py-1.5 text-xs font-semibold text-[#9B4B4B] transition hover:bg-[#FBECEC] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Revoke
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 border-t border-[#E5DDD2] bg-[#FFFDF9] px-4 py-3 text-sm text-[#6B5F53] sm:flex-row sm:items-center sm:justify-between">
              <span>
                Showing page {pagination.page}
                {pagination.totalPages ? ` of ${pagination.totalPages}` : ''} ·{' '}
                {pagination.total} total invite{pagination.total === 1 ? '' : 's'}
              </span>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!pagination.hasPreviousPage || listLoading}
                  onClick={() => void loadInvites(pagination.page - 1)}
                  className="rounded-lg border border-[#D8CCBF] px-3 py-1.5 font-medium disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={!pagination.hasNextPage || listLoading}
                  onClick={() => void loadInvites(pagination.page + 1)}
                  className="rounded-lg border border-[#D8CCBF] px-3 py-1.5 font-medium disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            title={listLoading ? 'Loading invites...' : 'No invites yet'}
            description={
              listLoading
                ? 'Fetching the current invite lifecycle state.'
                : 'Create an invite to start tracking its lifecycle here.'
            }
          />
        )}
      </SectionCard>
    </div>
  );
}