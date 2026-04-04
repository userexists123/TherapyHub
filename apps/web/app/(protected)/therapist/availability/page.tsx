'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/lib/error-messages';
import type {
  AvailabilitySlot,
  AvailabilitySlotListResponse,
  AvailabilitySlotPayload,
  AvailabilitySlotResponse,
} from '@/types/availability';
import type { SessionMode, TherapistProfileResponse } from '@/types/therapist';

const SESSION_MODE_OPTIONS: Array<{ value: SessionMode; label: string }> = [
  { value: 'in_person', label: 'In person' },
  { value: 'virtual', label: 'Virtual' },
  { value: 'hybrid', label: 'Hybrid' },
];

function getTodayDateInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(dateInput: string, days: number) {
  const date = new Date(`${dateInput}T00:00:00`);
  date.setDate(date.getDate() + days);

  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toLocalDateTimeInputValue(value: string) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  const hours = `${date.getHours()}`.padStart(2, '0');
  const minutes = `${date.getMinutes()}`.padStart(2, '0');

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function getSessionModeLabel(value: SessionMode) {
  return SESSION_MODE_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

export default function TherapistAvailabilityPage() {
  const { orgContext } = useAuth();
  const role = orgContext?.role;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState(true);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);

  const [filterStartDate, setFilterStartDate] = useState(getTodayDateInputValue);
  const [filterEndDate, setFilterEndDate] = useState(() => addDays(getTodayDateInputValue(), 7));

  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [sessionMode, setSessionMode] = useState<SessionMode>('virtual');

  const isEditing = useMemo(() => !!editingSlotId, [editingSlotId]);

  useEffect(() => {
    if (role !== 'Therapist') {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function loadPage() {
      try {
        setLoading(true);
        setError(null);

        await apiFetch<TherapistProfileResponse>('/therapists/me');

        if (cancelled) {
          return;
        }

        setHasProfile(true);
        await loadSlots();
      } catch (err) {
        if (cancelled) {
          return;
        }

        if (err instanceof ApiError) {
          if (err.code === 'THERAPIST_PROFILE_NOT_FOUND') {
            setHasProfile(false);
            setSlots([]);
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

    void loadPage();

    return () => {
      cancelled = true;
    };
  }, [role]);

  useEffect(() => {
    if (role !== 'Therapist' || !hasProfile) {
      return;
    }

    let cancelled = false;

    async function refreshSlots() {
      try {
        setLoading(true);
        setError(null);
        const nextSlots = await fetchSlots();

        if (!cancelled) {
          setSlots(nextSlots);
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
          setError('Failed to load availability.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void refreshSlots();

    return () => {
      cancelled = true;
    };
  }, [filterStartDate, filterEndDate, role, hasProfile]);

  async function fetchSlots() {
    const params = new URLSearchParams();

    if (filterStartDate) {
      params.set('start', new Date(`${filterStartDate}T00:00:00`).toISOString());
    }

    if (filterEndDate) {
      params.set('end', new Date(`${filterEndDate}T00:00:00`).toISOString());
    }

    const query = params.toString();
    const data = await apiFetch<AvailabilitySlotListResponse>(
      `/therapists/me/availability${query ? `?${query}` : ''}`
    );

    return data.slots;
  }

  async function loadSlots() {
    const nextSlots = await fetchSlots();
    setSlots(nextSlots);
  }

  function resetForm() {
    setEditingSlotId(null);
    setStartsAt('');
    setEndsAt('');
    setSessionMode('virtual');
  }

  function startEdit(slot: AvailabilitySlot) {
    setEditingSlotId(slot.id);
    setStartsAt(toLocalDateTimeInputValue(slot.startsAt));
    setEndsAt(toLocalDateTimeInputValue(slot.endsAt));
    setSessionMode(slot.sessionMode);
    setError(null);
    setSuccess(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!startsAt || !endsAt) {
      setError('Start and end time are required.');
      return;
    }

    const startsAtDate = new Date(startsAt);
    const endsAtDate = new Date(endsAt);

    if (Number.isNaN(startsAtDate.getTime()) || Number.isNaN(endsAtDate.getTime())) {
      setError('Enter valid start and end date-time values.');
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

      setSlots((current) => {
        if (editingSlotId) {
          return current
            .map((slot) => (slot.id === data.slot.id ? data.slot : slot))
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        }

        return [...current, data.slot].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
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

  async function handleDelete(slotId: string) {
    setError(null);
    setSuccess(null);

    try {
      setDeletingId(slotId);
      await apiFetch(`/therapists/me/availability/${slotId}`, {
        method: 'DELETE',
      });
      setSlots((current) => current.filter((slot) => slot.id !== slotId));
      if (editingSlotId === slotId) {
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

  if (role !== 'Therapist') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-[#4A4036]">Therapist Availability</h1>

        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">
            This page is available only to users with the Therapist role.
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
          Create and manage the time slots members can book against later.
        </p>
      </div>

      {loading && slots.length === 0 && hasProfile && (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">Loading your therapist availability...</p>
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

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-sm text-[#6B5F53]">Filter start date</label>
                <input
                  type="date"
                  value={filterStartDate}
                  onChange={(e) => setFilterStartDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                />
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Filter end date</label>
                <input
                  type="date"
                  value={filterEndDate}
                  onChange={(e) => setFilterEndDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="text-sm text-[#6B5F53]">Start time</label>
                  <input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                    required
                  />
                </div>

                <div>
                  <label className="text-sm text-[#6B5F53]">End time</label>
                  <input
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-sm text-[#6B5F53]">Session mode</label>
                <select
                  value={sessionMode}
                  onChange={(e) => setSessionMode(e.target.value as SessionMode)}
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
                  {isEditing
                    ? 'Update the selected slot and save your changes.'
                    : 'Add a new bookable availability slot.'}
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
              <h2 className="text-lg font-semibold text-[#4A4036]">Your slots</h2>
              <span className="text-sm text-[#7B6F63]">{slots.length} slot(s)</span>
            </div>

            {loading ? (
              <p className="text-sm text-[#7B6F63]">Loading slots...</p>
            ) : slots.length === 0 ? (
              <p className="text-sm text-[#7B6F63]">
                No availability slots found for the selected date range.
              </p>
            ) : (
              <div className="space-y-3">
                {slots.map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-4"
                  >
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-medium text-[#4A4036]">
                          {formatDateTime(slot.startsAt)} - {formatDateTime(slot.endsAt)}
                        </p>
                        <p className="mt-1 text-sm text-[#7B6F63]">
                          {getSessionModeLabel(slot.sessionMode)}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => startEdit(slot)}
                          className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(slot.id)}
                          disabled={deletingId === slot.id}
                          className="rounded-xl border border-[#E8CFCF] bg-white px-3 py-1.5 text-sm text-[#9B4B4B] transition hover:bg-[#FBECEC] disabled:opacity-60"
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