'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getContextCapabilities } from '@/lib/context-capabilities';
import { getErrorMessage } from '@/lib/error-messages';
import type {
  SessionMode,
  TherapistProfile,
  TherapistProfilePayload,
  TherapistProfileResponse,
} from '@/types/therapist';

const SESSION_MODE_OPTIONS: { value: SessionMode; label: string }[] = [
  { value: 'in_person', label: 'In person' },
  { value: 'virtual', label: 'Virtual' },
  { value: 'hybrid', label: 'Hybrid' },
];

function stringifyList(values: string[]) {
  return values.join(', ');
}

function parseCommaSeparatedList(value: string) {
  return Array.from(
    new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

function nullableTrimmedText(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export default function TherapistProfilePage() {
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const canManageTherapistProfile =
    getContextCapabilities(currentContext).manageTherapistProfile;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [specialties, setSpecialties] = useState('');
  const [languages, setLanguages] = useState('');
  const [sessionMode, setSessionMode] = useState<SessionMode>('hybrid');
  const [city, setCity] = useState('');
  const [location, setLocation] = useState('');

  function hydrateForm(profile: TherapistProfile) {
    setFullName(profile.fullName ?? '');
    setBio(profile.bio ?? '');
    setSpecialties(stringifyList(profile.specialties ?? []));
    setLanguages(stringifyList(profile.languages ?? []));
    setSessionMode(profile.sessionMode);
    setCity(profile.city ?? '');
    setLocation(profile.location ?? '');
  }

  useEffect(() => {
    let mounted = true;

    async function loadProfile() {
      if (!canManageTherapistProfile) {
        setLoading(false);
        return;
      }

      try {
        setError('');
        setSuccess('');

        const data = await apiFetch<TherapistProfileResponse>('/therapists/me', {
          method: 'GET',
        });

        if (!mounted) return;

        hydrateForm(data.therapist);
        setHasProfile(true);
      } catch (err) {
        if (!mounted) return;

        if (
          err instanceof ApiError &&
          err.status === 404 &&
          err.code === 'THERAPIST_PROFILE_NOT_FOUND'
        ) {
          setHasProfile(false);
          return;
        }

        if (err instanceof ApiError) {
          setError(getErrorMessage(err.code, err.message));
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Failed to load therapist profile.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadProfile();

    return () => {
      mounted = false;
    };
  }, [canManageTherapistProfile]);

  const submitLabel = useMemo(() => {
    if (saving) return hasProfile ? 'Saving...' : 'Creating...';
    return hasProfile ? 'Save Changes' : 'Create Profile';
  }, [hasProfile, saving]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setError('');
    setSuccess('');

    const payload: TherapistProfilePayload = {
      fullName: fullName.trim(),
      bio: nullableTrimmedText(bio),
      specialties: parseCommaSeparatedList(specialties),
      languages: parseCommaSeparatedList(languages),
      sessionMode,
      city: nullableTrimmedText(city),
      location: nullableTrimmedText(location),
    };

    if (!payload.fullName) {
      setError('Full name is required.');
      return;
    }

    try {
      setSaving(true);

      const data = hasProfile
        ? await apiFetch<TherapistProfileResponse>('/therapists/me', {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiFetch<TherapistProfileResponse>('/therapists/me', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      hydrateForm(data.therapist);
      setHasProfile(true);
      setSuccess(hasProfile ? 'Profile updated successfully.' : 'Profile created successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to save therapist profile.');
      }
    } finally {
      setSaving(false);
    }
  }

  if (!canManageTherapistProfile) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-[#4A4036]">Therapist Profile</h1>

        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">
            This page is available only to active therapist contexts.
          </p>
        </section>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-[#4A4036]">Therapist Profile</h1>

        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">Loading your therapist profile...</p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#4A4036]">Therapist Profile</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          Add and maintain the profile details members will rely on during discovery and booking.
        </p>
      </div>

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

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-full-name">
              Full name
            </label>
            <input
              id="therapist-full-name"
              type="text"
              required
              maxLength={150}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              placeholder="e.g. Dr. Priya Sharma"
            />
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-bio">
              Bio
            </label>
            <textarea
              id="therapist-bio"
              rows={5}
              maxLength={2000}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              placeholder="Share your experience, approach, and areas of care."
            />
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-specialties">
              Specialties
            </label>
            <input
              id="therapist-specialties"
              type="text"
              value={specialties}
              onChange={(e) => setSpecialties(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              placeholder="e.g. Anxiety, Stress, Relationships"
            />
            <p className="mt-1 text-xs text-[#8A7C70]">Enter comma-separated values.</p>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-languages">
              Languages
            </label>
            <input
              id="therapist-languages"
              type="text"
              value={languages}
              onChange={(e) => setLanguages(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              placeholder="e.g. English, Hindi, Bengali"
            />
            <p className="mt-1 text-xs text-[#8A7C70]">Enter comma-separated values.</p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="text-sm text-[#6B5F53]" htmlFor="therapist-city">
                City
              </label>
              <input
                id="therapist-city"
                type="text"
                maxLength={120}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                placeholder="e.g. Bengaluru"
              />
              <p className="mt-1 text-xs text-[#8A7C70]">
                Used for city/location discovery filters.
              </p>
            </div>

            <div>
              <label className="text-sm text-[#6B5F53]" htmlFor="therapist-location">
                Location
              </label>
              <input
                id="therapist-location"
                type="text"
                maxLength={120}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                placeholder="e.g. Indiranagar, Bengaluru or Online"
              />
              <p className="mt-1 text-xs text-[#8A7C70]">
                Add area, clinic locality, or online coverage details.
              </p>
            </div>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-session-mode">
              Session mode
            </label>
            <select
              id="therapist-session-mode"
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
              {hasProfile
                ? 'Your existing profile will be updated.'
                : 'Your therapist profile will be created for the first time.'}
            </p>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#8B6B55] px-4 py-2 font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:opacity-60"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}