'use client';

import { KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getContextCapabilities } from '@/lib/context-capabilities';
import {
  addDaysToLocalDateInput,
  formatLocalDateLabel,
  formatLocalTime,
  getBrowserTimeZone,
  getBrowserTimeZoneOffsetMinutes,
  getLocalDateInputForIso,
  getLocalDateInputValue,
  getLocalWeekRangeForDateInput,
} from '@/lib/date-time';
import { getErrorMessage } from '@/lib/error-messages';
import type { BookingFundingType } from '@/types/appointment';
import type { AvailabilitySlot } from '@/types/availability';
import type { SessionMode } from '@/types/therapist';
import type {
  DiscoverableTherapist,
  TherapistDiscoveryResponse,
  TherapistDiscoverySort,
  TherapistDiscoveryTimeOfDay,
  TherapistProviderTypeFilter,
  TherapistSuggestion,
  TherapistSuggestionsResponse,
} from '@/types/therapist-discovery';

type RequestBookingResponse = {
  ok: boolean;
  appointment: {
    id: string;
  };
};

type DiscoveryFilters = {
  q: string;
  specialty: string;
  language: string;
  sessionMode: '' | SessionMode;
  providerType: '' | TherapistProviderTypeFilter;
  city: string;
  date: string;
  timeOfDay: '' | TherapistDiscoveryTimeOfDay;
  availabilityOnly: boolean;
  sort: TherapistDiscoverySort;
  page: number;
  pageSize: number;
};

const DEFAULT_FILTERS: DiscoveryFilters = {
  q: '',
  specialty: '',
  language: '',
  sessionMode: '',
  providerType: '',
  city: '',
  date: '',
  timeOfDay: '',
  availabilityOnly: false,
  sort: 'relevance',
  page: 1,
  pageSize: 12,
};

const SESSION_MODE_OPTIONS: { value: '' | SessionMode; label: string }[] = [
  { value: '', label: 'Any session mode' },
  { value: 'virtual', label: 'Virtual' },
  { value: 'in_person', label: 'In person' },
  { value: 'hybrid', label: 'Hybrid only' },
];

const PROVIDER_TYPE_OPTIONS: { value: '' | TherapistProviderTypeFilter; label: string }[] = [
  { value: '', label: 'Any provider type' },
  { value: 'provider_org', label: 'Clinic / provider organization' },
  { value: 'solo_provider', label: 'Solo therapist' },
];

const TIME_OF_DAY_OPTIONS: { value: '' | TherapistDiscoveryTimeOfDay; label: string }[] = [
  { value: '', label: 'Any time' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
];

const SORT_OPTIONS: { value: TherapistDiscoverySort; label: string }[] = [
  { value: 'relevance', label: 'Most relevant' },
  { value: 'earliest_availability', label: 'Earliest availability' },
  { value: 'name', label: 'Name A-Z' },
];

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

function formatSessionMode(mode: SessionMode) {
  if (mode === 'in_person') return 'In person';
  if (mode === 'virtual') return 'Virtual';
  return 'Hybrid';
}

function formatProviderType(therapist: DiscoverableTherapist) {
  return therapist.organizationKind === 'solo_provider' ? 'Solo therapist' : 'Provider organization';
}

function buildDiscoveryQuery(filters: DiscoveryFilters) {
  const params = new URLSearchParams();

  const trimmedQuery = normalizeText(filters.q);
  const trimmedSpecialty = normalizeText(filters.specialty);
  const trimmedLanguage = normalizeText(filters.language);
  const trimmedCity = normalizeText(filters.city);

  if (trimmedQuery) params.set('q', trimmedQuery);
  if (trimmedSpecialty) params.set('specialty', trimmedSpecialty);
  if (trimmedLanguage) params.set('language', trimmedLanguage);
  if (filters.sessionMode) params.set('sessionMode', filters.sessionMode);
  if (filters.providerType) params.set('providerType', filters.providerType);
  if (trimmedCity) params.set('city', trimmedCity);

  if (filters.date) {
    params.set('date', filters.date);
    params.set('timeZoneOffsetMinutes', String(getBrowserTimeZoneOffsetMinutes()));
  }

  if (filters.timeOfDay) params.set('timeOfDay', filters.timeOfDay);
  if (filters.availabilityOnly) params.set('availabilityOnly', 'true');

  params.set('sort', filters.sort);
  params.set('page', String(filters.page));
  params.set('pageSize', String(filters.pageSize));

  return params.toString();
}

function buildSuggestionsQuery(search: string) {
  const params = new URLSearchParams();
  const normalized = normalizeText(search);

  if (normalized) {
    params.set('q', normalized);
  }

  return params.toString();
}

function getSuggestionIcon(type: TherapistSuggestion['type']) {
  if (type === 'therapist') return 'Therapist';
  if (type === 'provider') return 'Provider';
  if (type === 'specialty') return 'Specialty';
  if (type === 'language') return 'Language';
  return 'City';
}

function sortSlotsByStartTime(slots: AvailabilitySlot[]) {
  return [...slots].sort((a, b) => {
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

function groupSlotsByLocalDate(slots: AvailabilitySlot[]) {
  return sortSlotsByStartTime(slots).reduce<Record<string, AvailabilitySlot[]>>((acc, slot) => {
    const key = getLocalDateInputForIso(slot.startsAt);
    acc[key] = acc[key] ? [...acc[key], slot] : [slot];
    return acc;
  }, {});
}

function getDefaultBookingCalendarDate(therapist: DiscoverableTherapist, fallbackDate: string) {
  if (therapist.earliestAvailabilityAt) {
    return getLocalDateInputForIso(therapist.earliestAvailabilityAt);
  }

  const firstSlot = sortSlotsByStartTime(therapist.matchingAvailabilitySlots)[0];

  if (firstSlot) {
    return getLocalDateInputForIso(firstSlot.startsAt);
  }

  return fallbackDate;
}

function getCalendarWeekForDate(date: string) {
  const week = getLocalWeekRangeForDateInput(date);

  return {
    ...week,
    days: getDayLabels(week.startDate, week.endDate),
  };
}

export default function TherapistsPage() {
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const capabilities = getContextCapabilities(currentContext);
  const canDiscoverTherapists = capabilities.findTherapists;

  const [filters, setFilters] = useState<DiscoveryFilters>(DEFAULT_FILTERS);
  const [therapists, setTherapists] = useState<DiscoverableTherapist[]>([]);
  const [pagination, setPagination] =
    useState<TherapistDiscoveryResponse['pagination'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [bookingSlotId, setBookingSlotId] = useState<string | null>(null);
  const [selectedFundingTypeBySlotId, setSelectedFundingTypeBySlotId] = useState<
    Record<string, BookingFundingType>
  >({});
  const [bookingCalendarDateByTherapistId, setBookingCalendarDateByTherapistId] = useState<
    Record<string, string>
  >({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [suggestions, setSuggestions] = useState<TherapistSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const suggestionsRequestIdRef = useRef(0);

  const todayDate = useMemo(() => getLocalDateInputValue(), []);

  const updateFilters = useCallback((patch: Partial<DiscoveryFilters>, resetPage = true) => {
    setFilters((current) => ({
      ...current,
      ...patch,
      page: resetPage ? 1 : patch.page ?? current.page,
    }));
  }, []);

  const queryString = useMemo(() => buildDiscoveryQuery(filters), [filters]);

  useEffect(() => {
    let mounted = true;

    async function loadTherapists() {
      if (!canDiscoverTherapists) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError('');

        const data = await apiFetch<TherapistDiscoveryResponse>(
          `/therapists?${queryString}`,
          {
            method: 'GET',
          },
        );

        if (!mounted) return;

        setTherapists(data.therapists);
        setPagination(data.pagination);
        setBookingCalendarDateByTherapistId((current) => {
          const next = { ...current };

          for (const therapist of data.therapists) {
            if (!next[therapist.id]) {
              next[therapist.id] = filters.date || getDefaultBookingCalendarDate(therapist, todayDate);
            }
          }

          return next;
        });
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
  }, [canDiscoverTherapists, filters.date, queryString, todayDate]);

  useEffect(() => {
    const normalizedQuery = normalizeText(filters.q);

    if (!normalizedQuery) {
      setSuggestions([]);
      setSuggestionsLoading(false);
      setSuggestionsOpen(false);
      setActiveSuggestionIndex(-1);
      return;
    }

    const requestId = suggestionsRequestIdRef.current + 1;
    suggestionsRequestIdRef.current = requestId;

    setSuggestionsLoading(true);

    const timeout = window.setTimeout(async () => {
      try {
        const data = await apiFetch<TherapistSuggestionsResponse>(
          `/therapists/suggestions?${buildSuggestionsQuery(normalizedQuery)}`,
          {
            method: 'GET',
          },
        );

        if (suggestionsRequestIdRef.current !== requestId) {
          return;
        }

        setSuggestions(data.suggestions);
        setSuggestionsOpen(document.activeElement === searchInputRef.current);
        setActiveSuggestionIndex(data.suggestions.length > 0 ? 0 : -1);
      } catch {
        if (suggestionsRequestIdRef.current === requestId) {
          setSuggestions([]);
          setActiveSuggestionIndex(-1);
        }
      } finally {
        if (suggestionsRequestIdRef.current === requestId) {
          setSuggestionsLoading(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [filters.q]);

  function selectSuggestion(suggestion: TherapistSuggestion) {
    updateFilters({ q: suggestion.value });
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    searchInputRef.current?.focus();
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!suggestionsOpen || suggestions.length === 0) {
      if (event.key === 'Escape') {
        setSuggestionsOpen(false);
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestionIndex((current) => (current + 1) % suggestions.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestionIndex((current) =>
        current <= 0 ? suggestions.length - 1 : current - 1,
      );
      return;
    }

    if (event.key === 'Enter') {
      if (activeSuggestionIndex >= 0) {
        event.preventDefault();
        selectSuggestion(suggestions[activeSuggestionIndex]);
      }
      return;
    }

    if (event.key === 'Escape') {
      setSuggestionsOpen(false);
      setActiveSuggestionIndex(-1);
    }
  }

  function updateTherapistCalendarDate(therapistId: string, date: string) {
    setBookingCalendarDateByTherapistId((current) => ({
      ...current,
      [therapistId]: date,
    }));
  }

  function moveTherapistCalendar(therapistId: string, direction: 'previous' | 'next') {
    setBookingCalendarDateByTherapistId((current) => {
      const currentDate = current[therapistId] || todayDate;

      return {
        ...current,
        [therapistId]: addDaysToLocalDateInput(
          currentDate,
          direction === 'previous' ? -7 : 7,
        ),
      };
    });
  }

  async function requestBooking(slot: AvailabilitySlot, fundingType: BookingFundingType) {
    if (bookingSlotId) return;

    try {
      setBookingSlotId(slot.id);
      setError('');
      setSuccess('');

      const data = await apiFetch<RequestBookingResponse>('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          therapistId: slot.therapistId,
          availabilitySlotId: slot.id,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          sessionMode: slot.sessionMode,
          bookingFundingType: fundingType,
        }),
      });

      setSuccess(
        fundingType === 'ORG_BENEFIT'
          ? `Booking request sent using organization benefit. Appointment ${data.appointment.id} is pending provider confirmation.`
          : `Personal booking request sent. Appointment ${data.appointment.id} is pending provider confirmation.`,
      );

      setTherapists((current) =>
        current
          .map((therapist) => {
            const remainingSlots = therapist.matchingAvailabilitySlots.filter(
              (candidate) => candidate.id !== slot.id,
            );

            return {
              ...therapist,
              matchingAvailabilitySlots: remainingSlots,
              earliestAvailabilityAt: remainingSlots[0]?.startsAt ?? null,
            };
          })
          .filter(
            (therapist) =>
              !filters.availabilityOnly ||
              therapist.matchingAvailabilitySlots.length > 0 ||
              therapist.earliestAvailabilityAt,
          ),
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorMessage(err.code, err.message));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to request booking.');
      }
    } finally {
      setBookingSlotId(null);
    }
  }

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
    setSuggestions([]);
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
  }

  if (!canDiscoverTherapists) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-[#4A4036]">Find Therapists</h1>

        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">
            Therapist discovery is available to service-recipient contexts.
          </p>
        </section>
      </div>
    );
  }

  const hasActiveFilters =
    Boolean(normalizeText(filters.q)) ||
    Boolean(normalizeText(filters.specialty)) ||
    Boolean(normalizeText(filters.language)) ||
    Boolean(filters.sessionMode) ||
    Boolean(filters.providerType) ||
    Boolean(normalizeText(filters.city)) ||
    Boolean(filters.date) ||
    Boolean(filters.timeOfDay) ||
    filters.availabilityOnly ||
    filters.sort !== DEFAULT_FILTERS.sort;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#4A4036]">Find Therapists</h1>
        <p className="mt-2 text-sm text-[#7B6F63]">
          Search provider organizations and solo therapists, view availability in a calendar-style
          flow, and request a slot with organization benefit or personal/self-pay funding.
        </p>
        <p className="mt-1 text-xs text-[#8A7C70]">
          Display timezone: {getBrowserTimeZone()}. Slots are stored in UTC and shown in your local
          calendar time.
        </p>
      </div>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="relative">
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-search">
              Search by therapist, provider, specialty, language, or city
            </label>
            <input
              ref={searchInputRef}
              id="therapist-search"
              type="search"
              value={filters.q}
              onChange={(event) => updateFilters({ q: event.target.value })}
              onFocus={() => {
                if (suggestions.length > 0 || filters.q.trim()) {
                  setSuggestionsOpen(true);
                }
              }}
              onBlur={() => {
                window.setTimeout(() => setSuggestionsOpen(false), 150);
              }}
              onKeyDown={handleSearchKeyDown}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              placeholder="Try anxiety, Priya, Hindi, Bengaluru..."
              autoComplete="off"
            />

            {suggestionsOpen && (
              <div className="absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-[#E5DDD2] bg-white shadow-lg">
                {suggestionsLoading ? (
                  <div className="px-4 py-3 text-sm text-[#7B6F63]">Loading suggestions...</div>
                ) : suggestions.length > 0 ? (
                  suggestions.map((suggestion, index) => (
                    <button
                      key={suggestion.id}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectSuggestion(suggestion)}
                      className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm transition ${
                        index === activeSuggestionIndex
                          ? 'bg-[#F7EFE7] text-[#4A4036]'
                          : 'text-[#6B5F53] hover:bg-[#F7EFE7]'
                      }`}
                    >
                      <span>
                        <span className="font-medium">{suggestion.label}</span>
                        {suggestion.providerName && (
                          <span className="ml-2 text-xs text-[#8A7C70]">
                            {suggestion.providerName}
                          </span>
                        )}
                      </span>
                      <span className="rounded-full bg-[#F7EFE7] px-2 py-1 text-xs text-[#8A7C70]">
                        {getSuggestionIcon(suggestion.type)}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="px-4 py-3 text-sm text-[#7B6F63]">
                    No suggestions found. Press Enter to search.
                  </div>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-specialty-filter">
              Specialty
            </label>
            <input
              id="therapist-specialty-filter"
              type="text"
              value={filters.specialty}
              onChange={(event) => updateFilters({ specialty: event.target.value })}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              placeholder="e.g. Anxiety"
            />
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-language-filter">
              Language
            </label>
            <input
              id="therapist-language-filter"
              type="text"
              value={filters.language}
              onChange={(event) => updateFilters({ language: event.target.value })}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              placeholder="e.g. Hindi"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-session-mode-filter">
              Session mode
            </label>
            <select
              id="therapist-session-mode-filter"
              value={filters.sessionMode}
              onChange={(event) =>
                updateFilters({ sessionMode: event.target.value as '' | SessionMode })
              }
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            >
              {SESSION_MODE_OPTIONS.map((option) => (
                <option key={option.value || 'any'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-provider-type-filter">
              Provider type
            </label>
            <select
              id="therapist-provider-type-filter"
              value={filters.providerType}
              onChange={(event) =>
                updateFilters({
                  providerType: event.target.value as '' | TherapistProviderTypeFilter,
                })
              }
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            >
              {PROVIDER_TYPE_OPTIONS.map((option) => (
                <option key={option.value || 'any'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-city-filter">
              City / location
            </label>
            <input
              id="therapist-city-filter"
              type="text"
              value={filters.city}
              onChange={(event) => updateFilters({ city: event.target.value })}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
              placeholder="e.g. Bengaluru"
            />
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-sort">
              Sort
            </label>
            <select
              id="therapist-sort"
              value={filters.sort}
              onChange={(event) =>
                updateFilters({ sort: event.target.value as TherapistDiscoverySort })
              }
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-date-filter">
              Date
            </label>
            <input
              id="therapist-date-filter"
              type="date"
              value={filters.date}
              onChange={(event) => updateFilters({ date: event.target.value })}
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            />
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]" htmlFor="therapist-time-of-day-filter">
              Time of day
            </label>
            <select
              id="therapist-time-of-day-filter"
              value={filters.timeOfDay}
              onChange={(event) =>
                updateFilters({
                  timeOfDay: event.target.value as '' | TherapistDiscoveryTimeOfDay,
                })
              }
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            >
              {TIME_OF_DAY_OPTIONS.map((option) => (
                <option key={option.value || 'any'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <label className="mt-7 flex items-center gap-3 rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#6B5F53]">
            <input
              type="checkbox"
              checked={filters.availabilityOnly}
              onChange={(event) =>
                updateFilters({ availabilityOnly: event.target.checked })
              }
              className="h-4 w-4 rounded border-[#D6C3AE] text-[#8B6B55] focus:ring-[#D6C3AE]"
            />
            Show available therapists only
          </label>

          <div className="mt-7 flex items-center justify-end gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl border border-[#D8C8B8] px-4 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
              >
                Reset filters
              </button>
            )}

            <select
              aria-label="Results per page"
              value={filters.pageSize}
              onChange={(event) =>
                updateFilters({ pageSize: Number(event.target.value) }, true)
              }
              className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            >
              <option value={6}>6 / page</option>
              <option value={12}>12 / page</option>
              <option value={24}>24 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B]">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-[#D8E4D1] bg-[#F3F8EF] px-4 py-3 text-sm text-[#4E6B46]">
          {success}
        </div>
      )}

      <div className="flex items-center justify-between gap-4 text-sm text-[#7B6F63]">
        <p>
          {pagination
            ? `${pagination.total} therapist${pagination.total === 1 ? '' : 's'} found`
            : 'Loading therapists...'}
        </p>
        {pagination && (
          <p>
            Page {pagination.page} of {pagination.totalPages}
          </p>
        )}
      </div>

      {loading ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <p className="text-sm text-[#7B6F63]">Loading therapists...</p>
        </section>
      ) : therapists.length === 0 ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[#4A4036]">No therapists found</h2>
          <p className="mt-2 text-sm text-[#7B6F63]">
            Try changing the specialty, language, city, availability, or session-mode filters.
          </p>
        </section>
      ) : (
        <div className="grid gap-5">
          {therapists.map((therapist) => {
            const bookingCalendarDate =
              bookingCalendarDateByTherapistId[therapist.id] ||
              filters.date ||
              getDefaultBookingCalendarDate(therapist, todayDate);
            const calendarWeek = getCalendarWeekForDate(bookingCalendarDate);
            const slotsByDate = groupSlotsByLocalDate(therapist.matchingAvailabilitySlots);
            const totalSlotsInCalendarWeek = calendarWeek.days.reduce(
              (count, day) => count + (slotsByDate[day]?.length ?? 0),
              0,
            );

            return (
              <article
                key={therapist.id}
                className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-semibold text-[#4A4036]">
                        {therapist.fullName}
                      </h2>
                      <span className="rounded-full bg-[#F7EFE7] px-3 py-1 text-xs font-medium text-[#7B6F63]">
                        {formatSessionMode(therapist.sessionMode)}
                      </span>
                      <span className="rounded-full bg-[#F7EFE7] px-3 py-1 text-xs font-medium text-[#7B6F63]">
                        {formatProviderType(therapist)}
                      </span>
                    </div>

                    <p className="mt-1 text-sm font-medium text-[#6B5F53]">
                      {therapist.organizationName}
                    </p>

                    {(therapist.city || therapist.location) && (
                      <p className="mt-1 text-sm text-[#7B6F63]">
                        {[therapist.location, therapist.city].filter(Boolean).join(', ')}
                      </p>
                    )}

                    {therapist.bio && (
                      <p className="mt-3 max-w-3xl text-sm leading-6 text-[#6B5F53]">
                        {therapist.bio}
                      </p>
                    )}
                  </div>

                  {therapist.earliestAvailabilityAt && (
                    <div className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-3 text-sm text-[#6B5F53]">
                      <p className="text-xs uppercase tracking-wide text-[#8A7C70]">
                        Earliest availability
                      </p>
                      <p className="mt-1 font-medium text-[#4A4036]">
                        {formatLocalDateLabel(therapist.earliestAvailabilityAt)} ·{' '}
                        {formatLocalTime(therapist.earliestAvailabilityAt)}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {therapist.specialties.map((specialty) => (
                    <span
                      key={specialty}
                      className="rounded-full bg-[#F3ECE4] px-3 py-1 text-xs text-[#6B5F53]"
                    >
                      {specialty}
                    </span>
                  ))}
                  {therapist.languages.map((language) => (
                    <span
                      key={language}
                      className="rounded-full bg-[#EEF3EA] px-3 py-1 text-xs text-[#5F6B53]"
                    >
                      {language}
                    </span>
                  ))}
                </div>

                <div className="mt-5 border-t border-[#E5DDD2] pt-5">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-[#4A4036]">
                        Booking calendar
                      </h3>
                      <p className="mt-1 text-sm text-[#7B6F63]">
                        Choose an available time, then pick whether this request should use a
                        benefit or personal/self-pay funding.
                      </p>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <div>
                        <label
                          className="text-sm text-[#6B5F53]"
                          htmlFor={`booking-calendar-date-${therapist.id}`}
                        >
                          Calendar date
                        </label>
                        <input
                          id={`booking-calendar-date-${therapist.id}`}
                          type="date"
                          value={bookingCalendarDate}
                          onChange={(event) =>
                            updateTherapistCalendarDate(therapist.id, event.target.value)
                          }
                          className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] sm:w-auto"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => moveTherapistCalendar(therapist.id, 'previous')}
                          className="rounded-xl border border-[#D8C8B8] px-3 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
                        >
                          Previous week
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTherapistCalendarDate(therapist.id, todayDate)}
                          className="rounded-xl border border-[#D8C8B8] px-3 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTherapistCalendar(therapist.id, 'next')}
                          className="rounded-xl border border-[#D8C8B8] px-3 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
                        >
                          Next week
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-[#E5DDD2] bg-white p-4">
                    <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm font-medium text-[#4A4036]">
                        {formatLocalDateLabel(new Date(`${calendarWeek.startDate}T00:00:00`))} -{' '}
                        {formatLocalDateLabel(
                          new Date(
                            `${addDaysToLocalDateInput(calendarWeek.endDate, -1)}T00:00:00`,
                          ),
                        )}
                      </p>
                      <p className="text-xs text-[#8A7C70]">
                        {totalSlotsInCalendarWeek} slot
                        {totalSlotsInCalendarWeek === 1 ? '' : 's'} this week
                      </p>
                    </div>

                    {therapist.matchingAvailabilitySlots.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#D8C8B8] bg-[#FFFDF9] p-5">
                        <p className="text-sm text-[#7B6F63]">
                          No matching slots are currently available for these filters.
                        </p>
                      </div>
                    ) : (
                      <div className="grid gap-3 lg:grid-cols-7">
                        {calendarWeek.days.map((day) => {
                          const daySlots = slotsByDate[day] ?? [];

                          return (
                            <div
                              key={day}
                              className="min-h-36 rounded-xl border border-[#F0E8DF] bg-[#FFFDF9] p-3"
                            >
                              <div className="mb-3 border-b border-[#F0E8DF] pb-2">
                                <p className="text-xs font-semibold text-[#4A4036]">
                                  {formatLocalDateLabel(new Date(`${day}T00:00:00`))}
                                </p>
                              </div>

                              {daySlots.length === 0 ? (
                                <p className="text-xs text-[#8A7C70]">No slots.</p>
                              ) : (
                                <div className="space-y-3">
                                  {daySlots.map((slot) => {
                                    const fundingType =
                                      selectedFundingTypeBySlotId[slot.id] ?? 'PERSONAL';

                                    return (
                                      <div
                                        key={slot.id}
                                        className="rounded-xl border border-[#E5DDD2] bg-white p-3"
                                      >
                                        <p className="text-sm font-semibold text-[#4A4036]">
                                          {formatLocalTime(slot.startsAt)} -{' '}
                                          {formatLocalTime(slot.endsAt)}
                                        </p>
                                        <p className="mt-1 text-xs text-[#7B6F63]">
                                          {formatSessionMode(slot.sessionMode)}
                                          {slot.isGenerated
                                            ? ' · Recurring availability'
                                            : ' · One-off availability'}
                                        </p>

                                        <div className="mt-3 space-y-2">
                                          <select
                                            aria-label="Booking funding type"
                                            value={fundingType}
                                            onChange={(event) =>
                                              setSelectedFundingTypeBySlotId((current) => ({
                                                ...current,
                                                [slot.id]: event.target
                                                  .value as BookingFundingType,
                                              }))
                                            }
                                            className="w-full rounded-lg border border-[#E5DDD2] bg-white px-2 py-2 text-xs text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                                          >
                                            <option value="PERSONAL">Personal / self-pay</option>
                                            <option value="ORG_BENEFIT">Use org benefit</option>
                                          </select>

                                          <button
                                            type="button"
                                            disabled={bookingSlotId === slot.id}
                                            onClick={() => requestBooking(slot, fundingType)}
                                            className="w-full rounded-lg bg-[#8B6B55] px-3 py-2 text-xs font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:opacity-60"
                                          >
                                            {bookingSlotId === slot.id
                                              ? 'Requesting...'
                                              : 'Request slot'}
                                          </button>
                                        </div>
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
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <nav
          aria-label="Therapist discovery pagination"
          className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-4 shadow-sm sm:flex-row"
        >
          <button
            type="button"
            disabled={!pagination.hasPreviousPage}
            onClick={() => updateFilters({ page: pagination.page - 1 }, false)}
            className="w-full rounded-xl border border-[#D8C8B8] px-4 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            Previous
          </button>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {Array.from({ length: pagination.totalPages }, (_, index) => index + 1)
              .filter((page) => {
                if (pagination.totalPages <= 7) return true;
                if (page === 1 || page === pagination.totalPages) return true;
                return Math.abs(page - pagination.page) <= 1;
              })
              .map((page, index, pages) => {
                const previous = pages[index - 1];
                const showGap = previous && page - previous > 1;

                return (
                  <span key={page} className="flex items-center gap-2">
                    {showGap && <span className="text-sm text-[#8A7C70]">...</span>}
                    <button
                      type="button"
                      onClick={() => updateFilters({ page }, false)}
                      className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                        page === pagination.page
                          ? 'bg-[#8B6B55] text-[#FFF8F1]'
                          : 'border border-[#D8C8B8] text-[#6B5F53] hover:bg-[#F7EFE7]'
                      }`}
                      aria-current={page === pagination.page ? 'page' : undefined}
                    >
                      {page}
                    </button>
                  </span>
                );
              })}
          </div>

          <button
            type="button"
            disabled={!pagination.hasNextPage}
            onClick={() => updateFilters({ page: pagination.page + 1 }, false)}
            className="w-full rounded-xl border border-[#D8C8B8] px-4 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}