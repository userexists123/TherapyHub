'use client';

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';

import { useAuth } from '@/context/AuthContext';

import { AdminBenefitsView } from '@/features/benefits/components/AdminBenefitsView';
import { MemberBenefitsView } from '@/features/benefits/components/MemberBenefitsView';

import type { ProgramFormState } from '@/features/benefits/types';

import {
  DEFAULT_PROGRAM_FORM,
  endOfDayIso,
  getProgramFormFromProgram,
  removeEnrollment,
  sortEnrollments,
  sortPrograms,
  startOfDayIso,
  upsertEnrollment,
  validateProgramForm,
} from '@/features/benefits/utils';

import {
  apiFetch,
  ApiError,
} from '@/lib/api';

import { getContextCapabilities } from '@/lib/context-capabilities';
import { getErrorMessage } from '@/lib/error-messages';

import type {
  BenefitEnrollment,
  BenefitEnrollmentListResponse,
  BenefitEnrollmentResponse,
  BenefitMemberListResponse,
  BenefitProgram,
  BenefitProgramListResponse,
  BenefitProgramResponse,
  BenefitUsageLedger,
  BenefitUsageLedgerResponse,
  ConsumerOrgAnalyticsResponse,
  ConsumerOrgPrivacySafeAnalytics,
  CurrentMemberBenefitSummary,
  CurrentMemberBenefitSummaryResponse,
  CurrentOrgResponse,
  OrgBenefitMember,
  Organization,
} from '@/types/benefits';

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-[#4A4036]">
        {title}
      </h2>

      <p className="mt-2 text-sm text-[#7B6F63]">
        {description}
      </p>
    </section>
  );
}

export default function BenefitsPage() {
  const {
    activeContext,
    orgContext,
  } = useAuth();

  const currentContext =
    activeContext ?? orgContext;

  const capabilities =
    getContextCapabilities(
      currentContext
    );

  const [loading, setLoading] =
    useState(true);

  const [org, setOrg] =
    useState<Organization | null>(null);

  const [programs, setPrograms] =
    useState<BenefitProgram[]>([]);

  const [members, setMembers] =
    useState<OrgBenefitMember[]>([]);

  const [
    enrollments,
    setEnrollments,
  ] = useState<BenefitEnrollment[]>([]);

  const [
    memberSummary,
    setMemberSummary,
  ] =
    useState<CurrentMemberBenefitSummary | null>(
      null
    );

  const [analytics, setAnalytics] =
    useState<ConsumerOrgPrivacySafeAnalytics | null>(
      null
    );

  const [
    programForm,
    setProgramForm,
  ] =
    useState<ProgramFormState>(
      DEFAULT_PROGRAM_FORM
    );

  const [
    editingProgramId,
    setEditingProgramId,
  ] = useState('');

  const [
    selectedMemberMembershipId,
    setSelectedMemberMembershipId,
  ] = useState('');

  const [
    selectedProgramId,
    setSelectedProgramId,
  ] = useState('');

  const [
    expandedEnrollmentId,
    setExpandedEnrollmentId,
  ] = useState('');

  const [
    ledgerByEnrollmentId,
    setLedgerByEnrollmentId,
  ] = useState<
    Record<
      string,
      BenefitUsageLedger[]
    >
  >({});

  const [
    submittingProgram,
    setSubmittingProgram,
  ] = useState(false);

  const [
    submittingEnrollment,
    setSubmittingEnrollment,
  ] = useState(false);

  const [
    selectingEnrollmentId,
    setSelectingEnrollmentId,
  ] = useState('');

  const [
    loadingLedgerEnrollmentId,
    setLoadingLedgerEnrollmentId,
  ] = useState('');

  const [
    deletingEnrollmentId,
    setDeletingEnrollmentId,
  ] = useState('');

  const [error, setError] =
    useState('');

  const [success, setSuccess] =
    useState('');

  const isOrgAdmin =
    capabilities.manageBenefits;

  const isMember =
    currentContext?.kind ===
      'consumer_org' &&
    currentContext.roles.includes(
      'Member'
    );

  const activePrograms = useMemo(
    () =>
      programs.filter(
        (program) =>
          program.isActive
      ),
    [programs]
  );

  const selectedMemberEnrollments =
    useMemo(() => {
      if (
        !selectedMemberMembershipId
      ) {
        return [];
      }

      return enrollments.filter(
        (enrollment) =>
          enrollment.memberMembershipId ===
          selectedMemberMembershipId
      );
    }, [
      enrollments,
      selectedMemberMembershipId,
    ]);

  const selectedMemberHasSelectedProgram =
    selectedMemberEnrollments.some(
      (enrollment) =>
        enrollment.programId ===
        selectedProgramId
    );

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError('');
        setSuccess('');

        const orgData =
          await apiFetch<CurrentOrgResponse>(
            '/org/me'
          );

        if (cancelled) {
          return;
        }

        setOrg(orgData.org);

        if (
          orgData.org.type !==
          'company'
        ) {
          setPrograms([]);
          setMembers([]);
          setEnrollments([]);
          setMemberSummary(null);
          setAnalytics(null);

          return;
        }

        if (isOrgAdmin) {
          const [
            programData,
            memberData,
            enrollmentData,
            analyticsData,
          ] = await Promise.all([
            apiFetch<BenefitProgramListResponse>(
              '/benefits/programs'
            ),

            apiFetch<BenefitMemberListResponse>(
              '/benefits/members'
            ),

            apiFetch<BenefitEnrollmentListResponse>(
              '/benefits/enrollments'
            ),

            apiFetch<ConsumerOrgAnalyticsResponse>(
              '/benefits/analytics'
            ),
          ]);

          if (cancelled) {
            return;
          }

          setPrograms(
            sortPrograms(
              programData.programs
            )
          );

          setMembers(
            memberData.members
          );

          setEnrollments(
            sortEnrollments(
              enrollmentData.enrollments
            )
          );

          setAnalytics(
            analyticsData.analytics
          );
        }

        if (isMember) {
          const summaryData =
            await apiFetch<CurrentMemberBenefitSummaryResponse>(
              '/benefits/me'
            );

          if (cancelled) {
            return;
          }

          setMemberSummary(
            summaryData.summary
          );
        }
      } catch (err) {
        if (cancelled) {
          return;
        }

        if (err instanceof ApiError) {
          setError(
            getErrorMessage(
              err.code,
              err.message
            )
          );
        } else if (
          err instanceof Error
        ) {
          setError(err.message);
        } else {
          setError(
            'Failed to load benefits.'
          );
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
  }, [
    currentContext,
    isOrgAdmin,
    isMember,
  ]);

  useEffect(() => {
    if (!isOrgAdmin) {
      return;
    }

    if (
      !selectedMemberMembershipId &&
      members.length > 0
    ) {
      setSelectedMemberMembershipId(
        members[0].membershipId
      );
    }
  }, [
    isOrgAdmin,
    members,
    selectedMemberMembershipId,
  ]);

  useEffect(() => {
    if (!isOrgAdmin) {
      return;
    }

    if (!selectedProgramId) {
      const preferredProgram =
        activePrograms[0] ??
        programs[0] ??
        null;

      if (preferredProgram) {
        setSelectedProgramId(
          preferredProgram.id
        );
      }

      return;
    }

    const selectedStillExists =
      programs.some(
        (program) =>
          program.id ===
          selectedProgramId
      );

    if (!selectedStillExists) {
      const fallbackProgram =
        activePrograms[0] ??
        programs[0] ??
        null;

      setSelectedProgramId(
        fallbackProgram?.id ?? ''
      );
    }
  }, [
    isOrgAdmin,
    programs,
    activePrograms,
    selectedProgramId,
  ]);

  function resetProgramForm() {
    setProgramForm(
      DEFAULT_PROGRAM_FORM
    );

    setEditingProgramId('');
  }

  async function refreshAdminAnalytics() {
    if (!isOrgAdmin) {
      return;
    }

    const analyticsData =
      await apiFetch<ConsumerOrgAnalyticsResponse>(
        '/benefits/analytics'
      );

    setAnalytics(
      analyticsData.analytics
    );
  }

  async function handleCreateOrUpdateProgram(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (submittingProgram) {
      return;
    }

    const validationError =
      validateProgramForm(
        programForm
      );

    if (validationError) {
      setError(validationError);
      return;
    }

    const payload = {
      name: programForm.name.trim(),

      description:
        programForm.description.trim() ||
        null,

      sessionsAllowed: Number(
        programForm.sessionsAllowed
      ),

      priority: Number(
        programForm.priority
      ),

      validFrom: startOfDayIso(
        programForm.validFrom
      ),

      validUntil: endOfDayIso(
        programForm.validUntil
      ),

      isActive:
        programForm.isActive,
    };

    try {
      setSubmittingProgram(true);
      setError('');
      setSuccess('');

      const endpoint =
        editingProgramId
          ? `/benefits/programs/${editingProgramId}`
          : '/benefits/programs';

      const method =
        editingProgramId
          ? 'PATCH'
          : 'POST';

      const data =
        await apiFetch<BenefitProgramResponse>(
          endpoint,
          {
            method,
            body: JSON.stringify(
              payload
            ),
          }
        );

      const nextPrograms =
        sortPrograms(
          editingProgramId
            ? programs.map(
                (program) =>
                  program.id ===
                  data.program.id
                    ? data.program
                    : program
              )
            : [
                ...programs,
                data.program,
              ]
        );

      setPrograms(nextPrograms);

      setSelectedProgramId(
        data.program.id
      );

      resetProgramForm();

      await refreshAdminAnalytics();

      setSuccess(
        editingProgramId
          ? 'Benefit program updated successfully.'
          : 'Benefit program created successfully.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          getErrorMessage(
            err.code,
            err.message
          )
        );
      } else if (
        err instanceof Error
      ) {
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

  function handleStartEdit(
    program: BenefitProgram
  ) {
    setError('');
    setSuccess('');

    setEditingProgramId(
      program.id
    );

    setProgramForm(
      getProgramFormFromProgram(
        program
      )
    );
  }

  async function handleAssignEnrollment(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (submittingEnrollment) {
      return;
    }

    if (
      !selectedMemberMembershipId ||
      !selectedProgramId
    ) {
      setError(
        'Select both a member and a benefit program.'
      );

      return;
    }

    try {
      setSubmittingEnrollment(
        true
      );

      setError('');
      setSuccess('');

      const data =
        await apiFetch<BenefitEnrollmentResponse>(
          '/benefits/enrollments',
          {
            method: 'POST',

            body: JSON.stringify({
              memberMembershipId:
                selectedMemberMembershipId,

              programId:
                selectedProgramId,

              selected:
                !selectedMemberHasSelectedProgram,
            }),
          }
        );

      setEnrollments((current) =>
        upsertEnrollment(
          current,
          data.enrollment
        )
      );

      await refreshAdminAnalytics();

      setSuccess(
        selectedMemberHasSelectedProgram
          ? 'Benefit enrollment refreshed successfully.'
          : 'Benefit enrollment assigned successfully.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          getErrorMessage(
            err.code,
            err.message
          )
        );
      } else if (
        err instanceof Error
      ) {
        setError(err.message);
      } else {
        setError(
          'Failed to assign benefit enrollment.'
        );
      }
    } finally {
      setSubmittingEnrollment(
        false
      );
    }
  }

  async function handleSelectEnrollment(
    enrollment: BenefitEnrollment
  ) {
    if (selectingEnrollmentId) {
      return;
    }

    try {
      setSelectingEnrollmentId(
        enrollment.id
      );

      setError('');
      setSuccess('');

      const data =
        await apiFetch<BenefitEnrollmentResponse>(
          `/benefits/enrollments/${enrollment.id}/select`,
          {
            method: 'POST',
          }
        );

      setEnrollments((current) =>
        sortEnrollments(
          current.map((item) => {
            if (
              item.memberMembershipId !==
              data.enrollment
                .memberMembershipId
            ) {
              return item;
            }

            if (
              item.id ===
              data.enrollment.id
            ) {
              return data.enrollment;
            }

            return {
              ...item,
              selectedAt: null,
            };
          })
        )
      );

      await refreshAdminAnalytics();

      setSuccess(
        'Default benefit program updated for this member.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          getErrorMessage(
            err.code,
            err.message
          )
        );
      } else if (
        err instanceof Error
      ) {
        setError(err.message);
      } else {
        setError(
          'Failed to select benefit enrollment.'
        );
      }
    } finally {
      setSelectingEnrollmentId('');
    }
  }

  async function handleToggleLedger(
    enrollment: BenefitEnrollment
  ) {
    if (
      expandedEnrollmentId ===
      enrollment.id
    ) {
      setExpandedEnrollmentId('');
      return;
    }

    setExpandedEnrollmentId(
      enrollment.id
    );

    if (
      ledgerByEnrollmentId[
        enrollment.id
      ]
    ) {
      return;
    }

    try {
      setLoadingLedgerEnrollmentId(
        enrollment.id
      );

      setError('');

      const data =
        await apiFetch<BenefitUsageLedgerResponse>(
          `/benefits/enrollments/${enrollment.id}/ledger`
        );

      setLedgerByEnrollmentId(
        (current) => ({
          ...current,
          [enrollment.id]:
            data.ledger,
        })
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          getErrorMessage(
            err.code,
            err.message
          )
        );
      } else if (
        err instanceof Error
      ) {
        setError(err.message);
      } else {
        setError(
          'Failed to load benefit usage ledger.'
        );
      }
    } finally {
      setLoadingLedgerEnrollmentId(
        ''
      );
    }
  }

  async function handleUnassignEnrollment(
    enrollment: BenefitEnrollment
  ) {
    if (deletingEnrollmentId) {
      return;
    }

    const memberLabel =
      enrollment.memberFullName?.trim() ||
      enrollment.memberEmail;

    const confirmed = window.confirm(
      `Remove ${enrollment.programName} from ${memberLabel}? Only unused enrollments can be removed.`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingEnrollmentId(
        enrollment.id
      );

      setError('');
      setSuccess('');

      await apiFetch<{
        ok: boolean;
      }>(
        `/benefits/enrollments/${enrollment.id}`,
        {
          method: 'DELETE',
        }
      );

      setEnrollments((current) =>
        removeEnrollment(
          current,
          enrollment.id
        )
      );

      await refreshAdminAnalytics();

      setSuccess(
        'Benefit enrollment removed successfully.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          getErrorMessage(
            err.code,
            err.message
          )
        );
      } else if (
        err instanceof Error
      ) {
        setError(err.message);
      } else {
        setError(
          'Failed to remove benefit enrollment.'
        );
      }
    } finally {
      setDeletingEnrollmentId('');
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <p className="text-sm text-[#7B6F63]">
          Loading benefits...
        </p>
      </section>
    );
  }

  if (!currentContext) {
    return (
      <EmptyState
        title="Benefits"
        description="You need an active organization context to access benefits."
      />
    );
  }

  if (!org) {
    return (
      <EmptyState
        title="Benefits"
        description="Organization details could not be loaded."
      />
    );
  }

  if (org.type !== 'company') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#4A4036]">
            Benefits
          </h1>

          <p className="mt-2 text-sm text-[#7B6F63]">
            Benefit quotas are available only
            for company organizations.
          </p>
        </div>

        <EmptyState
          title={`Current org type: ${org.type}`}
          description="Provider organizations use therapist, availability, and appointment flows. Consumer organizations use benefit programs, member enrollments, and aggregate analytics."
        />
      </div>
    );
  }

  if (!capabilities.viewBenefits) {
    return (
      <EmptyState
        title="Benefits"
        description="Your current context does not have a benefits view."
      />
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-[#4A4036]">
          Benefits
        </h1>

        <p className="mt-2 text-sm text-[#7B6F63]">
          {isOrgAdmin
            ? 'Manage overlapping benefit programs, selected member programs, current quota windows, usage ledgers, and aggregate HR analytics.'
            : 'Review your current benefit windows, selected program, remaining sessions, and booking funding options.'}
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
        <AdminBenefitsView
          programs={programs}
          activePrograms={
            activePrograms
          }
          members={members}
          enrollments={enrollments}
          analytics={analytics}

          programForm={programForm}
          editingProgramId={
            editingProgramId
          }
          submittingProgram={
            submittingProgram
          }

          onProgramFormChange={
            setProgramForm
          }
          onProgramSubmit={
            handleCreateOrUpdateProgram
          }
          onCancelProgramEdit={
            resetProgramForm
          }
          onStartProgramEdit={
            handleStartEdit
          }

          selectedMemberMembershipId={
            selectedMemberMembershipId
          }
          onSelectedMemberChange={
            setSelectedMemberMembershipId
          }

          selectedProgramId={
            selectedProgramId
          }
          onSelectedProgramChange={
            setSelectedProgramId
          }

          selectedMemberEnrollments={
            selectedMemberEnrollments
          }

          selectedMemberHasSelectedProgram={
            selectedMemberHasSelectedProgram
          }

          submittingEnrollment={
            submittingEnrollment
          }

          onAssignEnrollment={
            handleAssignEnrollment
          }

          expandedEnrollmentId={
            expandedEnrollmentId
          }

          ledgerByEnrollmentId={
            ledgerByEnrollmentId
          }

          selectingEnrollmentId={
            selectingEnrollmentId
          }

          loadingLedgerEnrollmentId={
            loadingLedgerEnrollmentId
          }

          deletingEnrollmentId={
            deletingEnrollmentId
          }

          onSelectEnrollment={
            handleSelectEnrollment
          }

          onToggleLedger={
            handleToggleLedger
          }

          onUnassignEnrollment={
            handleUnassignEnrollment
          }
        />
      ) : null}

      {isMember ? (
        <MemberBenefitsView
          memberSummary={
            memberSummary
          }
        />
      ) : null}
    </div>
  );
}