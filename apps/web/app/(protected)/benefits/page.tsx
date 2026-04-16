'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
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

export default function BenefitsPage() {
  const { orgContext } = useAuth();
  const role = orgContext?.role;

  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState<Organization | null>(null);
  const [programs, setPrograms] = useState<BenefitProgram[]>([]);
  const [members, setMembers] = useState<OrgBenefitMember[]>([]);
  const [enrollments, setEnrollments] = useState<BenefitEnrollment[]>([]);
  const [memberSummary, setMemberSummary] = useState<CurrentMemberBenefitSummary | null>(null);

  const [programName, setProgramName] = useState('');
  const [programDescription, setProgramDescription] = useState('');
  const [sessionsAllowed, setSessionsAllowed] = useState('6');
  const [validFrom, setValidFrom] = useState('');
  const [validUntil, setValidUntil] = useState('');

  const [selectedMemberMembershipId, setSelectedMemberMembershipId] = useState('');
  const [selectedProgramId, setSelectedProgramId] = useState('');

  const [submittingProgram, setSubmittingProgram] = useState(false);
  const [submittingEnrollment, setSubmittingEnrollment] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isOrgAdmin = role === 'OrgAdmin';
  const isMember = role === 'Member';

  const remainingSessions = memberSummary?.sessionsRemaining ?? 0;
  const activeEnrollment = memberSummary?.enrollment ?? null;

  const activeProgramCount = useMemo(
    () => programs.filter((program) => program.isActive).length,
    [programs]
  );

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

          setPrograms(programData.programs);
          setMembers(memberData.members);
          setEnrollments(enrollmentData.enrollments);

          if (!selectedMemberMembershipId && memberData.members.length > 0) {
            setSelectedMemberMembershipId(memberData.members[0].membershipId);
          }

          if (!selectedProgramId && programData.programs.length > 0) {
            setSelectedProgramId(programData.programs[0].id);
          }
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

    void load();

    return () => {
      cancelled = true;
    };
  }, [isOrgAdmin, isMember, selectedMemberMembershipId, selectedProgramId]);

  async function handleCreateProgram(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submittingProgram) return;

    if (!programName.trim() || !validFrom || !validUntil || !sessionsAllowed.trim()) {
      setError('Fill in all required program fields.');
      return;
    }

    const parsedSessionsAllowed = Number(sessionsAllowed);

    if (!Number.isInteger(parsedSessionsAllowed) || parsedSessionsAllowed <= 0) {
      setError('Sessions allowed must be a positive whole number.');
      return;
    }

    try {
      setSubmittingProgram(true);
      setError('');
      setSuccess('');

      const data = await apiFetch<BenefitProgramResponse>('/benefits/programs', {
        method: 'POST',
        body: JSON.stringify({
          name: programName.trim(),
          description: programDescription.trim() || null,
          sessionsAllowed: parsedSessionsAllowed,
          validFrom: startOfDayIso(validFrom),
          validUntil: endOfDayIso(validUntil),
          isActive: true,
        }),
      });

      const nextPrograms = [...programs, data.program].sort((a, b) =>
        a.validFrom.localeCompare(b.validFrom)
      );

      setPrograms(nextPrograms);
      setProgramName('');
      setProgramDescription('');
      setSessionsAllowed('6');
      setValidFrom('');
      setValidUntil('');
      setSelectedProgramId(data.program.id);
      setSuccess('Benefit program created successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to create benefit program.');
      }
    } finally {
      setSubmittingProgram(false);
    }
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

      setEnrollments((current) => {
        const existingIndex = current.findIndex(
          (item) => item.memberMembershipId === data.enrollment.memberMembershipId
        );

        if (existingIndex === -1) {
          return [...current, data.enrollment];
        }

        const next = [...current];
        next[existingIndex] = data.enrollment;
        return next;
      });

      setSuccess('Benefit enrollment saved successfully.');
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

  if (loading) {
    return (
      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <p className="text-sm text-[#7B6F63]">Loading benefits...</p>
      </section>
    );
  }

  if (!role) {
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

  if (!isOrgAdmin && !isMember) {
    return (
      <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-[#4A4036]">Benefits</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          Your current role does not have a benefits view.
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
              helper="Programs currently marked as active."
            />
            <SummaryCard
              title="Enrolled members"
              value={String(enrollments.length)}
              helper="Members with a current enrollment record."
            />
          </div>

          <section className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleCreateProgram}
              className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm space-y-4"
            >
              <div>
                <h2 className="text-lg font-semibold text-[#4A4036]">Create benefit program</h2>
                <p className="mt-1 text-sm text-[#7B6F63]">
                  Define the quota template company members can be assigned to.
                </p>
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Program name</label>
                <input
                  type="text"
                  value={programName}
                  onChange={(e) => setProgramName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                  placeholder="Employee Mental Health 2026"
                />
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Description</label>
                <textarea
                  value={programDescription}
                  onChange={(e) => setProgramDescription(e.target.value)}
                  rows={3}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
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
                    value={sessionsAllowed}
                    onChange={(e) => setSessionsAllowed(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                  />
                </div>

                <div>
                  <label className="text-sm text-[#6B5F53]">Valid from</label>
                  <input
                    type="date"
                    value={validFrom}
                    onChange={(e) => setValidFrom(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                  />
                </div>

                <div>
                  <label className="text-sm text-[#6B5F53]">Valid until</label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingProgram}
                className="rounded-xl bg-[#8B6B55] px-4 py-2 text-sm font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] disabled:opacity-60"
              >
                {submittingProgram ? 'Saving...' : 'Create program'}
              </button>
            </form>

            <form
              onSubmit={handleAssignEnrollment}
              className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm space-y-4"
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
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                >
                  <option value="">Select member</option>
                  {members.map((member) => (
                    <option key={member.membershipId} value={member.membershipId}>
                      {member.fullName?.trim() || member.email} · {member.email}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Program</label>
                <select
                  value={selectedProgramId}
                  onChange={(e) => setSelectedProgramId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] focus:border-[#D6C3AE] transition"
                >
                  <option value="">Select program</option>
                  {programs.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.name} · {program.sessionsAllowed} sessions
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={submittingEnrollment}
                className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
              >
                {submittingEnrollment ? 'Saving...' : 'Assign benefit'}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#4A4036]">Programs</h2>
            <div className="mt-4 grid gap-4">
              {programs.length === 0 ? (
                <p className="text-sm text-[#7B6F63]">No benefit programs yet.</p>
              ) : (
                programs.map((program) => (
                  <article
                    key={program.id}
                    className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="text-base font-semibold text-[#4A4036]">{program.name}</h3>
                        {program.description ? (
                          <p className="mt-1 text-sm text-[#7B6F63]">{program.description}</p>
                        ) : null}
                      </div>
                      <span className="text-xs text-[#8A7C70]">
                        {program.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="mt-3 text-sm text-[#6B5F53]">
                      {program.sessionsAllowed} sessions · {formatDate(program.validFrom)} to{' '}
                      {formatDate(program.validUntil)}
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
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="text-base font-semibold text-[#4A4036]">
                          {enrollment.memberFullName?.trim() || enrollment.memberEmail}
                        </h3>
                        <p className="mt-1 text-sm text-[#7B6F63]">{enrollment.memberEmail}</p>
                      </div>
                      <span className="text-xs text-[#8A7C70]">{enrollment.programName}</span>
                    </div>

                    <div className="mt-3 text-sm text-[#6B5F53]">
                      Used {enrollment.sessionsUsed} of {enrollment.sessionsAllowed} sessions ·{' '}
                      Valid {formatDate(enrollment.validFrom)} to{' '}
                      {formatDate(enrollment.validUntil)}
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
                  {formatDate(activeEnrollment.validFrom)} to{' '}
                  {formatDate(activeEnrollment.validUntil)}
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