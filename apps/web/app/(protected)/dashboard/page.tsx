'use client';

import { useEffect, useMemo, useState } from 'react';

import { SummaryCard } from '@/components/ui/SummaryCard';
import { useAuth } from '@/context/AuthContext';
import { AppointmentSection } from '@/features/dashboard/components/AppointmentSection';
import {
  DEFAULT_DOCUMENTATION_STATE,
  type DashboardAppointmentRole,
  type DocumentationState,
} from '@/features/dashboard/types';
import {
  compareByStartAscending,
  compareByStartDescending,
  formatBenefitWindow,
  getDocumentationEndpoints,
} from '@/features/dashboard/utils';
import { apiFetch, ApiError } from '@/lib/api';
import {
  canViewMemberBenefitSummary,
  getContextCapabilities,
  getPrimaryDashboardMode,
} from '@/lib/context-capabilities';
import { getErrorMessage } from '@/lib/error-messages';
import type {
  Appointment,
  AppointmentListResponse,
  AppointmentNoteListResponse,
  AppointmentNoteResponse,
  AppointmentOutcomeListResponse,
  AppointmentOutcomeResponse,
  AppointmentResponse,
} from '@/types/appointment';
import type {
  CurrentMemberBenefitSummary,
  CurrentMemberBenefitSummaryResponse,
} from '@/types/benefits';

export default function DashboardPage() {
  const { user, activeContext, orgContext } = useAuth();

  const currentContext = activeContext ?? orgContext;

  const dashboardMode = getPrimaryDashboardMode(currentContext);
  const capabilities = getContextCapabilities(currentContext);
  const canLoadMemberBenefits =
    canViewMemberBenefitSummary(currentContext);

  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const [
    documentationByAppointmentId,
    setDocumentationByAppointmentId,
  ] = useState<Record<string, DocumentationState>>({});

  const [memberBenefitSummary, setMemberBenefitSummary] =
    useState<CurrentMemberBenefitSummary | null>(null);

  const [hasBenefitProgramView, setHasBenefitProgramView] =
    useState(false);

  const isMember = dashboardMode === 'member';
  const isTherapist = dashboardMode === 'therapist';

  const isProviderAdmin =
    dashboardMode === 'admin' &&
    currentContext?.kind === 'provider_org';

  const appointmentRole: DashboardAppointmentRole = isMember
    ? 'Member'
    : isTherapist
      ? 'Therapist'
      : 'ProviderAdmin';

  const hasActiveContext = Boolean(currentContext);

  const canUseAppointmentDashboard =
    isMember || isTherapist || isProviderAdmin;

  const appointmentEndpoint = isTherapist
    ? '/appointments/me/schedule'
    : isProviderAdmin
      ? '/appointments/provider/schedule'
      : '/appointments/me';

  function patchDocumentationState(
    appointmentId: string,
    patch: Partial<DocumentationState>
  ) {
    setDocumentationByAppointmentId((current) => ({
      ...current,
      [appointmentId]: {
        ...(current[appointmentId] ??
          DEFAULT_DOCUMENTATION_STATE),
        ...patch,
      },
    }));
  }

  async function loadDocumentation(
    appointmentId: string,
    force = false
  ) {
    const current =
      documentationByAppointmentId[appointmentId] ??
      DEFAULT_DOCUMENTATION_STATE;

    if (current.loaded && !force) {
      return;
    }

    patchDocumentationState(appointmentId, {
      loading: true,
      error: '',
    });

    try {
      const endpoints = getDocumentationEndpoints(
        appointmentRole,
        appointmentId
      );

      const [notesData, outcomesData] = await Promise.all([
        endpoints.notes
          ? apiFetch<AppointmentNoteListResponse>(endpoints.notes)
          : Promise.resolve({ ok: true, notes: [] }),
        apiFetch<AppointmentOutcomeListResponse>(
          endpoints.outcomes
        ),
      ]);

      patchDocumentationState(appointmentId, {
        loading: false,
        loaded: true,
        notes: notesData.notes,
        outcomes: outcomesData.outcomes,
      });
    } catch (err) {
      patchDocumentationState(appointmentId, {
        loading: false,
        error:
          err instanceof ApiError
            ? getErrorMessage(err.code, err.message)
            : err instanceof Error
              ? err.message
              : 'Failed to load documentation.',
      });
    }
  }

  useEffect(() => {
    if (!hasActiveContext) {
      setLoading(false);
      setAppointments([]);
      setMemberBenefitSummary(null);
      setHasBenefitProgramView(false);
      setDocumentationByAppointmentId({});
      return;
    }

    if (!canUseAppointmentDashboard) {
      setLoading(false);
      setAppointments([]);
      setMemberBenefitSummary(null);
      setHasBenefitProgramView(false);
      setDocumentationByAppointmentId({});
      return;
    }

    let cancelled = false;

    async function loadDashboard() {
      try {
        setLoading(true);
        setError('');
        setSuccess('');

        // Clear context-scoped data immediately. This prevents appointments,
        // notes, or benefit information from the previous membership from
        // remaining visible while the newly selected context is loading.
        setAppointments([]);
        setDocumentationByAppointmentId({});
        setMemberBenefitSummary(null);
        setHasBenefitProgramView(false);

        const appointmentData =
          await apiFetch<AppointmentListResponse>(
            appointmentEndpoint
          );

        if (cancelled) {
          return;
        }

        setAppointments(appointmentData.appointments);

        // Only a Member in a consumer organisation is eligible for
        // employer-benefit information.
        //
        // Personal consumers and all provider/therapist contexts
        // must never call this endpoint.
        if (canLoadMemberBenefits) {
          try {
            const summaryData =
              await apiFetch<CurrentMemberBenefitSummaryResponse>(
                '/benefits/me'
              );

            if (cancelled) {
              return;
            }

            setMemberBenefitSummary(summaryData.summary);
            setHasBenefitProgramView(true);
          } catch (err) {
            if (cancelled) {
              return;
            }

            if (
              err instanceof ApiError &&
              err.code === 'CONSUMER_ORG_REQUIRED'
            ) {
              setMemberBenefitSummary(null);
              setHasBenefitProgramView(false);
            } else {
              throw err;
            }
          }
        } else {
          setMemberBenefitSummary(null);
          setHasBenefitProgramView(false);
        }
      } catch (err) {
        if (cancelled) {
          return;
        }

        if (err instanceof ApiError) {
          setError(
            getErrorMessage(err.code, err.message)
          );
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Failed to load appointments.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [
    appointmentEndpoint,
    canLoadMemberBenefits,
    canUseAppointmentDashboard,
    currentContext?.kind,
    currentContext?.membershipId,
    hasActiveContext,
  ]);

  const now = Date.now();

  const upcomingAppointments = useMemo(
    () =>
      appointments
        .filter(
          (appointment) =>
            new Date(appointment.endsAt).getTime() >= now &&
            appointment.status !== 'cancelled' &&
            appointment.status !== 'declined' &&
            appointment.status !== 'completed' &&
            appointment.status !== 'no_show'
        )
        .sort(compareByStartAscending),
    [appointments, now]
  );

  const pendingAppointments = useMemo(
    () =>
      appointments
        .filter(
          (appointment) =>
            appointment.status === 'pending'
        )
        .sort(compareByStartAscending),
    [appointments]
  );

  const completedAppointments = useMemo(
    () =>
      appointments
        .filter(
          (appointment) =>
            appointment.status === 'completed'
        )
        .sort(compareByStartDescending),
    [appointments]
  );

  const pendingPayments = useMemo(
    () =>
      appointments.filter(
        (appointment) =>
          appointment.bookingFundingType === 'PERSONAL' &&
          ['PENDING', 'FAILED', 'CANCELLED'].includes(
            appointment.paymentStatus
          ) &&
          ![
            'declined',
            'cancelled',
            'completed',
            'no_show',
          ].includes(appointment.status)
      ),
    [appointments]
  );

  const pastAppointments = useMemo(
    () =>
      appointments
        .filter(
          (appointment) =>
            new Date(appointment.endsAt).getTime() < now ||
            appointment.status === 'cancelled' ||
            appointment.status === 'declined' ||
            appointment.status === 'completed' ||
            appointment.status === 'no_show'
        )
        .sort(compareByStartDescending),
    [appointments, now]
  );

  async function refreshAppointments() {
    const data =
      await apiFetch<AppointmentListResponse>(
        appointmentEndpoint
      );

    setAppointments(data.appointments);

    if (canLoadMemberBenefits) {
      try {
        const summaryData =
          await apiFetch<CurrentMemberBenefitSummaryResponse>(
            '/benefits/me'
          );

        setMemberBenefitSummary(summaryData.summary);
        setHasBenefitProgramView(true);
      } catch (err) {
        if (
          err instanceof ApiError &&
          err.code === 'CONSUMER_ORG_REQUIRED'
        ) {
          setMemberBenefitSummary(null);
          setHasBenefitProgramView(false);
          return;
        }

        throw err;
      }
    } else {
      setMemberBenefitSummary(null);
      setHasBenefitProgramView(false);
    }
  }

  async function handleCancel(appointmentId: string) {
    try {
      setActionId(appointmentId);
      setError('');
      setSuccess('');

      const data = await apiFetch<AppointmentResponse>(
        `/appointments/${appointmentId}/cancel`,
        {
          method: 'POST',
        }
      );

      setAppointments((current) =>
        current.map((appointment) =>
          appointment.id === appointmentId
            ? data.appointment
            : appointment
        )
      );

      await refreshAppointments();

      setSuccess('Appointment cancelled successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          getErrorMessage(err.code, err.message)
        );
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to cancel appointment.');
      }
    } finally {
      setActionId('');
    }
  }

  async function handleTherapistAction(
    appointmentId: string,
    action: 'confirm' | 'decline'
  ) {
    try {
      setActionId(appointmentId);
      setError('');
      setSuccess('');

      const data = await apiFetch<AppointmentResponse>(
        `/appointments/${appointmentId}/${action}`,
        {
          method: 'POST',
        }
      );

      setAppointments((current) =>
        current.map((appointment) =>
          appointment.id === appointmentId
            ? data.appointment
            : appointment
        )
      );

      await refreshAppointments();

      setSuccess(
        action === 'confirm'
          ? 'Appointment confirmed successfully.'
          : 'Appointment declined successfully.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          getErrorMessage(err.code, err.message)
        );
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(`Failed to ${action} appointment.`);
      }
    } finally {
      setActionId('');
    }
  }

  async function handleComplete(appointmentId: string) {
    try {
      setActionId(appointmentId);
      setError('');
      setSuccess('');

      const data = await apiFetch<AppointmentResponse>(
        `/appointments/${appointmentId}/complete`,
        {
          method: 'POST',
        }
      );

      setAppointments((current) =>
        current.map((appointment) =>
          appointment.id === appointmentId
            ? data.appointment
            : appointment
        )
      );

      await refreshAppointments();

      setSuccess(
        'Appointment marked completed. You can now add notes and outcomes.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          getErrorMessage(err.code, err.message)
        );
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to complete appointment.');
      }
    } finally {
      setActionId('');
    }
  }

  async function handlePaymentSubmitted() {
    setError('');

    setSuccess(
      'Payment submitted. We are checking secure Razorpay server confirmation now.'
    );

    await refreshAppointments();
  }

  async function handlePaymentDismissed() {
    setSuccess('');
    setError('Checkout was closed before payment was submitted.');
  }

  function handlePaymentError(
    _appointmentId: string,
    message: string
  ) {
    setSuccess('');
    setError(message);
  }

  async function handleToggleDocumentation(
    appointmentId: string
  ) {
    const current =
      documentationByAppointmentId[appointmentId] ??
      DEFAULT_DOCUMENTATION_STATE;

    const nextExpanded = !current.expanded;

    patchDocumentationState(appointmentId, {
      expanded: nextExpanded,
    });

    if (nextExpanded) {
      await loadDocumentation(appointmentId);
    }
  }

  async function handleCreateNote(appointmentId: string) {
    const documentation =
      documentationByAppointmentId[appointmentId] ??
      DEFAULT_DOCUMENTATION_STATE;

    try {
      patchDocumentationState(appointmentId, {
        saving: true,
        error: '',
      });

      const data = await apiFetch<AppointmentNoteResponse>(
        `/appointments/${appointmentId}/notes/therapist`,
        {
          method: 'POST',
          body: JSON.stringify({
            content: documentation.noteContent,
            visibility: documentation.noteVisibility,
          }),
        }
      );

      patchDocumentationState(appointmentId, {
        saving: false,
        noteContent: '',
        notes: [
          data.note,
          ...documentation.notes,
        ],
        loaded: true,
      });

      setSuccess('Appointment note saved.');
    } catch (err) {
      patchDocumentationState(appointmentId, {
        saving: false,
        error:
          err instanceof ApiError
            ? getErrorMessage(err.code, err.message)
            : err instanceof Error
              ? err.message
              : 'Failed to save note.',
      });
    }
  }

  async function handleCreateOutcome(appointmentId: string) {
    const documentation =
      documentationByAppointmentId[appointmentId] ??
      DEFAULT_DOCUMENTATION_STATE;

    try {
      patchDocumentationState(appointmentId, {
        saving: true,
        error: '',
      });

      const data = await apiFetch<AppointmentOutcomeResponse>(
        `/appointments/${appointmentId}/outcomes/therapist`,
        {
          method: 'POST',
          body: JSON.stringify({
            summary: documentation.outcomeSummary,
            recommendation:
              documentation.outcomeRecommendation || null,
            visibility: documentation.outcomeVisibility,
          }),
        }
      );

      patchDocumentationState(appointmentId, {
        saving: false,
        outcomeSummary: '',
        outcomeRecommendation: '',
        outcomes: [
          data.outcome,
          ...documentation.outcomes,
        ],
        loaded: true,
      });

      setSuccess('Appointment outcome saved.');
    } catch (err) {
      patchDocumentationState(appointmentId, {
        saving: false,
        error:
          err instanceof ApiError
            ? getErrorMessage(err.code, err.message)
            : err instanceof Error
              ? err.message
              : 'Failed to save outcome.',
      });
    }
  }

  if (!hasActiveContext) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#4A4036]">
            Dashboard
          </h1>

          <p className="mt-2 text-sm text-[#7B6F63]">
            Your account is ready, but you do not have an active organization yet.
          </p>
        </div>

        <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[#4A4036]">
            No organization context
          </h2>

          <p className="mt-2 text-sm text-[#7B6F63]">
            Join an organization through an invite, or register with a workspace if
            you want to operate as a solo provider, clinic admin, or consumer
            organization admin.
          </p>
        </section>
      </div>
    );
  }

  if (
    !capabilities.memberDashboard &&
    !capabilities.therapistDashboard &&
    !isProviderAdmin
  ) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#4A4036]">
            Dashboard
          </h1>

          <p className="mt-2 text-sm text-[#7B6F63]">
            Your role does not have an appointment dashboard yet.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-[#4A4036]">
          Dashboard
        </h1>

        <p className="text-sm text-[#7B6F63]">
          {isMember
            ? canLoadMemberBenefits
              ? 'Track upcoming appointments, pending payments, past history, benefit usage, and member-safe outcomes.'
              : 'Track upcoming appointments, pending payments, past history, and member-safe outcomes.'
            : isTherapist
              ? 'Review appointment requests, payment state, complete sessions, and document completed appointments.'
              : 'Review provider-side appointments, payment state, and permitted documentation surfaces.'}
        </p>

        {user?.email ? (
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
            {user.email}
          </p>
        ) : null}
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

      {loading ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">
            Loading appointments...
          </p>
        </section>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <SummaryCard
              title="Upcoming"
              value={String(upcomingAppointments.length)}
              helper={
                isMember
                  ? 'Appointments that are still ahead on your calendar.'
                  : 'Confirmed or pending sessions still ahead on the schedule.'
              }
            />

            <SummaryCard
              title={isMember ? 'Pending payments' : 'Pending'}
              value={String(
                isMember
                  ? pendingPayments.length
                  : pendingAppointments.length
              )}
              helper={
                isMember
                  ? 'Self-pay appointments still waiting for payment confirmation.'
                  : 'Requests that still need therapist review.'
              }
            />

            <SummaryCard
              title="Completed"
              value={String(completedAppointments.length)}
              helper="Completed appointments can carry notes and outcomes."
            />
          </div>

          {canLoadMemberBenefits && hasBenefitProgramView ? (
            <div className="grid gap-4 md:grid-cols-3">
              <SummaryCard
                title="Sessions remaining"
                value={String(
                  memberBenefitSummary?.sessionsRemaining ?? 0
                )}
                helper={
                  memberBenefitSummary?.enrollment
                    ? `Under ${memberBenefitSummary.enrollment.programName}`
                    : 'No company benefit has been assigned yet.'
                }
              />

              <SummaryCard
                title="Sessions used"
                value={String(
                  memberBenefitSummary?.enrollment?.sessionsUsed ?? 0
                )}
                helper="Usage updates when a booking request is created and rolls back on cancellation or decline."
              />

              <SummaryCard
                title="Benefit window"
                value={
                  memberBenefitSummary?.isCurrentlyActive
                    ? 'Active'
                    : 'Inactive'
                }
                helper={formatBenefitWindow(memberBenefitSummary)}
              />
            </div>
          ) : null}

          {isMember && pendingPayments.length > 0 ? (
            <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFF7E8] p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-[#4A4036]">
                Payment required
              </h2>

              <p className="mt-2 text-sm leading-6 text-[#7B6F63]">
                You have self-pay appointment payments pending. Complete payment
                through Razorpay so the appointment can move forward with secure
                confirmation.
              </p>
            </section>
          ) : null}

          <AppointmentSection
            title="Upcoming appointments"
            description={
              isMember
                ? 'These are your active appointments, pending requests, and payment actions.'
                : 'These appointments are still upcoming for you to review or deliver.'
            }
            emptyTitle="No upcoming appointments"
            emptyDescription={
              isMember
                ? 'Book a therapist session to see it here.'
                : 'New member requests and confirmed sessions will appear here.'
            }
            appointments={upcomingAppointments}
            role={appointmentRole}
            actionId={actionId}
            documentationByAppointmentId={documentationByAppointmentId}
            onCancel={handleCancel}
            onTherapistAction={handleTherapistAction}
            onComplete={handleComplete}
            onPaymentSubmitted={handlePaymentSubmitted}
            onPaymentDismissed={handlePaymentDismissed}
            onPaymentError={handlePaymentError}
            onToggleDocumentation={handleToggleDocumentation}
            onDocumentationChange={patchDocumentationState}
            onCreateNote={handleCreateNote}
            onCreateOutcome={handleCreateOutcome}
          />

          <AppointmentSection
            title="Past and closed appointments"
            description={
              isMember
                ? 'Past appointments show payment state and member-safe summaries when the therapist has shared them.'
                : 'Completed appointments can be reviewed with permitted provider-side documentation and payment visibility.'
            }
            emptyTitle="No past appointments"
            emptyDescription="Once appointments complete, decline, or get cancelled, they will appear here."
            appointments={pastAppointments}
            role={appointmentRole}
            actionId={actionId}
            documentationByAppointmentId={documentationByAppointmentId}
            onCancel={handleCancel}
            onTherapistAction={handleTherapistAction}
            onComplete={handleComplete}
            onPaymentSubmitted={handlePaymentSubmitted}
            onPaymentDismissed={handlePaymentDismissed}
            onPaymentError={handlePaymentError}
            onToggleDocumentation={handleToggleDocumentation}
            onDocumentationChange={patchDocumentationState}
            onCreateNote={handleCreateNote}
            onCreateOutcome={handleCreateOutcome}
          />

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void refreshAppointments()}
              className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
            >
              Refresh dashboard
            </button>
          </div>
        </>
      )}
    </div>
  );
}