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
  return new Date(value).toLocaleString();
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
    default:
      return 'bg-[#F3EEE7] text-[#6B5F53]';
  }
}

export default function DashboardPage() {
  const { user, orgContext } = useAuth();
  const role = orgContext?.role;

  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const heading = useMemo(() => {
    if (role === 'Member') {
      return 'My Appointments';
    }

    if (role === 'Therapist') {
      return 'Pending Appointment Requests';
    }

    return 'Dashboard';
  }, [role]);

  useEffect(() => {
    let mounted = true;

    async function loadData() {
      if (!role) {
        setLoading(false);
        return;
      }

      if (role !== 'Member' && role !== 'Therapist') {
        setLoading(false);
        return;
      }

      try {
        setError('');
        setSuccess('');

        const path =
          role === 'Member' ? '/appointments/me' : '/appointments/me/requests';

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
  }, [role]);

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

      await apiFetch<AppointmentResponse>(
        `/appointments/${appointmentId}/${action}`,
        {
          method: 'POST',
        }
      );

      setAppointments((current) =>
        current.filter((appointment) => appointment.id !== appointmentId)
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

  const memberCanCancel = (status: Appointment['status']) =>
    status === 'pending' || status === 'confirmed';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-[#4A4036]">{heading}</h1>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <p className="text-sm text-[#7B6F63]">Welcome back,</p>
        <p className="text-lg font-medium text-[#4A4036]">{user?.email}</p>
        {orgContext?.role && (
          <p className="mt-2 text-sm text-[#7B6F63]">
            Active role: <span className="font-medium text-[#4A4036]">{orgContext.role}</span>
          </p>
        )}
      </section>

      {error && (
        <section className="rounded-2xl border border-[#E8CFCF] bg-[#FBECEC] p-4 text-sm text-[#9B4B4B] shadow-sm">
          {error}
        </section>
      )}

      {success && (
        <section className="rounded-2xl border border-[#CFE7D2] bg-[#ECF8EE] p-4 text-sm text-[#346043] shadow-sm">
          {success}
        </section>
      )}

      {role !== 'Member' && role !== 'Therapist' ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <h2 className="text-md mb-2 font-semibold text-[#4A4036]">Next</h2>
          <p className="text-sm text-[#7B6F63]">
            You’re ready for therapist profiles, availability, booking flows, and invite onboarding.
          </p>
        </section>
      ) : loading ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">Loading appointments...</p>
        </section>
      ) : appointments.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-8 text-center shadow-sm">
          <h2 className="text-lg font-medium text-[#4A4036]">
            {role === 'Member' ? 'No appointments yet' : 'No pending requests'}
          </h2>
          <p className="mt-2 text-sm text-[#7B6F63]">
            {role === 'Member'
              ? 'Request a slot from the therapist discovery page to see it here.'
              : 'New member appointment requests will appear here for review.'}
          </p>
        </section>
      ) : (
        <div className="grid gap-4">
          {appointments.map((appointment) => (
            <article
              key={appointment.id}
              className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-2">
                  <div className="text-base font-semibold text-[#4A4036]">
                    {formatDateTime(appointment.startsAt)} - {formatDateTime(appointment.endsAt)}
                  </div>

                  <div className="text-sm text-[#7B6F63]">
                    Mode: {appointment.sessionMode.replace('_', ' ')}
                  </div>

                  <span
                    className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${getStatusClasses(
                      appointment.status
                    )}`}
                  >
                    {getStatusLabel(appointment.status)}
                  </span>
                </div>

                {role === 'Member' && memberCanCancel(appointment.status) && (
                  <button
                    type="button"
                    onClick={() => void handleMemberCancel(appointment.id)}
                    disabled={actionId === appointment.id}
                    className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {actionId === appointment.id ? 'Cancelling...' : 'Cancel'}
                  </button>
                )}

                {role === 'Therapist' && appointment.status === 'pending' && (
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => void handleTherapistAction(appointment.id, 'confirm')}
                      disabled={actionId === appointment.id}
                      className="rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {actionId === appointment.id ? 'Saving...' : 'Confirm'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleTherapistAction(appointment.id, 'decline')}
                      disabled={actionId === appointment.id}
                      className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {actionId === appointment.id ? 'Saving...' : 'Decline'}
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}