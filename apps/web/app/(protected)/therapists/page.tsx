'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/lib/error-messages';
import type {
  DiscoverableTherapist,
  TherapistDiscoveryResponse,
} from '@/types/therapist-discovery';
import type {
  AppointmentRequestPayload,
  AppointmentResponse,
} from '@/types/appointment';

function getTodayDateInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildDiscoveryUrl(specialty: string, date: string) {
  const params = new URLSearchParams();

  if (specialty.trim()) {
    params.set('specialty', specialty.trim());
  }

  if (date) {
    params.set('date', date);
  }

  const queryString = params.toString();
  return queryString ? `/therapists?${queryString}` : '/therapists';
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString();
}

function getUniqueSpecialties(therapists: DiscoverableTherapist[]) {
  const seen: Record<string, true> = {};

  for (const therapist of therapists) {
    for (const specialty of therapist.specialties) {
      seen[specialty] = true;
    }
  }

  return Object.keys(seen).sort((a, b) => a.localeCompare(b));
}

export default function TherapistDiscoveryPage() {
  const { orgContext } = useAuth();
  const role = orgContext?.role;

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [bookingSlotId, setBookingSlotId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [therapists, setTherapists] = useState<DiscoverableTherapist[]>([]);
  const [specialty, setSpecialty] = useState('');
  const [date, setDate] = useState(getTodayDateInputValue());

  useEffect(() => {
    let mounted = true;

    async function loadTherapists() {
      if (!role) {
        setLoading(false);
        return;
      }

      try {
        setError('');
        setSuccess('');

        const initialDate = getTodayDateInputValue();
        const data = await apiFetch<TherapistDiscoveryResponse>(
          buildDiscoveryUrl('', initialDate),
          {
            method: 'GET',
          }
        );

        if (!mounted) return;

        setTherapists(data.therapists);
        setDate(data.filters.date ?? initialDate);
        setSpecialty(data.filters.specialty ?? '');
      } catch (err) {
        if (!mounted) return;

        if (err instanceof ApiError) {
          setError(getErrorMessage(err.code, err.message));
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Failed to load therapists.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadTherapists();

    return () => {
      mounted = false;
    };
  }, [role]);

  const specialtyOptions = useMemo(() => getUniqueSpecialties(therapists), [therapists]);

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (searching) {
      return;
    }

    try {
      setSearching(true);
      setError('');
      setSuccess('');

      const data = await apiFetch<TherapistDiscoveryResponse>(
        buildDiscoveryUrl(specialty, date),
        {
          method: 'GET',
        }
      );

      setTherapists(data.therapists);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to search therapists.');
      }
    } finally {
      setSearching(false);
    }
  }

  async function handleReset() {
    if (searching) {
      return;
    }

    const nextDate = getTodayDateInputValue();

    try {
      setSearching(true);
      setError('');
      setSuccess('');
      setSpecialty('');
      setDate(nextDate);

      const data = await apiFetch<TherapistDiscoveryResponse>(
        buildDiscoveryUrl('', nextDate),
        {
          method: 'GET',
        }
      );

      setTherapists(data.therapists);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to reset therapist search.');
      }
    } finally {
      setSearching(false);
    }
  }

  async function handleRequestAppointment(slotId: string) {
    if (bookingSlotId) {
      return;
    }

    try {
      setBookingSlotId(slotId);
      setError('');
      setSuccess('');

      await apiFetch<AppointmentResponse>('/appointments/request', {
        method: 'POST',
        body: JSON.stringify({
          availabilitySlotId: slotId,
        } satisfies AppointmentRequestPayload),
      });

      setTherapists((current) =>
        current
          .map((therapist) => ({
            ...therapist,
            matchingAvailabilitySlots: therapist.matchingAvailabilitySlots.filter(
              (slot) => slot.id !== slotId
            ),
          }))
          .filter(
            (therapist) =>
              therapist.matchingAvailabilitySlots.length > 0 || role !== 'Member'
          )
      );

      setSuccess(
        'Appointment request sent. It is now waiting for therapist confirmation.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to request appointment.');
      }
    } finally {
      setBookingSlotId('');
    }
  }

  if (!role) {
    return null;
  }

  if (role === 'Therapist') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-[#4A4036]">Find Therapists</h1>

        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">
            Therapist discovery is intended for members who are requesting appointments.
          </p>
        </section>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-[#4A4036]">Find Therapists</h1>

        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">Loading available therapists...</p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#4A4036]">Find Therapists</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          Search therapist profiles by specialty and request a slot on a selected day.
        </p>
      </div>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        {error && (
          <div className="mb-4 rounded-lg border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B]">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-4 rounded-lg border border-[#CFE7D2] bg-[#ECF8EE] px-4 py-3 text-sm text-[#346043]">
            {success}
          </div>
        )}

        <form onSubmit={handleSearch} className="grid gap-4 md:grid-cols-[1fr_220px_auto] md:items-end">
          <div>
            <label className="text-sm text-[#6B5F53]">Specialty</label>
            <input
              type="text"
              list="therapist-specialties"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="e.g. Anxiety"
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            />
            <datalist id="therapist-specialties">
              {specialtyOptions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]">Available on</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            />
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>

            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={searching}
              className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:cursor-not-allowed disabled:opacity-70"
            >
              Reset
            </button>
          </div>
        </form>
      </section>

      {therapists.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-8 text-center shadow-sm">
          <h2 className="text-lg font-medium text-[#4A4036]">No therapists matched this search</h2>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Try a different specialty or pick another day with availability.
          </p>
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {therapists.map((therapist) => (
            <article
              key={therapist.id}
              className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#4A4036]">{therapist.fullName}</h2>
                  <p className="mt-1 text-sm text-[#7B6F63]">
                    {therapist.bio?.trim() || 'No bio added yet.'}
                  </p>
                </div>

                <span className="rounded-full bg-[#F6F1E8] px-3 py-1 text-xs font-medium uppercase tracking-wide text-[#6B5F53]">
                  {therapist.sessionMode.replace('_', ' ')}
                </span>
              </div>

              <div className="mt-4 space-y-3 text-sm text-[#6B5F53]">
                <div>
                  <p className="font-medium text-[#4A4036]">Specialties</p>
                  <p>{therapist.specialties.length ? therapist.specialties.join(', ') : 'Not specified'}</p>
                </div>

                <div>
                  <p className="font-medium text-[#4A4036]">Languages</p>
                  <p>{therapist.languages.length ? therapist.languages.join(', ') : 'Not specified'}</p>
                </div>

                <div>
                  <p className="font-medium text-[#4A4036]">Availability on selected day</p>
                  {therapist.matchingAvailabilitySlots.length ? (
                    <ul className="mt-2 space-y-2">
                      {therapist.matchingAvailabilitySlots.map((slot) => (
                        <li
                          key={slot.id}
                          className="rounded-xl border border-[#EEE4D8] bg-white px-3 py-3"
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <div className="font-medium text-[#4A4036]">
                                {formatDateTime(slot.startsAt)} - {formatDateTime(slot.endsAt)}
                              </div>
                              <div className="mt-1 text-xs uppercase tracking-wide text-[#8A7C70]">
                                {slot.sessionMode.replace('_', ' ')}
                              </div>
                            </div>

                            {role === 'Member' ? (
                              <button
                                type="button"
                                onClick={() => void handleRequestAppointment(slot.id)}
                                disabled={bookingSlotId === slot.id}
                                className="rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
                              >
                                {bookingSlotId === slot.id ? 'Requesting...' : 'Request appointment'}
                              </button>
                            ) : (
                              <span className="text-xs text-[#8A7C70]">
                                View only. Members can request this slot.
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[#7B6F63]">No open slots on this day.</p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}