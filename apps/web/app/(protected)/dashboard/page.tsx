'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { SelfPayCheckoutButton } from '@/components/Payments/SelfPayCheckoutButton';
import { apiFetch, ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import { formatLocalDateTime } from '@/lib/date-time';
import {
  getContextCapabilities,
  getPrimaryDashboardMode,
} from '@/lib/context-capabilities';
import type {
  Appointment,
  AppointmentListResponse,
  AppointmentNote,
  AppointmentNoteListResponse,
  AppointmentNoteResponse,
  AppointmentNoteVisibility,
  AppointmentOutcome,
  AppointmentOutcomeListResponse,
  AppointmentOutcomeResponse,
  AppointmentOutcomeVisibility,
  AppointmentResponse,
  PaymentStatus,
} from '@/types/appointment';
import type {
  CurrentMemberBenefitSummary,
  CurrentMemberBenefitSummaryResponse,
} from '@/types/benefits';

type DashboardAppointmentRole = 'Member' | 'Therapist' | 'ProviderAdmin';

type DocumentationState = {
  expanded: boolean;
  loading: boolean;
  loaded: boolean;
  saving: boolean;
  error: string;
  notes: AppointmentNote[];
  outcomes: AppointmentOutcome[];
  noteContent: string;
  noteVisibility: AppointmentNoteVisibility;
  outcomeSummary: string;
  outcomeRecommendation: string;
  outcomeVisibility: AppointmentOutcomeVisibility;
};

const DEFAULT_DOCUMENTATION_STATE: DocumentationState = {
  expanded: false,
  loading: false,
  loaded: false,
  saving: false,
  error: '',
  notes: [],
  outcomes: [],
  noteContent: '',
  noteVisibility: 'PRIVATE_PROVIDER',
  outcomeSummary: '',
  outcomeRecommendation: '',
  outcomeVisibility: 'PROVIDER_ORG',
};

function getStatusLabel(status: Appointment['status']) {
  switch (status) {
    case 'pending':
      return 'Pending confirmation';
    case 'confirmed':
      return 'Confirmed';
    case 'declined':
      return 'Declined';
    case 'cancelled':
      return 'Cancelled';
    case 'completed':
      return 'Completed';
    case 'no_show':
      return 'No show';
    default:
      return status;
  }
}

function getStatusClasses(status: Appointment['status']) {
  switch (status) {
    case 'pending':
      return 'bg-[#F6F1E8] text-[#6B5F53]';
    case 'confirmed':
      return 'bg-[#ECF8EE] text-[#346043]';
    case 'declined':
    case 'cancelled':
      return 'bg-[#FBECEC] text-[#9B4B4B]';
    case 'completed':
      return 'bg-[#EEF5FB] text-[#315E7C]';
    default:
      return 'bg-[#F3EEE7] text-[#6B5F53]';
  }
}

function getPaymentStatusLabel(status: PaymentStatus) {
  switch (status) {
    case 'NOT_REQUIRED':
      return 'No payment required';
    case 'PENDING':
      return 'Payment pending';
    case 'PAID':
      return 'Paid';
    case 'FAILED':
      return 'Payment failed';
    case 'CANCELLED':
      return 'Payment cancelled';
    case 'REFUNDED':
      return 'Refunded';
    default:
      return status;
  }
}

function getPaymentStatusClasses(status: PaymentStatus) {
  switch (status) {
    case 'NOT_REQUIRED':
      return 'bg-[#F6F1E8] text-[#6B5F53]';
    case 'PENDING':
      return 'bg-[#FFF4D8] text-[#806020]';
    case 'PAID':
      return 'bg-[#ECF8EE] text-[#346043]';
    case 'FAILED':
    case 'CANCELLED':
      return 'bg-[#FBECEC] text-[#9B4B4B]';
    case 'REFUNDED':
      return 'bg-[#EEF5FB] text-[#315E7C]';
    default:
      return 'bg-[#F3EEE7] text-[#6B5F53]';
  }
}

function shouldShowMemberPaymentAction(
  role: DashboardAppointmentRole,
  appointment: Appointment
) {
  if (role !== 'Member') {
    return false;
  }

  if (appointment.bookingFundingType !== 'PERSONAL') {
    return false;
  }

  if (!['PENDING', 'FAILED', 'CANCELLED'].includes(appointment.paymentStatus)) {
    return false;
  }

  return !['declined', 'cancelled', 'completed', 'no_show'].includes(
    appointment.status
  );
}

function shouldShowPaymentStatus(appointment: Appointment) {
  return appointment.bookingFundingType === 'PERSONAL';
}

function compareByStartAscending(a: Appointment, b: Appointment) {
  return new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
}

function compareByStartDescending(a: Appointment, b: Appointment) {
  return new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime();
}

function getCounterpartLabel(
  role: DashboardAppointmentRole,
  appointment: Appointment
) {
  if (role === 'Member') {
    return appointment.therapistName || 'Assigned therapist';
  }

  if (role === 'Therapist') {
    return appointment.memberName?.trim() || appointment.memberEmail || 'Member';
  }

  const therapist = appointment.therapistName || 'Therapist';
  const member = appointment.memberName?.trim() || appointment.memberEmail || 'Member';
  return `${member} with ${therapist}`;
}

function formatBenefitWindow(summary: CurrentMemberBenefitSummary | null) {
  const enrollment = summary?.enrollment;

  if (!enrollment) {
    return 'No active company benefit';
  }

  return `${new Date(enrollment.validFrom).toLocaleDateString()} - ${new Date(
    enrollment.validUntil
  ).toLocaleDateString()}`;
}

function getDocumentationEndpoints(
  role: DashboardAppointmentRole,
  appointmentId: string
) {
  if (role === 'Therapist') {
    return {
      notes: `/appointments/${appointmentId}/notes/therapist`,
      outcomes: `/appointments/${appointmentId}/outcomes/therapist`,
    };
  }

  if (role === 'ProviderAdmin') {
    return {
      notes: `/appointments/${appointmentId}/notes/provider`,
      outcomes: `/appointments/${appointmentId}/outcomes/provider`,
    };
  }

  return {
    notes: '',
    outcomes: `/appointments/${appointmentId}/outcomes/me`,
  };
}

function getDocumentationVisibilityLabel(
  visibility: AppointmentNoteVisibility | AppointmentOutcomeVisibility
) {
  switch (visibility) {
    case 'PRIVATE_PROVIDER':
      return 'Private provider note';
    case 'PROVIDER_ORG':
      return 'Provider org visible';
    case 'MEMBER_SUMMARY':
      return 'Member-safe summary';
    default:
      return visibility;
  }
}

function DashboardCard({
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

function DocumentationPanel({
  role,
  documentation,
  onToggle,
  onChange,
  onCreateNote,
  onCreateOutcome,
}: {
  role: DashboardAppointmentRole;
  documentation: DocumentationState;
  onToggle: () => void;
  onChange: (patch: Partial<DocumentationState>) => void;
  onCreateNote: () => Promise<void>;
  onCreateOutcome: () => Promise<void>;
}) {
  const canCreateDocumentation = role === 'Therapist';
  const canSeeNotes = role === 'Therapist' || role === 'ProviderAdmin';

  return (
    <div className="mt-5 rounded-2xl border border-[#E5DDD2] bg-[#FFFCF7] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-sm font-semibold text-[#4A4036]">
            Notes and outcomes
          </h4>
          <p className="mt-1 text-xs text-[#7B6F63]">
            Private notes stay on the provider side. Member-safe summaries are shown
            only when explicitly marked as member-safe.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggle}
          className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
        >
          {documentation.expanded ? 'Hide documentation' : 'View documentation'}
        </button>
      </div>

      {documentation.expanded ? (
        <div className="mt-4 space-y-5">
          {documentation.error ? (
            <section className="rounded-xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B]">
              {documentation.error}
            </section>
          ) : null}

          {documentation.loading ? (
            <p className="text-sm text-[#7B6F63]">Loading documentation...</p>
          ) : (
            <>
              {canSeeNotes ? (
                <section className="space-y-3">
                  <h5 className="text-sm font-semibold text-[#4A4036]">
                    Provider notes
                  </h5>

                  {documentation.notes.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#D9CFC2] bg-white p-4 text-sm text-[#7B6F63]">
                      No provider notes have been added yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {documentation.notes.map((note) => (
                        <article
                          key={note.id}
                          className="rounded-xl border border-[#E5DDD2] bg-white p-4"
                        >
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-[#F6F1E8] px-3 py-1 text-xs text-[#6B5F53]">
                              {getDocumentationVisibilityLabel(note.visibility)}
                            </span>
                            <span className="text-xs text-[#8A7C70]">
                              {formatLocalDateTime(note.createdAt)}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm text-[#4A4036]">
                            {note.content}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              ) : null}

              <section className="space-y-3">
                <h5 className="text-sm font-semibold text-[#4A4036]">
                  Outcomes
                </h5>

                {documentation.outcomes.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#D9CFC2] bg-white p-4 text-sm text-[#7B6F63]">
                    No outcomes have been added yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {documentation.outcomes.map((outcome) => (
                      <article
                        key={outcome.id}
                        className="rounded-xl border border-[#E5DDD2] bg-white p-4"
                      >
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#EEF5FB] px-3 py-1 text-xs text-[#315E7C]">
                            {getDocumentationVisibilityLabel(outcome.visibility)}
                          </span>
                          <span className="text-xs text-[#8A7C70]">
                            {formatLocalDateTime(outcome.createdAt)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-[#4A4036]">
                          {outcome.summary}
                        </p>
                        {outcome.recommendation ? (
                          <p className="mt-3 whitespace-pre-wrap border-t border-[#E5DDD2] pt-3 text-sm text-[#6B5F53]">
                            {outcome.recommendation}
                          </p>
                        ) : null}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {canCreateDocumentation ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="rounded-xl border border-[#E5DDD2] bg-white p-4">
                    <h5 className="text-sm font-semibold text-[#4A4036]">
                      Add provider note
                    </h5>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Visibility
                      <select
                        value={documentation.noteVisibility}
                        onChange={(event) =>
                          onChange({
                            noteVisibility: event.target
                              .value as AppointmentNoteVisibility,
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                      >
                        <option value="PRIVATE_PROVIDER">Private provider</option>
                        <option value="PROVIDER_ORG">Provider org visible</option>
                      </select>
                    </label>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Note
                      <textarea
                        value={documentation.noteContent}
                        onChange={(event) =>
                          onChange({ noteContent: event.target.value })
                        }
                        rows={5}
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                        placeholder="Add session note, observation, or internal context."
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => void onCreateNote()}
                      disabled={documentation.saving}
                      className="mt-3 rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {documentation.saving ? 'Saving...' : 'Save note'}
                    </button>
                  </section>

                  <section className="rounded-xl border border-[#E5DDD2] bg-white p-4">
                    <h5 className="text-sm font-semibold text-[#4A4036]">
                      Add outcome
                    </h5>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Visibility
                      <select
                        value={documentation.outcomeVisibility}
                        onChange={(event) =>
                          onChange({
                            outcomeVisibility: event.target
                              .value as AppointmentOutcomeVisibility,
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                      >
                        <option value="PRIVATE_PROVIDER">Private provider</option>
                        <option value="PROVIDER_ORG">Provider org visible</option>
                        <option value="MEMBER_SUMMARY">Member-safe summary</option>
                      </select>
                    </label>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Summary
                      <textarea
                        value={documentation.outcomeSummary}
                        onChange={(event) =>
                          onChange({ outcomeSummary: event.target.value })
                        }
                        rows={4}
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                        placeholder="Summarize the completed appointment."
                      />
                    </label>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Recommendation, optional
                      <textarea
                        value={documentation.outcomeRecommendation}
                        onChange={(event) =>
                          onChange({
                            outcomeRecommendation: event.target.value,
                          })
                        }
                        rows={3}
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                        placeholder="Add safe follow-up guidance where appropriate."
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => void onCreateOutcome()}
                      disabled={documentation.saving}
                      className="mt-3 rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {documentation.saving ? 'Saving...' : 'Save outcome'}
                    </button>
                  </section>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function AppointmentItem({
  appointment,
  role,
  actionId,
  documentation,
  onCancel,
  onTherapistAction,
  onComplete,
  onPaymentSubmitted,
  onPaymentDismissed,
  onPaymentError,
  onToggleDocumentation,
  onDocumentationChange,
  onCreateNote,
  onCreateOutcome,
}: {
  appointment: Appointment;
  role: DashboardAppointmentRole;
  actionId: string;
  documentation: DocumentationState;
  onCancel: (appointmentId: string) => Promise<void>;
  onTherapistAction: (
    appointmentId: string,
    action: 'confirm' | 'decline'
  ) => Promise<void>;
  onComplete: (appointmentId: string) => Promise<void>;
  onPaymentSubmitted: (appointmentId: string) => Promise<void>;
  onPaymentDismissed: (appointmentId: string) => Promise<void>;
  onPaymentError: (appointmentId: string, message: string) => void;
  onToggleDocumentation: (appointmentId: string) => Promise<void>;
  onDocumentationChange: (
    appointmentId: string,
    patch: Partial<DocumentationState>
  ) => void;
  onCreateNote: (appointmentId: string) => Promise<void>;
  onCreateOutcome: (appointmentId: string) => Promise<void>;
}) {
  const title = getCounterpartLabel(role, appointment);
  const showCancel =
    role === 'Member' &&
    (appointment.status === 'pending' || appointment.status === 'confirmed');
  const showTherapistActions = role === 'Therapist' && appointment.status === 'pending';
  const showComplete = role === 'Therapist' && appointment.status === 'confirmed';
  const showDocumentation =
    appointment.status === 'completed' &&
    (role === 'Therapist' || role === 'ProviderAdmin' || role === 'Member');
  const showPaymentAction = shouldShowMemberPaymentAction(role, appointment);

  return (
    <article className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-3">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
              {role === 'Member'
                ? 'Therapist'
                : role === 'Therapist'
                  ? 'Member'
                  : 'Provider appointment'}
            </p>
            <h3 className="mt-1 text-lg font-semibold text-[#4A4036]">{title}</h3>
            {role !== 'Member' && appointment.memberEmail ? (
              <p className="mt-1 text-sm text-[#7B6F63]">{appointment.memberEmail}</p>
            ) : null}
            {role === 'Member' && appointment.providerOrgName ? (
              <p className="mt-1 text-sm text-[#7B6F63]">
                {appointment.providerOrgName}
                {appointment.providerOrgType ? ` • ${appointment.providerOrgType}` : ''}
              </p>
            ) : null}
          </div>

          <div className="grid gap-3 text-sm text-[#6B5F53] sm:grid-cols-2">
            <div>
              <p className="font-medium text-[#4A4036]">When</p>
              <p>
                {formatLocalDateTime(appointment.startsAt)} -{' '}
                {formatLocalDateTime(appointment.endsAt)}
              </p>
            </div>

            <div>
              <p className="font-medium text-[#4A4036]">Mode</p>
              <p>{appointment.sessionMode.replace('_', ' ')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${getStatusClasses(
                appointment.status
              )}`}
            >
              {getStatusLabel(appointment.status)}
            </span>

            {shouldShowPaymentStatus(appointment) ? (
              <span
                className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${getPaymentStatusClasses(
                  appointment.paymentStatus
                )}`}
              >
                {getPaymentStatusLabel(appointment.paymentStatus)}
              </span>
            ) : null}

            {appointment.benefitEnrollmentId ? (
              <span className="text-xs text-[#8A7C70]">Benefit-backed booking</span>
            ) : null}

            {appointment.bookingFundingType === 'PERSONAL' ? (
              <span className="text-xs text-[#8A7C70]">Self-pay booking</span>
            ) : null}

            {appointment.cancellationReason ? (
              <span className="text-xs text-[#8A7C70]">
                {appointment.cancellationReason}
              </span>
            ) : null}
          </div>

          {appointment.bookingFundingType === 'PERSONAL' &&
          appointment.paymentStatus === 'PENDING' ? (
            <p className="max-w-2xl text-xs leading-5 text-[#8A7C70]">
              Payment will be marked paid only after secure Razorpay server
              confirmation. Refresh the dashboard after completing checkout.
            </p>
          ) : null}

          {appointment.bookingFundingType === 'PERSONAL' &&
          appointment.paymentStatus === 'PAID' &&
          appointment.paymentCompletedAt ? (
            <p className="text-xs text-[#4E6B46]">
              Payment confirmed at {formatLocalDateTime(appointment.paymentCompletedAt)}.
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
          {showPaymentAction ? (
            <SelfPayCheckoutButton
              appointmentId={appointment.id}
              paymentStatus={appointment.paymentStatus}
              onPaymentSubmitted={() => onPaymentSubmitted(appointment.id)}
              onPaymentConfirmed={() => onPaymentSubmitted(appointment.id)}
              onPaymentFailed={(message) => onPaymentError(appointment.id, message)}
              onDismissed={() => onPaymentDismissed(appointment.id)}
              onError={(message) => onPaymentError(appointment.id, message)}
            />
          ) : null}

          {showCancel ? (
            <button
              type="button"
              onClick={() => void onCancel(appointment.id)}
              disabled={actionId === appointment.id}
              className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {actionId === appointment.id ? 'Cancelling...' : 'Cancel'}
            </button>
          ) : null}

          {showTherapistActions ? (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => void onTherapistAction(appointment.id, 'confirm')}
                disabled={actionId === appointment.id}
                className="rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {actionId === appointment.id ? 'Saving...' : 'Confirm'}
              </button>

              <button
                type="button"
                onClick={() => void onTherapistAction(appointment.id, 'decline')}
                disabled={actionId === appointment.id}
                className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {actionId === appointment.id ? 'Saving...' : 'Decline'}
              </button>
            </div>
          ) : null}

          {showComplete ? (
            <button
              type="button"
              onClick={() => void onComplete(appointment.id)}
              disabled={actionId === appointment.id}
              className="rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {actionId === appointment.id ? 'Completing...' : 'Mark completed'}
            </button>
          ) : null}
        </div>
      </div>

      {showDocumentation ? (
        <DocumentationPanel
          role={role}
          documentation={documentation}
          onToggle={() => void onToggleDocumentation(appointment.id)}
          onChange={(patch) => onDocumentationChange(appointment.id, patch)}
          onCreateNote={() => onCreateNote(appointment.id)}
          onCreateOutcome={() => onCreateOutcome(appointment.id)}
        />
      ) : null}
    </article>
  );
}

function AppointmentSection({
  title,
  description,
  emptyTitle,
  emptyDescription,
  appointments,
  role,
  actionId,
  documentationByAppointmentId,
  onCancel,
  onTherapistAction,
  onComplete,
  onPaymentSubmitted,
  onPaymentDismissed,
  onPaymentError,
  onToggleDocumentation,
  onDocumentationChange,
  onCreateNote,
  onCreateOutcome,
}: {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  appointments: Appointment[];
  role: DashboardAppointmentRole;
  actionId: string;
  documentationByAppointmentId: Record<string, DocumentationState>;
  onCancel: (appointmentId: string) => Promise<void>;
  onTherapistAction: (
    appointmentId: string,
    action: 'confirm' | 'decline'
  ) => Promise<void>;
  onComplete: (appointmentId: string) => Promise<void>;
  onPaymentSubmitted: (appointmentId: string) => Promise<void>;
  onPaymentDismissed: (appointmentId: string) => Promise<void>;
  onPaymentError: (appointmentId: string, message: string) => void;
  onToggleDocumentation: (appointmentId: string) => Promise<void>;
  onDocumentationChange: (
    appointmentId: string,
    patch: Partial<DocumentationState>
  ) => void;
  onCreateNote: (appointmentId: string) => Promise<void>;
  onCreateOutcome: (appointmentId: string) => Promise<void>;
}) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#4A4036]">{title}</h2>
        <p className="mt-1 text-sm text-[#7B6F63]">{description}</p>
      </div>

      {appointments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
          <h3 className="text-base font-medium text-[#4A4036]">{emptyTitle}</h3>
          <p className="mt-2 text-sm text-[#7B6F63]">{emptyDescription}</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {appointments.map((appointment) => (
            <AppointmentItem
              key={appointment.id}
              appointment={appointment}
              role={role}
              actionId={actionId}
              documentation={
                documentationByAppointmentId[appointment.id] ??
                DEFAULT_DOCUMENTATION_STATE
              }
              onCancel={onCancel}
              onTherapistAction={onTherapistAction}
              onComplete={onComplete}
              onPaymentSubmitted={onPaymentSubmitted}
              onPaymentDismissed={onPaymentDismissed}
              onPaymentError={onPaymentError}
              onToggleDocumentation={onToggleDocumentation}
              onDocumentationChange={onDocumentationChange}
              onCreateNote={onCreateNote}
              onCreateOutcome={onCreateOutcome}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { user, activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const dashboardMode = getPrimaryDashboardMode(currentContext);
  const capabilities = getContextCapabilities(currentContext);

  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [documentationByAppointmentId, setDocumentationByAppointmentId] =
    useState<Record<string, DocumentationState>>({});
  const [memberBenefitSummary, setMemberBenefitSummary] =
    useState<CurrentMemberBenefitSummary | null>(null);
  const [hasBenefitProgramView, setHasBenefitProgramView] = useState(false);

  const isMember = dashboardMode === 'member';
  const isTherapist = dashboardMode === 'therapist';
  const isProviderAdmin =
    dashboardMode === 'admin' && currentContext?.kind === 'provider_org';
  const appointmentRole: DashboardAppointmentRole = isMember
    ? 'Member'
    : isTherapist
      ? 'Therapist'
      : 'ProviderAdmin';
  const hasActiveContext = Boolean(currentContext);
  const canUseAppointmentDashboard = isMember || isTherapist || isProviderAdmin;

  function getAppointmentEndpoint() {
    if (isTherapist) {
      return '/appointments/me/schedule';
    }

    if (isProviderAdmin) {
      return '/appointments/provider/schedule';
    }

    return '/appointments/me';
  }

  function patchDocumentationState(
    appointmentId: string,
    patch: Partial<DocumentationState>
  ) {
    setDocumentationByAppointmentId((current) => ({
      ...current,
      [appointmentId]: {
        ...(current[appointmentId] ?? DEFAULT_DOCUMENTATION_STATE),
        ...patch,
      },
    }));
  }

  async function loadDocumentation(appointmentId: string, force = false) {
    const current =
      documentationByAppointmentId[appointmentId] ?? DEFAULT_DOCUMENTATION_STATE;

    if (current.loaded && !force) {
      return;
    }

    patchDocumentationState(appointmentId, {
      loading: true,
      error: '',
    });

    try {
      const endpoints = getDocumentationEndpoints(appointmentRole, appointmentId);

      const [notesData, outcomesData] = await Promise.all([
        endpoints.notes
          ? apiFetch<AppointmentNoteListResponse>(endpoints.notes)
          : Promise.resolve({ ok: true, notes: [] }),
        apiFetch<AppointmentOutcomeListResponse>(endpoints.outcomes),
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

        const appointmentData = await apiFetch<AppointmentListResponse>(
          getAppointmentEndpoint()
        );

        if (cancelled) {
          return;
        }

        setAppointments(appointmentData.appointments);

        if (isMember) {
          try {
            const summaryData = await apiFetch<CurrentMemberBenefitSummaryResponse>(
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

            if (err instanceof ApiError && err.code === 'CONSUMER_ORG_REQUIRED') {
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
          setError(getErrorMessage(err.code, err.message));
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
  }, [hasActiveContext, canUseAppointmentDashboard, isMember, isTherapist, isProviderAdmin]);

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
        .filter((appointment) => appointment.status === 'pending')
        .sort(compareByStartAscending),
    [appointments]
  );

  const completedAppointments = useMemo(
    () =>
      appointments
        .filter((appointment) => appointment.status === 'completed')
        .sort(compareByStartDescending),
    [appointments]
  );

  const pendingPayments = useMemo(
    () =>
      appointments.filter(
        (appointment) =>
          appointment.bookingFundingType === 'PERSONAL' &&
          ['PENDING', 'FAILED', 'CANCELLED'].includes(appointment.paymentStatus) &&
          !['declined', 'cancelled', 'completed', 'no_show'].includes(
            appointment.status
          )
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
    const data = await apiFetch<AppointmentListResponse>(getAppointmentEndpoint());
    setAppointments(data.appointments);

    if (isMember) {
      try {
        const summaryData = await apiFetch<CurrentMemberBenefitSummaryResponse>(
          '/benefits/me'
        );
        setMemberBenefitSummary(summaryData.summary);
        setHasBenefitProgramView(true);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'CONSUMER_ORG_REQUIRED') {
          setMemberBenefitSummary(null);
          setHasBenefitProgramView(false);
          return;
        }

        throw err;
      }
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
          appointment.id === appointmentId ? data.appointment : appointment
        )
      );

      await refreshAppointments();
      setSuccess('Appointment cancelled successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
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
          appointment.id === appointmentId ? data.appointment : appointment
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
        setError(getErrorMessage(err.code, err.message));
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
          appointment.id === appointmentId ? data.appointment : appointment
        )
      );

      await refreshAppointments();
      setSuccess('Appointment marked completed. You can now add notes and outcomes.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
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

  function handlePaymentError(_appointmentId: string, message: string) {
    setSuccess('');
    setError(message);
  }

  async function handleToggleDocumentation(appointmentId: string) {
    const current =
      documentationByAppointmentId[appointmentId] ?? DEFAULT_DOCUMENTATION_STATE;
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
      documentationByAppointmentId[appointmentId] ?? DEFAULT_DOCUMENTATION_STATE;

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
        notes: [data.note, ...documentation.notes],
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
      documentationByAppointmentId[appointmentId] ?? DEFAULT_DOCUMENTATION_STATE;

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
            recommendation: documentation.outcomeRecommendation || null,
            visibility: documentation.outcomeVisibility,
          }),
        }
      );

      patchDocumentationState(appointmentId, {
        saving: false,
        outcomeSummary: '',
        outcomeRecommendation: '',
        outcomes: [data.outcome, ...documentation.outcomes],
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
          <h1 className="text-2xl font-semibold text-[#4A4036]">Dashboard</h1>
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

  if (!capabilities.memberDashboard && !capabilities.therapistDashboard && !isProviderAdmin) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#4A4036]">Dashboard</h1>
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
        <h1 className="text-2xl font-semibold text-[#4A4036]">Dashboard</h1>
        <p className="text-sm text-[#7B6F63]">
          {isMember
            ? 'Track upcoming appointments, pending payments, past history, benefit usage, and member-safe outcomes.'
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
          <p className="text-sm text-[#7B6F63]">Loading appointments...</p>
        </section>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <DashboardCard
              title="Upcoming"
              value={String(upcomingAppointments.length)}
              helper={
                isMember
                  ? 'Appointments that are still ahead on your calendar.'
                  : 'Confirmed or pending sessions still ahead on the schedule.'
              }
            />
            <DashboardCard
              title={isMember ? 'Pending payments' : 'Pending'}
              value={String(isMember ? pendingPayments.length : pendingAppointments.length)}
              helper={
                isMember
                  ? 'Self-pay appointments still waiting for payment confirmation.'
                  : 'Requests that still need therapist review.'
              }
            />
            <DashboardCard
              title="Completed"
              value={String(completedAppointments.length)}
              helper="Completed appointments can carry notes and outcomes."
            />
          </div>

          {isMember && hasBenefitProgramView ? (
            <div className="grid gap-4 md:grid-cols-3">
              <DashboardCard
                title="Sessions remaining"
                value={String(memberBenefitSummary?.sessionsRemaining ?? 0)}
                helper={
                  memberBenefitSummary?.enrollment
                    ? `Under ${memberBenefitSummary.enrollment.programName}`
                    : 'No company benefit has been assigned yet.'
                }
              />
              <DashboardCard
                title="Sessions used"
                value={String(memberBenefitSummary?.enrollment?.sessionsUsed ?? 0)}
                helper="Usage updates when a booking request is created and rolls back on cancellation or decline."
              />
              <DashboardCard
                title="Benefit window"
                value={memberBenefitSummary?.isCurrentlyActive ? 'Active' : 'Inactive'}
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