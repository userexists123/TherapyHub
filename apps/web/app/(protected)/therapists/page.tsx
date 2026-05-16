'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { getContextCapabilities } from '@/lib/context-capabilities';
import { getErrorMessage } from '@/lib/error-messages';
import {
  formatLocalDateTime,
  getBrowserTimeZoneOffsetMinutes,
  getLocalDateInputValue,
} from '@/lib/date-time';
import type {
  DiscoverableTherapist,
  TherapistDiscoveryResponse,
} from '@/types/therapist-discovery';
import type {
  AppointmentRequestPayload,
  AppointmentResponse,
} from '@/types/appointment';

function buildDiscoveryUrl(specialty: string, date: string) {
  const params = new URLSearchParams();

  if (specialty.trim()) {
    params.set('specialty', specialty.trim());
  }

  if (date) {
    params.set('date', date);
    params.set('timeZoneOffsetMinutes', String(getBrowserTimeZoneOffsetMinutes()));
  }

  const queryString = params.toString();
  return queryString ? `/therapists?${queryString}` : '/therapists';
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
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const canFindTherapists = getContextCapabilities(currentContext).findTherapists;

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [bookingSlotId, setBookingSlotId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [therapists, setTherapists] = useState<DiscoverableTherapist[]>([]);
  const [specialty, setSpecialty] = useState('');
  const [date, setDate] = useState(getLocalDateInputValue());

  useEffect(() => {
    let mounted = true;

    async function loadTherapists() {
      if (!currentContext) {
        setLoading(false);
        return;
      }

      if (!canFindTherapists) {
        setLoading(false);
        return;
      }

      try {
        setError('');
        setSuccess('');

        const initialDate = getLocalDateInputValue();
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
  }, [currentContext, canFindTherapists]);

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

    const nextDate = getLocalDateInputValue();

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
              therapist.matchingAvailabilitySlots.length > 0 || !canFindTherapists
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

  if (currentContext && !canFindTherapists) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#4A4036]">Find a therapist</h1>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Therapist discovery and booking is available only to service-recipient contexts.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#4A4036]">Find a therapist</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          Search across clinic teams and solo providers, then request an appointment from an open slot.
        </p>
      </div>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <form onSubmit={handleSearch} className="grid gap-4 lg:grid-cols-[1.1fr_1fr_auto]">
          <div>
            <label className="text-sm text-[#6B5F53]">Specialty</label>
            <input
              type="text"
              list="therapist-specialties"
              value={specialty}
              onChange={(event) => setSpecialty(event.target.value)}
              placeholder="Any specialty"
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            />
            <datalist id="therapist-specialties">
              {specialtyOptions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]">Date</label>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            />
          </div>

          <div className="flex items-end gap-3">
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-[#8B6B55] px-4 py-2 font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:opacity-60"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>

            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={searching}
              className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 font-semibold text-[#4A4036] transition hover:bg-[#F6F1E8] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:opacity-60"
            >
              Reset
            </button>
          </div>
        </form>
      </section>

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
          <p className="text-sm text-[#7B6F63]">Loading available therapists...</p>
        </section>
      ) : therapists.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[#4A4036]">No therapists found</h2>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Try another specialty or date to find matching availability.
          </p>
        </section>
      ) : (
        <div className="grid gap-4">
          {therapists.map((therapist) => (
            <article
              key={therapist.id}
              className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
            >
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-3">
                  <div>
                    <h2 className="text-xl font-semibold text-[#4A4036]">
                      {therapist.fullName}
                    </h2>
                    <p className="mt-1 text-sm text-[#7B6F63]">
                      {therapist.organizationName} • {therapist.organizationType} • {therapist.sessionMode.replace('_', ' ')}
                    </p>
                  </div>

                  {therapist.bio ? (
                    <p className="text-sm leading-6 text-[#6B5F53]">{therapist.bio}</p>
                  ) : null}

                  <div className="flex flex-wrap gap-2">
                    {therapist.specialties.map((item) => (
                      <span
                        key={item}
                        className="rounded-full bg-[#F6F1E8] px-3 py-1 text-xs font-medium text-[#6B5F53]"
                      >
                        {item}
                      </span>
                    ))}
                  </div>

                  {therapist.languages.length > 0 ? (
                    <p className="text-sm text-[#7B6F63]">
                      Languages: {therapist.languages.join(', ')}
                    </p>
                  ) : null}
                </div>

                <div className="w-full max-w-xl rounded-2xl border border-[#EEE4D8] bg-white p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-base font-semibold text-[#4A4036]">
                      Available slots
                    </h3>
                    <span className="text-sm text-[#7B6F63]">
                      {therapist.matchingAvailabilitySlots.length} slot(s)
                    </span>
                  </div>

                  {therapist.matchingAvailabilitySlots.length === 0 ? (
                    <p className="text-sm text-[#7B6F63]">
                      No open availability for the selected date.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {therapist.matchingAvailabilitySlots.map((slot) => (
                        <div
                          key={slot.id}
                          className="flex flex-col gap-3 rounded-xl border border-[#E5DDD2] px-4 py-3 md:flex-row md:items-center md:justify-between"
                        >
                          <div>
                            <p className="font-medium text-[#4A4036]">
                              {formatLocalDateTime(slot.startsAt)} - {formatLocalDateTime(slot.endsAt)}
                            </p>
                            <p className="mt-1 text-sm text-[#7B6F63]">
                              {slot.sessionMode.replace('_', ' ')}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleRequestAppointment(slot.id)}
                            disabled={bookingSlotId === slot.id}
                            className="rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
                          >
                            {bookingSlotId === slot.id ? 'Requesting...' : 'Request appointment'}
                          </button>
                        </div>
                      ))}
                    </div>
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