'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import { useAuth } from '@/context/AuthContext';
import { getContextCapabilities } from '@/lib/context-capabilities';
import {
  FieldError,
  LoadingPanel,
  Notice,
  PageHeader,
  SectionCard,
  Toast,
} from '../../_components/Polish';

type OrganizationType = 'clinic' | 'company' | 'solo';

type Organization = {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  createdAt: string;
  updatedAt: string;
};

type OrgResponse = {
  ok: true;
  org: Organization;
};

type ToastState = {
  tone: 'success' | 'error' | 'info' | 'warning';
  message: string;
} | null;

function formatOrgType(type: OrganizationType) {
  switch (type) {
    case 'clinic':
      return 'Provider clinic';
    case 'company':
      return 'Consumer organization';
    case 'solo':
      return 'Solo provider';
    default:
      return type;
  }
}

export default function OrgSettingsPage() {
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const canManageOrgSettings = getContextCapabilities(currentContext).manageOrgSettings;

  const [org, setOrg] = useState<Organization | null>(null);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState>(null);

  useEffect(() => {
    let mounted = true;

    async function loadOrg() {
      if (!canManageOrgSettings) {
        setLoading(false);
        return;
      }

      try {
        setError('');
        const data = await apiFetch<OrgResponse>('/org/me');

        if (!mounted) return;

        setOrg(data.org);
        setName(data.org.name);
      } catch (err) {
        if (!mounted) return;

        const message =
          err instanceof ApiError
            ? getErrorMessage(err.code, err.message)
            : err instanceof Error
              ? err.message
              : 'Failed to load organization settings.';

        setError(message);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void loadOrg();

    return () => {
      mounted = false;
    };
  }, [canManageOrgSettings]);

  function validateName() {
    const trimmed = name.trim();

    if (!trimmed) {
      setFieldError('Organization name is required.');
      return false;
    }

    if (trimmed.length < 2) {
      setFieldError('Organization name must be at least 2 characters.');
      return false;
    }

    if (trimmed.length > 120) {
      setFieldError('Organization name must be 120 characters or fewer.');
      return false;
    }

    setFieldError('');
    return true;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;
    if (!validateName()) return;

    setSaving(true);
    setError('');
    setToast(null);

    try {
      const data = await apiFetch<OrgResponse>('/org/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
        }),
      });

      setOrg(data.org);
      setName(data.org.name);
      setToast({
        tone: 'success',
        message: 'Organization settings saved.',
      });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? getErrorMessage(err.code, err.message)
          : err instanceof Error
            ? err.message
            : 'Failed to save organization settings.';

      setError(message);
      setToast({
        tone: 'error',
        message,
      });
    } finally {
      setSaving(false);
    }
  }

  if (currentContext && !canManageOrgSettings) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Access control"
          title="Organization settings"
          description="Only organization admins in team-managed contexts can update workspace settings."
        />
        <Notice tone="error">You do not have permission to edit organization settings.</Notice>
      </div>
    );
  }

  if (loading) {
    return <LoadingPanel label="Loading organization settings..." />;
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
        eyebrow="Workspace administration"
        title="Organization settings"
        description="Keep the organization identity clean for dashboards, invites, audit logs, and booking-related views."
      />

      {error ? <Notice tone="error">{error}</Notice> : null}

      <SectionCard>
        <div className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="text-sm font-medium text-[#6B5F53]">
                Organization name
              </label>
              <input
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (fieldError) setFieldError('');
                }}
                onBlur={validateName}
                className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                aria-invalid={Boolean(fieldError)}
              />
              {fieldError ? <FieldError>{fieldError}</FieldError> : null}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full justify-center rounded-xl bg-[#8B6B55] px-4 py-2.5 text-sm font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {saving ? 'Saving...' : 'Save settings'}
            </button>
          </form>

          <aside className="rounded-2xl border border-[#EEE4D8] bg-white p-4">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-[#9A8C7D]">
              Current workspace
            </h2>

            <dl className="mt-4 space-y-4 text-sm">
              <div>
                <dt className="font-medium text-[#4A4036]">Name</dt>
                <dd className="mt-1 text-[#6B5F53]">{org?.name ?? '-'}</dd>
              </div>

              <div>
                <dt className="font-medium text-[#4A4036]">Type</dt>
                <dd className="mt-1 text-[#6B5F53]">
                  {org ? formatOrgType(org.type) : '-'}
                </dd>
              </div>

              <div>
                <dt className="font-medium text-[#4A4036]">Slug</dt>
                <dd className="mt-1 break-all text-[#6B5F53]">{org?.slug ?? '-'}</dd>
              </div>
            </dl>
          </aside>
        </div>
      </SectionCard>
    </div>
  );
}