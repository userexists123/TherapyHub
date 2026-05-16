'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getContextCapabilities } from '@/lib/context-capabilities';
import { getErrorMessage } from '@/lib/error-messages';
import type {
  BenefitEnrollment,
  BenefitEnrollmentListResponse,
  BenefitMemberListResponse,
  BenefitProgram,
  BenefitProgramListResponse,
  BenefitProgramResponse,
  CurrentMemberBenefitSummary,
  CurrentMemberBenefitSummaryResponse,
  CurrentOrgResponse,
  OrgBenefitMember,
  Organization,
} from '@/types/benefits';

type ProgramFormState = {
  name: string;
  description: string;
  sessionsAllowed: string;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
};

const DEFAULT_PROGRAM_FORM: ProgramFormState = {
  name: '',
  description: '',
  sessionsAllowed: '6',
  validFrom: '',
  validUntil: '',
  isActive: true,
};

function toDateInputValue(value: string) {
  return value.slice(0, 10);
}

function startOfDayIso(date: string) {
  return `${date}T00:00:00.000Z`;
}

function endOfDayIso(date: string) {
  return `${date}T23:59:59.999Z`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString();
}

function sortPrograms(programs: BenefitProgram[]) {
  return [...programs].sort((a, b) => {
    if (a.isActive !== b.isActive) {
      return Number(b.isActive) - Number(a.isActive);
    }

    return a.validFrom.localeCompare(b.validFrom);
  });
}

function upsertEnrollment(
  current: BenefitEnrollment[],
  nextEnrollment: BenefitEnrollment
) {
  const existingIndex = current.findIndex(
    (item) => item.memberMembershipId === nextEnrollment.memberMembershipId
  );

  if (existingIndex === -1) {
    return [...current, nextEnrollment];
  }

  const next = [...current];
  next[existingIndex] = nextEnrollment;
  return next;
}

function removeEnrollment(current: BenefitEnrollment[], enrollmentId: string) {
  return current.filter((item) => item.id !== enrollmentId);
}

function getProgramFormFromProgram(program: BenefitProgram): ProgramFormState {
  return {
    name: program.name,
    description: program.description ?? '',
    sessionsAllowed: String(program.sessionsAllowed),
    validFrom: toDateInputValue(program.validFrom),
    validUntil: toDateInputValue(program.validUntil),
    isActive: program.isActive,
  };
}

function validateProgramForm(form: ProgramFormState) {
  if (!form.name.trim() || !form.validFrom || !form.validUntil || !form.sessionsAllowed.trim()) {
    return 'Fill in all required program fields.';
  }

  const parsedSessionsAllowed = Number(form.sessionsAllowed);

  if (!Number.isInteger(parsedSessionsAllowed) || parsedSessionsAllowed <= 0) {
    return 'Sessions allowed must be a positive whole number.';
  }

  if (
    new Date(endOfDayIso(form.validUntil)).getTime() <=
    new Date(startOfDayIso(form.validFrom)).getTime()
  ) {
    return 'Valid until must be after valid from.';
  }

  return null;
}

function SummaryCard({
  title,
  value,
  helper,
}: {
  title: string;
  value: string;
  helper: string;
}) {
  return (
    <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
      <p className="text-sm text-[#7B6F63]">{title}</p>
      <p className="mt-2 text-3xl font-semibold text-[#4A4036]">{value}</p>
      <p className="mt-2 text-sm text-[#8A7C70]">{helper}</p>
    </section>
  );
}

function ProgramForm({
  title,
  description,
  form,
  onChange,
  onSubmit,
  submitLabel,
  submitting,
  isEditing,
  onCancelEdit,
}: {
  title: string;
  description: string;
  form: ProgramFormState;
  onChange: (next: ProgramFormState) => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  submitLabel: string;
  submitting: boolean;
  isEditing: boolean;
  onCancelEdit: () => void;
}) {
  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      className="space-y-4 rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
    >
      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#4A4036]">{title}</h2>
            <p className="mt-1 text-sm text-[#7B6F63]">{description}</p>
          </div>

          {isEditing ? (
            <button
              type="button"
              onClick={onCancelEdit}
              className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
            >
              Cancel
            </button>
          ) : null}
        </div>
      </div>

      <div>
        <label className="text-sm text-[#6B5F53]">Program name</label>
        <input
          type="text"
          value={form.name}
          onChange={(e) => onChange({ ...form, name: e.target.value })}
          className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          placeholder="Employee Wellness 2026"
        />
      </div>

      <div>
        <label className="text-sm text-[#6B5F53]">Description</label>
        <textarea
          value={form.description}
          onChange={(e) => onChange({ ...form, description: e.target.value })}
          rows={3}
          className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          placeholder="Optional internal note or plan description"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="text-sm text-[#6B5F53]">Sessions allowed</label>
          <input
            type="number"
            min={1}
            step={1}
            value={form.sessionsAllowed}
            onChange={(e) => onChange({ ...form, sessionsAllowed: e.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]">Valid from</label>
          <input
            type="date"
            value={form.validFrom}
            onChange={(e) => onChange({ ...form, validFrom: e.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]">Valid until</label>
          <input
            type="date"
            value={form.validUntil}
            onChange={(e) => onChange({ ...form, validUntil: e.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>
      </div>

      <label className="flex items-center gap-3 rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#4A4036]">
        <input
          type="checkbox"
          checked={form.isActive}
          onChange={(e) => onChange({ ...form, isActive: e.target.checked })}
          className="h-4 w-4 rounded border-[#D0C3B5]"
        />
        Program is active and available for assignments
      </label>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[#8B6B55] px-4 py-2 text-sm font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] disabled:opacity-60"
        >
          {submitting ? 'Saving...' : submitLabel}
        </button>

        {isEditing ? (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F6F1E8]"
          >
            Keep existing values
          </button>
        ) : null}
      </div>
    </form>
  );
}

export default function BenefitsPage() {
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const capabilities = getContextCapabilities(currentContext);

  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState<Organization | null>(null);
  const [programs, setPrograms] = useState<BenefitProgram[]>([]);
  const [members, setMembers] = useState<OrgBenefitMember[]>([]);
  const [enrollments, setEnrollments] = useState<BenefitEnrollment[]>([]);
  const [memberSummary, setMemberSummary] = useState<CurrentMemberBenefitSummary | null>(null);

  const [programForm, setProgramForm] = useState<ProgramFormState>(DEFAULT_PROGRAM_FORM);
  const [editingProgramId, setEditingProgramId] = useState('');

  const [selectedMemberMembershipId, setSelectedMemberMembershipId] = useState('');
  const [selectedProgramId, setSelectedProgramId] = useState('');

  const [submittingProgram, setSubmittingProgram] = useState(false);
  const [submittingEnrollment, setSubmittingEnrollment] = useState(false);
  const [deletingEnrollmentId, setDeletingEnrollmentId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isOrgAdmin = capabilities.manageBenefits;
  const isMember =
    currentContext?.kind === 'consumer_org' && currentContext.roles.includes('Member');

  const remainingSessions = memberSummary?.sessionsRemaining ?? 0;
  const activeEnrollment = memberSummary?.enrollment ?? null;

  const activePrograms = useMemo(
    () => programs.filter((program) => program.isActive),
    [programs]
  );

  const activeProgramCount = activePrograms.length;

  const enrollmentByMemberMembershipId = useMemo(() => {
    return new Map(enrollments.map((enrollment) => [enrollment.memberMembershipId, enrollment]));
  }, [enrollments]);

  const selectedMemberEnrollment = selectedMemberMembershipId
    ? enrollmentByMemberMembershipId.get(selectedMemberMembershipId) ?? null
    : null;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError('');
        setSuccess('');

        const orgData = await apiFetch<CurrentOrgResponse>('/org/me');

        if (cancelled) {
          return;
        }

        setOrg(orgData.org);

        if (orgData.org.type !== 'company') {
          setPrograms([]);
          setMembers([]);
          setEnrollments([]);
          setMemberSummary(null);
          return;
        }

        if (isOrgAdmin) {
          const [programData, memberData, enrollmentData] = await Promise.all([
            apiFetch<BenefitProgramListResponse>('/benefits/programs'),
            apiFetch<BenefitMemberListResponse>('/benefits/members'),
            apiFetch<BenefitEnrollmentListResponse>('/benefits/enrollments'),
          ]);

          if (cancelled) {
            return;
          }

          const nextPrograms = sortPrograms(programData.programs);

          setPrograms(nextPrograms);
          setMembers(memberData.members);
          setEnrollments(enrollmentData.enrollments);
        }

        if (isMember) {
          const summaryData = await apiFetch<CurrentMemberBenefitSummaryResponse>(
            '/benefits/me'
          );

          if (cancelled) {
            return;
          }

          setMemberSummary(summaryData.summary);
        }
      } catch (err) {
        if (cancelled) {
          return;
        }

        if (err instanceof ApiError) {
          setError(getErrorMessage(err.code, err.message));
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Failed to load benefits.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!currentContext) {
      setLoading(false);
      return;
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [currentContext, isOrgAdmin, isMember]);

  useEffect(() => {
    if (!isOrgAdmin) {
      return;
    }

    if (!selectedMemberMembershipId && members.length > 0) {
      setSelectedMemberMembershipId(members[0].membershipId);
    }
  }, [isOrgAdmin, members, selectedMemberMembershipId]);

  useEffect(() => {
    if (!isOrgAdmin) {
      return;
    }

    if (!selectedProgramId) {
      const preferredProgram = activePrograms[0] ?? programs[0] ?? null;

      if (preferredProgram) {
        setSelectedProgramId(preferredProgram.id);
      }

      return;
    }

    const selectedStillExists = programs.some((program) => program.id === selectedProgramId);

    if (!selectedStillExists) {
      const fallbackProgram = activePrograms[0] ?? programs[0] ?? null;
      setSelectedProgramId(fallbackProgram?.id ?? '');
    }
  }, [isOrgAdmin, programs, activePrograms, selectedProgramId]);

  function resetProgramForm() {
    setProgramForm(DEFAULT_PROGRAM_FORM);
    setEditingProgramId('');
  }

  async function handleCreateOrUpdateProgram(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submittingProgram) return;

    const validationError = validateProgramForm(programForm);

    if (validationError) {
      setError(validationError);
      return;
    }

    const parsedSessionsAllowed = Number(programForm.sessionsAllowed);
    const payload = {
      name: programForm.name.trim(),
      description: programForm.description.trim() || null,
      sessionsAllowed: parsedSessionsAllowed,
      validFrom: startOfDayIso(programForm.validFrom),
      validUntil: endOfDayIso(programForm.validUntil),
      isActive: programForm.isActive,
    };

    try {
      setSubmittingProgram(true);
      setError('');
      setSuccess('');

      const endpoint = editingProgramId
        ? `/benefits/programs/${editingProgramId}`
        : '/benefits/programs';
      const method = editingProgramId ? 'PATCH' : 'POST';

      const data = await apiFetch<BenefitProgramResponse>(endpoint, {
        method,
        body: JSON.stringify(payload),
      });

      const nextPrograms = sortPrograms(
        editingProgramId
          ? programs.map((program) =>
              program.id === data.program.id ? data.program : program
            )
          : [...programs, data.program]
      );

      setPrograms(nextPrograms);
      setSelectedProgramId(data.program.id);
      resetProgramForm();
      setSuccess(
        editingProgramId
          ? 'Benefit program updated successfully.'
          : 'Benefit program created successfully.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(
          editingProgramId
            ? 'Failed to update benefit program.'
            : 'Failed to create benefit program.'
        );
      }
    } finally {
      setSubmittingProgram(false);
    }
  }

  function handleStartEdit(program: BenefitProgram) {
    setError('');
    setSuccess('');
    setEditingProgramId(program.id);
    setProgramForm(getProgramFormFromProgram(program));
  }

  async function handleAssignEnrollment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submittingEnrollment) return;

    if (!selectedMemberMembershipId || !selectedProgramId) {
      setError('Select both a member and a benefit program.');
      return;
    }

    try {
      setSubmittingEnrollment(true);
      setError('');
      setSuccess('');

      const data = await apiFetch<{ ok: boolean; enrollment: BenefitEnrollment }>(
        '/benefits/enrollments',
        {
          method: 'POST',
          body: JSON.stringify({
            memberMembershipId: selectedMemberMembershipId,
            programId: selectedProgramId,
          }),
        }
      );

      setEnrollments((current) => upsertEnrollment(current, data.enrollment));
      setSuccess(
        selectedMemberEnrollment
          ? 'Benefit enrollment updated successfully.'
          : 'Benefit enrollment assigned successfully.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to assign benefit enrollment.');
      }
    } finally {
      setSubmittingEnrollment(false);
    }
  }

  async function handleUnassignEnrollment(enrollment: BenefitEnrollment) {
    if (deletingEnrollmentId) {
      return;
    }

    const memberLabel = enrollment.memberFullName?.trim() || enrollment.memberEmail;
    const confirmed = window.confirm(
      `Remove the current benefit assignment for ${memberLabel}?`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingEnrollmentId(enrollment.id);
      setError('');
      setSuccess('');

      await apiFetch<{ ok: boolean }>(`/benefits/enrollments/${enrollment.id}`, {
        method: 'DELETE',
      });

      setEnrollments((current) => removeEnrollment(current, enrollment.id));
      setSuccess('Benefit enrollment removed successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to remove benefit enrollment.');
      }
    } finally {
      setDeletingEnrollmentId('');
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <p className="text-sm text-[#7B6F63]">Loading benefits...</p>
      </section>
    );
  }

  if (!currentContext) {
    return (
      <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-[#4A4036]">Benefits</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          You need an active organization context to access benefits.
        </p>
      </section>
    );
  }

  if (!org) {
    return (
      <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-[#4A4036]">Benefits</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          Organization details could not be loaded.
        </p>
      </section>
    );
  }

  if (org.type !== 'company') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#4A4036]">Benefits</h1>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Benefit quotas are available only for company organizations.
          </p>
        </div>

        <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[#4A4036]">Current org type: {org.type}</h2>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Provider organizations use therapist, availability, and appointment flows. Consumer
            organizations use benefit programs and member enrollments.
          </p>
        </section>
      </div>
    );
  }

  if (!capabilities.viewBenefits) {
    return (
      <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-[#4A4036]">Benefits</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          Your current context does not have a benefits view.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-[#4A4036]">Benefits</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          {isOrgAdmin
            ? 'Manage company benefit programs and assign them to members.'
            : 'Review your current benefit allowance and remaining sessions.'}
        </p>
      </div>

      {error ? (
        <section className="rounded-2xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B] shadow-sm">
          {error}
        </section>
      ) : null}

      {success ? (
        <section className="rounded-2xl border border-[#D8E4D1] bg-[#F3F8EF] px-4 py-3 text-sm text-[#4E6B46] shadow-sm">
          {success}
        </section>
      ) : null}

      {isOrgAdmin ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <SummaryCard
              title="Programs"
              value={String(programs.length)}
              helper="All benefit programs created for this company org."
            />
            <SummaryCard
              title="Active programs"
              value={String(activeProgramCount)}
              helper="Programs currently marked as active and assignable."
            />
            <SummaryCard
              title="Enrolled members"
              value={String(enrollments.length)}
              helper="Members with a current enrollment record."
            />
          </div>

          <section className="grid gap-6 lg:grid-cols-2">
            <ProgramForm
              title={editingProgramId ? 'Edit benefit program' : 'Create benefit program'}
              description={
                editingProgramId
                  ? 'Update quota, validity window, or active state without recreating the program.'
                  : 'Define the quota template company members can be assigned to.'
              }
              form={programForm}
              onChange={setProgramForm}
              onSubmit={handleCreateOrUpdateProgram}
              submitLabel={editingProgramId ? 'Save changes' : 'Create program'}
              submitting={submittingProgram}
              isEditing={Boolean(editingProgramId)}
              onCancelEdit={resetProgramForm}
            />

            <form
              onSubmit={(e) => void handleAssignEnrollment(e)}
              className="space-y-4 rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
            >
              <div>
                <h2 className="text-lg font-semibold text-[#4A4036]">Assign member benefit</h2>
                <p className="mt-1 text-sm text-[#7B6F63]">
                  Attach one active program to a member within this company org.
                </p>
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Member</label>
                <select
                  value={selectedMemberMembershipId}
                  onChange={(e) => setSelectedMemberMembershipId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                >
                  <option value="">Select member</option>
                  {members.map((member) => {
                    const enrollment = enrollmentByMemberMembershipId.get(member.membershipId);

                    return (
                      <option key={member.membershipId} value={member.membershipId}>
                        {member.fullName?.trim() || member.email} · {member.email}
                        {enrollment ? ` · Current: ${enrollment.programName}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Program</label>
                <select
                  value={selectedProgramId}
                  onChange={(e) => setSelectedProgramId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                >
                  <option value="">Select program</option>
                  {activePrograms.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.name} · {program.sessionsAllowed} sessions
                    </option>
                  ))}
                </select>
              </div>

              {selectedMemberEnrollment ? (
                <div className="rounded-2xl border border-[#E5DDD2] bg-white p-4 text-sm text-[#6B5F53]">
                  <p className="font-medium text-[#4A4036]">Current assignment</p>
                  <p className="mt-2">
                    {selectedMemberEnrollment.programName} · Used {selectedMemberEnrollment.sessionsUsed}{' '}
                    of {selectedMemberEnrollment.sessionsAllowed}
                  </p>
                  <p className="mt-1 text-[#7B6F63]">
                    Valid {formatDate(selectedMemberEnrollment.validFrom)} to{' '}
                    {formatDate(selectedMemberEnrollment.validUntil)}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-[#7B6F63]">
                  This member does not have an active enrollment yet.
                </p>
              )}

              <p className="text-sm text-[#7B6F63]">
                Only active programs appear here so expired or paused plans are not assigned by mistake.
              </p>

              <button
                type="submit"
                disabled={submittingEnrollment || members.length === 0 || activePrograms.length === 0}
                className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
              >
                {submittingEnrollment
                  ? 'Saving...'
                  : selectedMemberEnrollment
                    ? 'Update assignment'
                    : 'Assign benefit'}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-[#4A4036]">Programs</h2>
                <p className="mt-1 text-sm text-[#7B6F63]">
                  Review each quota template and switch any one into edit mode when policy changes.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4">
              {programs.length === 0 ? (
                <p className="text-sm text-[#7B6F63]">No benefit programs yet.</p>
              ) : (
                programs.map((program) => (
                  <article
                    key={program.id}
                    className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-[#4A4036]">{program.name}</h3>
                          <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                            {program.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        {program.description ? (
                          <p className="mt-1 text-sm text-[#7B6F63]">{program.description}</p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(program)}
                        className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
                      >
                        Edit
                      </button>
                    </div>

                    <div className="mt-3 grid gap-3 text-sm text-[#6B5F53] sm:grid-cols-3">
                      <div>
                        <p className="font-medium text-[#4A4036]">Quota</p>
                        <p>{program.sessionsAllowed} sessions</p>
                      </div>
                      <div>
                        <p className="font-medium text-[#4A4036]">Valid from</p>
                        <p>{formatDate(program.validFrom)}</p>
                      </div>
                      <div>
                        <p className="font-medium text-[#4A4036]">Valid until</p>
                        <p>{formatDate(program.validUntil)}</p>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#4A4036]">Enrollments</h2>
            <div className="mt-4 grid gap-4">
              {enrollments.length === 0 ? (
                <p className="text-sm text-[#7B6F63]">No enrolled members yet.</p>
              ) : (
                enrollments.map((enrollment) => (
                  <article
                    key={enrollment.id}
                    className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-[#4A4036]">
                            {enrollment.memberFullName?.trim() || enrollment.memberEmail}
                          </h3>
                          <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                            {enrollment.programName}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-[#7B6F63]">{enrollment.memberEmail}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleUnassignEnrollment(enrollment)}
                        disabled={deletingEnrollmentId === enrollment.id}
                        className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
                      >
                        {deletingEnrollmentId === enrollment.id ? 'Removing...' : 'Unassign'}
                      </button>
                    </div>

                    <div className="mt-3 text-sm text-[#6B5F53]">
                      Used {enrollment.sessionsUsed} of {enrollment.sessionsAllowed} sessions ·{' '}
                      Valid {formatDate(enrollment.validFrom)} to {formatDate(enrollment.validUntil)}
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </>
      ) : null}

      {isMember ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            <SummaryCard
              title="Remaining sessions"
              value={String(remainingSessions)}
              helper="Sessions still available under your current benefit."
            />
            <SummaryCard
              title="Current status"
              value={memberSummary?.isCurrentlyActive ? 'Active' : 'Inactive'}
              helper="Whether your benefit is currently usable."
            />
            <SummaryCard
              title="Program"
              value={activeEnrollment?.programName || 'None'}
              helper="Your current assigned company benefit program."
            />
          </div>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#4A4036]">My benefit summary</h2>

            {!activeEnrollment ? (
              <p className="mt-4 text-sm text-[#7B6F63]">
                You do not have an assigned benefit program yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-[#6B5F53]">
                <p>
                  <span className="font-medium text-[#4A4036]">Program:</span>{' '}
                  {activeEnrollment.programName}
                </p>
                <p>
                  <span className="font-medium text-[#4A4036]">Used:</span>{' '}
                  {activeEnrollment.sessionsUsed}
                </p>
                <p>
                  <span className="font-medium text-[#4A4036]">Remaining:</span>{' '}
                  {remainingSessions}
                </p>
                <p>
                  <span className="font-medium text-[#4A4036]">Validity:</span>{' '}
                  {formatDate(activeEnrollment.validFrom)} to {formatDate(activeEnrollment.validUntil)}
                </p>
                {activeEnrollment.programDescription ? (
                  <p>
                    <span className="font-medium text-[#4A4036]">Notes:</span>{' '}
                    {activeEnrollment.programDescription}
                  </p>
                ) : null}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}