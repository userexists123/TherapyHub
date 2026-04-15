'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/error-messages';
import type {
  Appointment,
  AppointmentListResponse,
  AppointmentResponse,
} from '@/types/appointment';

function formatDateTime(value: string) {
  return new Date(value).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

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
                {formatDateTime(appointment.startsAt)} - {formatDateTime(appointment.endsAt)}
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
  const supportedRole = isMember || isTherapist;

  useEffect(() => {
    let mounted = true;

    async function loadData() {
      if (!supportedRole) {
        setLoading(false);
        return;
      }

      try {
        setError('');
        setSuccess('');

        const path = isMember ? '/appointments/me' : '/appointments/me/schedule';
        const data = await apiFetch<AppointmentListResponse>(path, {
          method: 'GET',
        });

        if (!mounted) {
          return;
        }

        setAppointments(data.appointments);
      } catch (err) {
        if (!mounted) {
          return;
        }

        if (err instanceof ApiError) {
          setError(getErrorMessage(err.code, err.message));
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Failed to load dashboard data.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadData();

    return () => {
      mounted = false;
    };
  }, [isMember, supportedRole]);

  const dashboardState = useMemo(() => {
    const now = Date.now();

    if (isMember) {
      const upcoming = appointments
        .filter(
          (appointment) =>
            new Date(appointment.endsAt).getTime() >= now &&
            (appointment.status === 'pending' || appointment.status === 'confirmed')
        )
        .sort(compareByStartAscending);

      const history = appointments
        .filter((appointment) => !upcoming.some((item) => item.id === appointment.id))
        .sort(compareByStartDescending);

      return {
        heading: 'Member Dashboard',
        subheading:
          'Track your requested sessions, confirmed bookings, and appointment history.',
        cards: [
          {
            title: 'Upcoming',
            value: `${upcoming.length}`,
            helper: 'Pending and confirmed sessions that still need attention.',
          },
          {
            title: 'Confirmed',
            value: `${appointments.filter((item) => item.status === 'confirmed').length}`,
            helper: 'Sessions already accepted by the therapist.',
          },
          {
            title: 'History',
            value: `${history.length}`,
            helper: 'Past, cancelled, declined, and completed appointment records.',
          },
        ],
        sections: [
          {
            key: 'upcoming',
            title: 'Upcoming appointments',
            description: 'These are the sessions that are still active on your side.',
            emptyTitle: 'No upcoming appointments',
            emptyDescription:
              'Request a slot from the therapist discovery page to see it here.',
            appointments: upcoming,
          },
          {
            key: 'history',
            title: 'Appointment history',
            description: 'A simple record of previous booking outcomes.',
            emptyTitle: 'No history yet',
            emptyDescription:
              'Cancelled, declined, completed, and past appointments will appear here.',
            appointments: history,
          },
        ],
      };
    }

    if (isTherapist) {
      const pending = appointments
        .filter((appointment) => appointment.status === 'pending')
        .sort(compareByStartAscending);

      const upcoming = appointments
        .filter(
          (appointment) =>
            appointment.status === 'confirmed' &&
            new Date(appointment.endsAt).getTime() >= now
        )
        .sort(compareByStartAscending);

      const history = appointments
        .filter(
          (appointment) =>
            appointment.status !== 'pending' &&
            !upcoming.some((item) => item.id === appointment.id)
        )
        .sort(compareByStartDescending);

      return {
        heading: 'Therapist Dashboard',
        subheading:
          'Review pending requests and keep a clean view of upcoming sessions and history.',
        cards: [
          {
            title: 'Pending review',
            value: `${pending.length}`,
            helper: 'New requests waiting for confirm or decline.',
          },
          {
            title: 'Upcoming sessions',
            value: `${upcoming.length}`,
            helper: 'Confirmed sessions that are still ahead.',
          },
          {
            title: 'History',
            value: `${history.length}`,
            helper: 'Past session outcomes for quick review.',
          },
        ],
        sections: [
          {
            key: 'pending',
            title: 'Pending requests',
            description: 'Approve or decline incoming member booking requests.',
            emptyTitle: 'No pending requests',
            emptyDescription:
              'New member requests will appear here for review.',
            appointments: pending,
          },
          {
            key: 'upcoming',
            title: 'Upcoming confirmed sessions',
            description: 'Your accepted sessions that are still ahead on the calendar.',
            emptyTitle: 'No upcoming confirmed sessions',
            emptyDescription:
              'Confirmed appointments will move here once you approve them.',
            appointments: upcoming,
          },
          {
            key: 'history',
            title: 'Schedule history',
            description: 'Past and closed-out appointment outcomes for your org.',
            emptyTitle: 'No schedule history yet',
            emptyDescription:
              'Declined, cancelled, completed, and past sessions will show here.',
            appointments: history,
          },
        ],
      };
    }

    return {
      heading: 'Dashboard',
      subheading: 'This area becomes role-aware as booking and admin flows grow.',
      cards: [],
      sections: [],
    };
  }, [appointments, isMember, isTherapist]);

  async function handleMemberCancel(appointmentId: string) {
    if (actionId) {
      return;
    }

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
      setSuccess('Appointment cancelled.');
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
    if (actionId) {
      return;
    }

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
          ? 'Appointment confirmed.'
          : 'Appointment request declined.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to update appointment.');
      }
    } finally {
      setActionId('');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#4A4036]">{dashboardState.heading}</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">{dashboardState.subheading}</p>
      </div>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <p className="text-sm text-[#7B6F63]">Signed in as</p>
        <p className="text-lg font-medium text-[#4A4036]">{user?.email}</p>
        {orgContext?.role ? (
          <p className="mt-2 text-sm text-[#7B6F63]">
            Active role: <span className="font-medium text-[#4A4036]">{orgContext.role}</span>
          </p>
        ) : null}
      </section>

      {error ? (
        <section className="rounded-2xl border border-[#E8CFCF] bg-[#FBECEC] p-4 text-sm text-[#9B4B4B] shadow-sm">
          {error}
        </section>
      ) : null}

      {success ? (
        <section className="rounded-2xl border border-[#CFE7D2] bg-[#ECF8EE] p-4 text-sm text-[#346043] shadow-sm">
          {success}
        </section>
      ) : null}

      {!supportedRole ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <h2 className="mb-2 text-md font-semibold text-[#4A4036]">Next</h2>
          <p className="text-sm text-[#7B6F63]">
            This dashboard is currently focused on therapist and member appointment flows.
          </p>
        </section>
      ) : loading ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">Loading dashboard data...</p>
        </section>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {dashboardState.cards.map((card) => (
              <DashboardCard
                key={card.title}
                title={card.title}
                value={card.value}
                helper={card.helper}
              />
            ))}
          </div>

          <div className="space-y-8">
            {dashboardState.sections.map((section) => (
              <AppointmentSection
                key={section.key}
                title={section.title}
                description={section.description}
                emptyTitle={section.emptyTitle}
                emptyDescription={section.emptyDescription}
                appointments={section.appointments}
                role={isMember ? 'Member' : 'Therapist'}
                actionId={actionId}
                onCancel={handleMemberCancel}
                onTherapistAction={handleTherapistAction}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}