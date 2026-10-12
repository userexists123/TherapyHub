'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { getContextCapabilities } from '@/lib/context-capabilities';
import { getErrorMessage } from '@/lib/error-messages';
import {
  addDaysToLocalDateInput,
  formatLocalDateLabel,
  formatLocalDateTime,
  formatLocalTime,
  getBrowserTimeZone,
  getLocalDateInputForIso,
  getLocalDateInputValue,
  getLocalDateRangeForApi,
  getLocalDayRangeForApi,
  getLocalWeekRangeForDateInput,
  parseLocalDateTimeInputValue,
  toLocalDateTimeInputValue,
} from '@/lib/date-time';
import type { Appointment, AppointmentListResponse, AppointmentStatus } from '@/types/appointment';
import type {
  AvailabilitySlot,
  AvailabilitySlotListResponse,
  AvailabilitySlotPayload,
  AvailabilitySlotResponse,
} from '@/types/availability';
import type { SessionMode, TherapistProfileResponse } from '@/types/therapist';

type CalendarViewMode = 'day' | 'week';

type CalendarItem =
  | {
      type: 'availability';
      id: string;
      startsAt: string;
      endsAt: string;
      sessionMode: SessionMode;
      slot: AvailabilitySlot;
    }
  | {
      type: 'appointment';
      id: string;
      startsAt: string;
      endsAt: string;
      sessionMode: SessionMode;
      appointment: Appointment;
    };

const SESSION_MODE_OPTIONS: Array<{ value: SessionMode; label: string }> = [
  { value: 'in_person', label: 'In person' },
  { value: 'virtual', label: 'Virtual' },
  { value: 'hybrid', label: 'Hybrid' },
];

const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  declined: 'Declined',
  cancelled: 'Cancelled',
  completed: 'Completed',
  no_show: 'No-show',
};

const APPOINTMENT_STATUS_STYLES: Record<AppointmentStatus, string> = {
  pending: 'border-[#E7D4A8] bg-[#FFF8E6] text-[#745B1E]',
  confirmed: 'border-[#CFE0C8] bg-[#F3F8EF] text-[#4E6B46]',
  declined: 'border-[#E8CFCF] bg-[#FBECEC] text-[#9B4B4B]',
  cancelled: 'border-[#DED5CC] bg-[#F6F1E8] text-[#7B6F63]',
  completed: 'border-[#C9D8E6] bg-[#EFF6FC] text-[#3D5F7D]',
  no_show: 'border-[#E8CFCF] bg-[#FBECEC] text-[#9B4B4B]',
};

function getSessionModeLabel(value: SessionMode) {
  return SESSION_MODE_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

function getCalendarRange(viewMode: CalendarViewMode, selectedDate: string) {
  if (viewMode === 'day') {
    const range = getLocalDayRangeForApi(selectedDate);

    return {
      startDate: selectedDate,
      endDate: addDaysToLocalDateInput(selectedDate, 1),
      start: range.start,
      end: range.end,
    };
  }

  const week = getLocalWeekRangeForDateInput(selectedDate);
  const range = getLocalDateRangeForApi(week.startDate, week.endDate);

  return {
    startDate: week.startDate,
    endDate: week.endDate,
    start: range.start,
    end: range.end,
  };
}

function isWithinRange(value: string, rangeStartIso: string, rangeEndIso: string) {
  const time = new Date(value).getTime();
  return time >= new Date(rangeStartIso).getTime() && time < new Date(rangeEndIso).getTime();
}

function sortByStartTime<T extends { startsAt: string; endsAt: string }>(items: T[]) {
  return [...items].sort((a, b) => {
    const startCompare = a.startsAt.localeCompare(b.startsAt);

    if (startCompare !== 0) {
      return startCompare;
    }

    return a.endsAt.localeCompare(b.endsAt);
  });
}

function getDayLabels(startDate: string, endDate: string) {
  const labels: string[] = [];
  let current = startDate;

  while (current < endDate) {
    labels.push(current);
    current = addDaysToLocalDateInput(current, 1);
  }

  return labels;
}

function groupCalendarItemsByLocalDate(items: CalendarItem[]) {
  return items.reduce<Record<string, CalendarItem[]>>((acc, item) => {
    const key = getLocalDateInputForIso(item.startsAt);
    acc[key] = acc[key] ? [...acc[key], item] : [item];
    return acc;
  }, {});
}

function getCalendarItemStart(item: CalendarItem) {
  return item.startsAt;
}

function getCalendarItemEnd(item: CalendarItem) {
  return item.endsAt;
}

export default function TherapistAvailabilityPage() {
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const canManageTherapistAvailability =
    getContextCapabilities(currentContext).manageTherapistAvailability;

  const [loading, setLoading] = useState(true);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState(true);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [selectedDate, setSelectedDate] = useState(getLocalDateInputValue);

  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [sessionMode, setSessionMode] = useState<SessionMode>('virtual');

  const calendarRange = useMemo(
    () => getCalendarRange(viewMode, selectedDate),
    [selectedDate, viewMode],
  );

  const calendarDays = useMemo(
    () => getDayLabels(calendarRange.startDate, calendarRange.endDate),
    [calendarRange.endDate, calendarRange.startDate],
  );

  const calendarItems = useMemo<CalendarItem[]>(() => {
    const availabilityItems: CalendarItem[] = slots
      .filter((slot) => isWithinRange(slot.startsAt, calendarRange.start, calendarRange.end))
      .map((slot) => ({
        type: 'availability',
        id: slot.id,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        sessionMode: slot.sessionMode,
        slot,
      }));

    const appointmentItems: CalendarItem[] = appointments
      .filter((appointment) =>
        isWithinRange(appointment.startsAt, calendarRange.start, calendarRange.end),
      )
      .map((appointment) => ({
        type: 'appointment',
        id: appointment.id,
        startsAt: appointment.startsAt,
        endsAt: appointment.endsAt,
        sessionMode: appointment.sessionMode,
        appointment,
      }));

    return sortByStartTime([...availabilityItems, ...appointmentItems]);
  }, [appointments, calendarRange.end, calendarRange.start, slots]);

  const calendarItemsByDate = useMemo(
    () => groupCalendarItemsByLocalDate(calendarItems),
    [calendarItems],
  );

  const isEditing = useMemo(() => !!editingSlotId, [editingSlotId]);

  useEffect(() => {
    if (!canManageTherapistAvailability) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function loadProfile() {
      try {
        setLoading(true);
        setError(null);

        await apiFetch<TherapistProfileResponse>('/therapists/me');

        if (cancelled) {
          return;
        }

        setHasProfile(true);
        setProfileLoaded(true);
      } catch (err) {
        if (cancelled) {
          return;
        }

        if (err instanceof ApiError) {
          if (err.code === 'THERAPIST_PROFILE_NOT_FOUND') {
            setHasProfile(false);
            setProfileLoaded(true);
            setSlots([]);
            setAppointments([]);
            setError(null);
            return;
          }

          setError(getErrorMessage(err.code, err.message));
          return;
        }

        if (err instanceof Error) {
          setError(err.message);
          return;
        }

        setError('Failed to load availability.');
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, [canManageTherapistAvailability]);

  useEffect(() => {
    if (!canManageTherapistAvailability || !hasProfile || !profileLoaded) {
      return;
    }

    let cancelled = false;

    async function fetchCalendarData() {
      const params = new URLSearchParams();
      params.set('start', calendarRange.start);
      params.set('end', calendarRange.end);

      const [slotData, appointmentData] = await Promise.all([
        apiFetch<AvailabilitySlotListResponse>(
          `/therapists/me/availability?${params.toString()}`
        ),
        apiFetch<AppointmentListResponse>('/appointments/me/schedule').catch(() => ({
          ok: true,
          appointments: [],
        })),
      ]);

      const nextSlots = Array.isArray(slotData?.slots) ? slotData.slots : [];
      const nextAppointments = Array.isArray(appointmentData?.appointments)
        ? appointmentData.appointments
        : [];

      return {
        slots: nextSlots,
        appointments: nextAppointments.filter((appointment) =>
          isWithinRange(appointment.startsAt, calendarRange.start, calendarRange.end)
        ),
      };
    }

    async function refreshCalendarData() {
      try {
        setLoading(true);
        setError(null);
        const nextData = await fetchCalendarData();

        if (!cancelled) {
          setSlots(nextData.slots);
          setAppointments(nextData.appointments);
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
          setError('Failed to load therapist calendar.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void refreshCalendarData();

    return () => {
      cancelled = true;
    };
  }, [
    calendarRange.end,
    calendarRange.start,
    canManageTherapistAvailability,
    hasProfile,
    profileLoaded,
  ]);

  function resetForm() {
    setEditingSlotId(null);
    setStartsAt('');
    setEndsAt('');
    setSessionMode('virtual');
  }

  function startEdit(slot: AvailabilitySlot) {
    if (slot.isGenerated) {
      setError('Generated recurring slots are managed from recurring availability rules.');
      setSuccess(null);
      return;
    }

    setEditingSlotId(slot.id);
    setStartsAt(toLocalDateTimeInputValue(slot.startsAt));
    setEndsAt(toLocalDateTimeInputValue(slot.endsAt));
    setSessionMode(slot.sessionMode);
    setError(null);
    setSuccess(null);
  }

  function moveCalendar(direction: 'previous' | 'next') {
    const delta = viewMode === 'day' ? 1 : 7;
    setSelectedDate((current) =>
      addDaysToLocalDateInput(current, direction === 'previous' ? -delta : delta),
    );
  }

  function jumpToToday() {
    setSelectedDate(getLocalDateInputValue());
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!startsAt || !endsAt) {
      setError('Start and end time are required.');
      return;
    }

    let startsAtDate: Date;
    let endsAtDate: Date;

    try {
      startsAtDate = parseLocalDateTimeInputValue(startsAt);
      endsAtDate = parseLocalDateTimeInputValue(endsAt);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Enter valid start and end date-time values.');
      }

      return;
    }

    if (endsAtDate <= startsAtDate) {
      setError('End time must be later than start time.');
      return;
    }

    const payload: AvailabilitySlotPayload = {
      startsAt: startsAtDate.toISOString(),
      endsAt: endsAtDate.toISOString(),
      sessionMode,
    };

    try {
      setSaving(true);

      const data = editingSlotId
        ? await apiFetch<AvailabilitySlotResponse>(`/therapists/me/availability/${editingSlotId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiFetch<AvailabilitySlotResponse>('/therapists/me/availability', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (!data?.slot) {
        throw new Error('Availability response did not include a slot.');
      }

      setSlots((current) => {
        if (editingSlotId) {
          return sortByStartTime(
            current.map((slot) => (slot.id === data.slot.id ? data.slot : slot)),
          );
        }

        return sortByStartTime([...current, data.slot]);
      });

      setSuccess(editingSlotId ? 'Availability updated successfully.' : 'Availability added successfully.');
      resetForm();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to save availability.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(slot: AvailabilitySlot) {
    if (slot.isGenerated) {
      setError('Generated recurring slots are managed from recurring availability rules.');
      setSuccess(null);
      return;
    }

    setError(null);
    setSuccess(null);

    try {
      setDeletingId(slot.id);
      await apiFetch(`/therapists/me/availability/${slot.id}`, {
        method: 'DELETE',
      });
      setSlots((current) => current.filter((candidate) => candidate.id !== slot.id));
      if (editingSlotId === slot.id) {
        resetForm();
      }
      setSuccess('Availability deleted successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to delete availability.');
      }
    } finally {
      setDeletingId(null);
    }
  }

  if (!canManageTherapistAvailability) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-[#4A4036]">Therapist Availability</h1>

        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">
            This page is available only to users with the therapist role.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#4A4036]">Therapist Availability</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          Manage one-off availability, generated recurring slots, and appointment states in a
          timezone-safe day/week calendar.
        </p>
        <p className="mt-1 text-xs text-[#8A7C70]">
          Display timezone: {getBrowserTimeZone()}. Times are stored in UTC and shown locally.
        </p>
      </div>

      {loading && slots.length === 0 && appointments.length === 0 && hasProfile && (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">Loading your therapist calendar...</p>
        </section>
      )}

      {!loading && !hasProfile ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">
            Create your therapist profile first before adding availability slots.
          </p>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            {error && (
              <div className="mb-4 rounded-lg border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B]">
                {error}
              </div>
            )}

            {success && (
              <div className="mb-4 rounded-lg border border-[#D8E4D1] bg-[#F3F8EF] px-4 py-3 text-sm text-[#4E6B46]">
                {success}
              </div>
            )}

            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-2">
                <p className="text-sm text-[#6B5F53]">Calendar view</p>
                <div className="flex rounded-xl border border-[#E5DDD2] bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('day')}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                      viewMode === 'day'
                        ? 'bg-[#8B6B55] text-[#FFF8F1]'
                        : 'text-[#6B5F53] hover:bg-[#F7EFE7]'
                    }`}
                  >
                    Day
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('week')}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                      viewMode === 'week'
                        ? 'bg-[#8B6B55] text-[#FFF8F1]'
                        : 'text-[#6B5F53] hover:bg-[#F7EFE7]'
                    }`}
                  >
                    Week
                  </button>
                </div>
              </div>

              <div className="lg:min-w-[16rem]">
                <label className="text-sm text-[#6B5F53]" htmlFor="calendar-date">
                  Calendar date
                </label>
                <input
                  id="calendar-date"
                  type="date"
                  value={selectedDate}
                  onChange={(event) => setSelectedDate(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => moveCalendar('previous')}
                  className="rounded-xl border border-[#D8C8B8] px-4 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="rounded-xl border border-[#D8C8B8] px-4 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => moveCalendar('next')}
                  className="rounded-xl border border-[#D8C8B8] px-4 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
                >
                  Next
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-[#4A4036]">Schedule calendar</h2>
                <p className="mt-1 text-sm text-[#7B6F63]">
                  {viewMode === 'day'
                    ? formatLocalDateLabel(new Date(`${selectedDate}T00:00:00`))
                    : `${formatLocalDateLabel(new Date(`${calendarRange.startDate}T00:00:00`))} - ${formatLocalDateLabel(
                        new Date(`${addDaysToLocalDateInput(calendarRange.endDate, -1)}T00:00:00`),
                      )}`}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-[#D8C8B8] bg-white px-3 py-1 text-[#6B5F53]">
                  {slots.length} availability slot(s)
                </span>
                <span className="rounded-full border border-[#D8C8B8] bg-white px-3 py-1 text-[#6B5F53]">
                  {appointments.length} appointment(s)
                </span>
              </div>
            </div>

            {loading ? (
              <p className="text-sm text-[#7B6F63]">Loading calendar...</p>
            ) : calendarItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D8C8B8] bg-white p-6">
                <p className="text-sm text-[#7B6F63]">
                  No availability or appointments found for this calendar range.
                </p>
              </div>
            ) : (
              <div
                className={`grid gap-4 ${
                  viewMode === 'week' ? 'lg:grid-cols-7' : 'grid-cols-1'
                }`}
              >
                {calendarDays.map((day) => {
                  const dayItems = sortByStartTime(calendarItemsByDate[day] ?? []);

                  return (
                    <div
                      key={day}
                      className="min-h-48 rounded-xl border border-[#E5DDD2] bg-white p-4"
                    >
                      <div className="mb-3 border-b border-[#F0E8DF] pb-2">
                        <p className="text-sm font-semibold text-[#4A4036]">
                          {formatLocalDateLabel(new Date(`${day}T00:00:00`))}
                        </p>
                      </div>

                      {dayItems.length === 0 ? (
                        <p className="text-xs text-[#8A7C70]">No schedule items.</p>
                      ) : (
                        <div className="space-y-3">
                          {dayItems.map((item) => {
                            if (item.type === 'appointment') {
                              const status = item.appointment.status;

                              return (
                                <div
                                  key={`appointment-${item.id}`}
                                  className={`rounded-xl border p-3 text-sm ${APPOINTMENT_STATUS_STYLES[status]}`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="font-semibold">
                                      {formatLocalTime(getCalendarItemStart(item))} -{' '}
                                      {formatLocalTime(getCalendarItemEnd(item))}
                                    </p>
                                    <span className="rounded-full bg-white/70 px-2 py-0.5 text-[0.68rem] font-semibold">
                                      {APPOINTMENT_STATUS_LABELS[status]}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs">
                                    {getSessionModeLabel(item.sessionMode)}
                                  </p>
                                  {item.appointment.memberName || item.appointment.memberEmail ? (
                                    <p className="mt-2 text-xs">
                                      Member:{' '}
                                      {item.appointment.memberName ??
                                        item.appointment.memberEmail ??
                                        'Unknown member'}
                                    </p>
                                  ) : null}
                                </div>
                              );
                            }

                            return (
                              <div
                                key={`availability-${item.id}`}
                                className="rounded-xl border border-[#D8E4D1] bg-[#F7FBF4] p-3 text-sm text-[#4E6B46]"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="font-semibold">
                                    {formatLocalTime(getCalendarItemStart(item))} -{' '}
                                    {formatLocalTime(getCalendarItemEnd(item))}
                                  </p>
                                  <span className="rounded-full bg-white/80 px-2 py-0.5 text-[0.68rem] font-semibold">
                                    Available
                                  </span>
                                </div>
                                <p className="mt-1 text-xs">
                                  {getSessionModeLabel(item.sessionMode)}
                                </p>
                                {item.slot.isGenerated && (
                                  <p className="mt-2 text-xs">
                                    Generated from recurring availability.
                                  </p>
                                )}

                                {!item.slot.isGenerated && (
                                  <div className="mt-3 flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() => startEdit(item.slot)}
                                      className="rounded-lg border border-[#CFE0C8] bg-white px-2 py-1 text-xs font-semibold text-[#4E6B46] transition hover:bg-[#EEF7E9]"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDelete(item.slot)}
                                      disabled={deletingId === item.slot.id}
                                      className="rounded-lg border border-[#E8CFCF] bg-white px-2 py-1 text-xs font-semibold text-[#9B4B4B] transition hover:bg-[#FBECEC] disabled:opacity-60"
                                    >
                                      {deletingId === item.slot.id ? 'Deleting...' : 'Delete'}
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-[#4A4036]">
                {isEditing ? 'Edit one-off availability' : 'Add one-off availability'}
              </h2>
              <p className="mt-1 text-sm text-[#7B6F63]">
                Recurring slots are generated by availability rules. This form is for one-off slots
                and manual corrections.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="text-sm text-[#6B5F53]" htmlFor="availability-start">
                    Start time
                  </label>
                  <input
                    id="availability-start"
                    type="datetime-local"
                    value={startsAt}
                    onChange={(event) => setStartsAt(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                    required
                  />
                </div>

                <div>
                  <label className="text-sm text-[#6B5F53]" htmlFor="availability-end">
                    End time
                  </label>
                  <input
                    id="availability-end"
                    type="datetime-local"
                    value={endsAt}
                    onChange={(event) => setEndsAt(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]" htmlFor="availability-session-mode">
                  Session mode
                </label>
                <select
                  id="availability-session-mode"
                  value={sessionMode}
                  onChange={(event) => setSessionMode(event.target.value as SessionMode)}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                >
                  {SESSION_MODE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-4 pt-2">
                <p className="text-xs text-[#8A7C70]">
                  Local input is converted to UTC before saving, so day/week boundaries remain
                  consistent across calendar and reschedule flows.
                </p>

                <div className="flex items-center gap-3">
                  {isEditing && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F6F1E8] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                    >
                      Cancel edit
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#8B6B55] px-4 py-2 font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : isEditing ? 'Save changes' : 'Add availability'}
                  </button>
                </div>
              </div>
            </form>
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="text-lg font-semibold text-[#4A4036]">Raw availability list</h2>
              <span className="text-sm text-[#7B6F63]">{slots.length} slot(s)</span>
            </div>

            {loading ? (
              <p className="text-sm text-[#7B6F63]">Loading slots...</p>
            ) : slots.length === 0 ? (
              <p className="text-sm text-[#7B6F63]">
                No availability slots found for the selected calendar range.
              </p>
            ) : (
              <div className="space-y-3">
                {sortByStartTime(slots).map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-4"
                  >
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-medium text-[#4A4036]">
                          {formatLocalDateTime(slot.startsAt)} - {formatLocalDateTime(slot.endsAt)}
                        </p>
                        <p className="mt-1 text-sm text-[#7B6F63]">
                          {getSessionModeLabel(slot.sessionMode)}
                          {slot.isGenerated ? ' · Generated recurring slot' : ' · One-off slot'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => startEdit(slot)}
                          disabled={slot.isGenerated}
                          className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(slot)}
                          disabled={deletingId === slot.id || slot.isGenerated}
                          className="rounded-xl border border-[#E8CFCF] bg-white px-3 py-1.5 text-sm text-[#9B4B4B] transition hover:bg-[#FBECEC] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {deletingId === slot.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}