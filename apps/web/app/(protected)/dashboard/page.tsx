'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import { formatLocalDateTime } from '@/lib/date-time';
import type {
  Appointment,
  AppointmentListResponse,
  AppointmentResponse,
} from '@/types/appointment';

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

function compareByStartAscending(a: Appointment, b: Appointment) {
  return new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
}

function compareByStartDescending(a: Appointment, b: Appointment) {
  return new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime();
}

function getCounterpartLabel(role: string | null | undefined, appointment: Appointment) {
  if (role === 'Member') {
    return appointment.therapistName || 'Assigned therapist';
  }

  if (role === 'Therapist') {
    return appointment.memberName?.trim() || appointment.memberEmail || 'Member';
  }

  return 'Appointment';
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

function AppointmentItem({
  appointment,
  role,
  actionId,
  onCancel,
  onTherapistAction,
}: {
  appointment: Appointment;
  role: 'Member' | 'Therapist';
  actionId: string;
  onCancel: (appointmentId: string) => Promise<void>;
  onTherapistAction: (
    appointmentId: string,
    action: 'confirm' | 'decline'
  ) => Promise<void>;
}) {
  const title = getCounterpartLabel(role, appointment);
  const showCancel =
    role === 'Member' &&
    (appointment.status === 'pending' || appointment.status === 'confirmed');
  const showTherapistActions = role === 'Therapist' && appointment.status === 'pending';

  return (
    <article className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-3">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">
              {role === 'Member' ? 'Therapist' : 'Member'}
            </p>
            <h3 className="mt-1 text-lg font-semibold text-[#4A4036]">{title}</h3>
            {role === 'Therapist' && appointment.memberEmail ? (
              <p className="mt-1 text-sm text-[#7B6F63]">{appointment.memberEmail}</p>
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

            {appointment.cancellationReason ? (
              <span className="text-xs text-[#8A7C70]">{appointment.cancellationReason}</span>
            ) : null}
          </div>
        </div>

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
      </div>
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
  onCancel,
  onTherapistAction,
}: {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  appointments: Appointment[];
  role: 'Member' | 'Therapist';
  actionId: string;
  onCancel: (appointmentId: string) => Promise<void>;
  onTherapistAction: (
    appointmentId: string,
    action: 'confirm' | 'decline'
  ) => Promise<void>;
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
              onCancel={onCancel}
              onTherapistAction={onTherapistAction}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { user, orgContext } = useAuth();
  const role = orgContext?.role;

  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const isMember = role === 'Member';
  const isTherapist = role === 'Therapist';

  useEffect(() => {
    if (!role) {
      setLoading(false);
      setAppointments([]);
      return;
    }

    let cancelled = false;

    async function loadAppointments() {
      try {
        setLoading(true);
        setError('');
        setSuccess('');

        const endpoint = isTherapist ? '/appointments/me/schedule' : '/appointments/me';

        const data = await apiFetch<AppointmentListResponse>(endpoint);

        if (!cancelled) {
          setAppointments(data.appointments);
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

    void loadAppointments();

    return () => {
      cancelled = true;
    };
  }, [role, isTherapist]);

  const now = Date.now();

  const upcomingAppointments = useMemo(
    () =>
      appointments
        .filter(
          (appointment) =>
            new Date(appointment.endsAt).getTime() >= now &&
            appointment.status !== 'cancelled' &&
            appointment.status !== 'declined'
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
    const endpoint = isTherapist ? '/appointments/me/schedule' : '/appointments/me';
    const data = await apiFetch<AppointmentListResponse>(endpoint);
    setAppointments(data.appointments);
  }

  async function handleCancel(appointmentId: string) {
    try {
      setActionId(appointmentId);
      setError('');
      setSuccess('');

      const data = await apiFetch<AppointmentResponse>(`/appointments/${appointmentId}/cancel`, {
        method: 'POST',
      });

      setAppointments((current) =>
        current.map((appointment) =>
          appointment.id === appointmentId ? data.appointment : appointment
        )
      );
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

  if (!role) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#4A4036]">Dashboard</h1>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Your account is ready, but you do not have an active organization yet.
          </p>
        </div>

        <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[#4A4036]">No organization context</h2>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Join an organization through an invite, or register with a workspace if you want to
            operate as a solo provider, clinic admin, or consumer organization admin.
          </p>
        </section>
      </div>
    );
  }

  if (!isMember && !isTherapist) {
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
            ? 'Track upcoming appointments, pending requests, and past session history.'
            : 'Review appointment requests, confirm schedules, and monitor completed sessions.'}
        </p>
        {user?.email ? (
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A7C70]">{user.email}</p>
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
              title="Pending"
              value={String(pendingAppointments.length)}
              helper={
                isMember
                  ? 'Requests waiting for therapist confirmation.'
                  : 'Requests that still need your review.'
              }
            />
            <DashboardCard
              title="Past"
              value={String(pastAppointments.length)}
              helper="Completed, cancelled, declined, or older appointments."
            />
          </div>

          <AppointmentSection
            title="Upcoming appointments"
            description={
              isMember
                ? 'These are your active appointments and pending requests that still matter for planning.'
                : 'These appointments are still upcoming for you to review or deliver.'
            }
            emptyTitle="No upcoming appointments"
            emptyDescription={
              isMember
                ? 'Book a therapist session to see it here.'
                : 'New member requests and confirmed sessions will appear here.'
            }
            appointments={upcomingAppointments}
            role={isMember ? 'Member' : 'Therapist'}
            actionId={actionId}
            onCancel={handleCancel}
            onTherapistAction={handleTherapistAction}
          />

          <AppointmentSection
            title="Past and closed appointments"
            description="A simple historical view of everything that is already finished or no longer active."
            emptyTitle="No past appointments"
            emptyDescription="Once appointments complete, decline, or get cancelled, they will appear here."
            appointments={pastAppointments}
            role={isMember ? 'Member' : 'Therapist'}
            actionId={actionId}
            onCancel={handleCancel}
            onTherapistAction={handleTherapistAction}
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