import { SelfPayCheckoutButton } from '@/components/Payments/SelfPayCheckoutButton';
import { formatLocalDateTime } from '@/lib/date-time';
import type { Appointment } from '@/types/appointment';

import type { DashboardAppointmentRole, DocumentationState } from '../types';
import {
  getCounterpartLabel,
  getPaymentStatusClasses,
  getPaymentStatusLabel,
  getStatusClasses,
  getStatusLabel,
  shouldShowMemberPaymentAction,
  shouldShowPaymentStatus,
} from '../utils';
import { DocumentationPanel } from './DocumentationPanel';

export function AppointmentItem({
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
