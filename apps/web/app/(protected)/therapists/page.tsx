'use client';

import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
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
  TherapistSuggestion,
  TherapistSuggestionsResponse,
} from '@/types/therapist-discovery';
import type {
  AppointmentRequestPayload,
  AppointmentResponse,
  BookingFundingType,
} from '@/types/appointment';
import type {
  CurrentMemberBenefitSummary,
  CurrentMemberBenefitSummaryResponse,
} from '@/types/benefits';

const MIN_SUGGESTION_QUERY_LENGTH = 2;
const SUGGESTION_DEBOUNCE_MS = 250;

function buildDiscoveryUrl(searchQuery: string, specialty: string, date: string) {
  const params = new URLSearchParams();

  if (searchQuery.trim()) {
    params.set('q', searchQuery.trim());
  }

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

function buildSuggestionUrl(searchQuery: string) {
  const params = new URLSearchParams({ q: searchQuery.trim() });
  return `/therapists/suggestions?${params.toString()}`;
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

function getSuggestionTypeLabel(type: TherapistSuggestion['type']) {
  switch (type) {
    case 'therapist':
      return 'Therapist';
    case 'provider':
      return 'Provider';
    case 'specialty':
      return 'Specialty';
    case 'language':
      return 'Language';
    default:
      return 'Suggestion';
  }
}

function isBenefitFundingAvailable(summary: CurrentMemberBenefitSummary | null) {
  return Boolean(summary?.enrollment && summary.isCurrentlyActive && summary.sessionsRemaining > 0);
}

function getBenefitStatusMessage(summary: CurrentMemberBenefitSummary | null) {
  if (!summary?.enrollment) {
    return 'No active organization benefit is assigned to this context yet. You can still book personally/self-pay.';
  }

  if (!summary.isCurrentlyActive) {
    return 'Your organization benefit is inactive or outside its valid dates. You can still book personally/self-pay.';
  }

  if (summary.sessionsRemaining <= 0) {
    return 'Your organization benefit quota is exhausted. You can still book personally/self-pay.';
  }

  return `${summary.sessionsRemaining} organization benefit session(s) remaining.`;
}

export default function TherapistDiscoveryPage() {
  const { activeContext, orgContext } = useAuth();
  const currentContext = activeContext ?? orgContext;
  const canFindTherapists = getContextCapabilities(currentContext).findTherapists;
  const isConsumerOrgMemberContext = currentContext?.kind === 'consumer_org';
  const suggestionListId = 'therapist-search-suggestions';

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [bookingSlotId, setBookingSlotId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [therapists, setTherapists] = useState<DiscoverableTherapist[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [date, setDate] = useState(getLocalDateInputValue());
  const [suggestions, setSuggestions] = useState<TherapistSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [benefitSummary, setBenefitSummary] = useState<CurrentMemberBenefitSummary | null>(null);
  const [benefitLoading, setBenefitLoading] = useState(false);
  const [benefitError, setBenefitError] = useState('');
  const [selectedFundingType, setSelectedFundingType] = useState<BookingFundingType>('PERSONAL');
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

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
          buildDiscoveryUrl('', '', initialDate),
          {
            method: 'GET',
          }
        );

        if (!mounted) return;

        setTherapists(data.therapists);
        setDate(data.filters.date ?? initialDate);
        setSearchQuery(data.filters.q ?? '');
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

  useEffect(() => {
    let mounted = true;

    async function loadBenefitSummary() {
      if (!currentContext || !canFindTherapists || !isConsumerOrgMemberContext) {
        setBenefitSummary(null);
        setBenefitError('');
        setSelectedFundingType('PERSONAL');
        return;
      }

      try {
        setBenefitLoading(true);
        setBenefitError('');

        const data = await apiFetch<CurrentMemberBenefitSummaryResponse>('/benefits/me', {
          method: 'GET',
        });

        if (!mounted) return;

        setBenefitSummary(data.summary);
        setSelectedFundingType(
          isBenefitFundingAvailable(data.summary) ? 'ORG_BENEFIT' : 'PERSONAL'
        );
      } catch (err) {
        if (!mounted) return;

        setBenefitSummary(null);
        setSelectedFundingType('PERSONAL');

        if (err instanceof ApiError) {
          setBenefitError(getErrorMessage(err.code, err.message));
        } else if (err instanceof Error) {
          setBenefitError(err.message);
        } else {
          setBenefitError('Failed to load benefit funding status.');
        }
      } finally {
        if (mounted) {
          setBenefitLoading(false);
        }
      }
    }

    void loadBenefitSummary();

    return () => {
      mounted = false;
    };
  }, [currentContext, currentContext?.membershipId, canFindTherapists, isConsumerOrgMemberContext]);

  useEffect(() => {
    if (!canFindTherapists) {
      return;
    }

    const normalizedQuery = searchQuery.trim();

    if (normalizedQuery.length < MIN_SUGGESTION_QUERY_LENGTH) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      setActiveSuggestionIndex(-1);
      setSuggestionsLoading(false);
      return;
    }

    let mounted = true;
    const timeoutId = window.setTimeout(() => {
      setSuggestionsLoading(true);

      apiFetch<TherapistSuggestionsResponse>(buildSuggestionUrl(normalizedQuery), {
        method: 'GET',
      })
        .then((data) => {
          if (!mounted) return;

          setSuggestions(data.suggestions);
          setSuggestionsOpen(true);
          setActiveSuggestionIndex(data.suggestions.length > 0 ? 0 : -1);
        })
        .catch(() => {
          if (!mounted) return;

          setSuggestions([]);
          setSuggestionsOpen(true);
          setActiveSuggestionIndex(-1);
        })
        .finally(() => {
          if (mounted) {
            setSuggestionsLoading(false);
          }
        });
    }, SUGGESTION_DEBOUNCE_MS);

    return () => {
      mounted = false;
      window.clearTimeout(timeoutId);
    };
  }, [searchQuery, canFindTherapists]);

  useEffect(() => {
    function handleDocumentPointerDown(event: PointerEvent) {
      if (!searchContainerRef.current?.contains(event.target as Node)) {
        setSuggestionsOpen(false);
        setActiveSuggestionIndex(-1);
      }
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown);

    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown);
    };
  }, []);

  const specialtyOptions = useMemo(() => getUniqueSpecialties(therapists), [therapists]);
  const benefitFundingAvailable = isBenefitFundingAvailable(benefitSummary);
  const showSuggestions = suggestionsOpen && searchQuery.trim().length >= MIN_SUGGESTION_QUERY_LENGTH;
  const fundingDescription =
    selectedFundingType === 'ORG_BENEFIT'
      ? 'Your available organization benefit will be consumed only after this request is created.'
      : 'This request will be created as a personal/self-pay booking. Payment collection will be handled by the payment rollout.';

  async function runSearch(nextSearchQuery = searchQuery, nextSpecialty = specialty, nextDate = date) {
    const data = await apiFetch<TherapistDiscoveryResponse>(
      buildDiscoveryUrl(nextSearchQuery, nextSpecialty, nextDate),
      {
        method: 'GET',
      }
    );

    setTherapists(data.therapists);
    setSearchQuery(data.filters.q ?? nextSearchQuery);
    setSpecialty(data.filters.specialty ?? nextSpecialty);
  }

  function selectSuggestion(suggestion: TherapistSuggestion) {
    setSearchQuery(suggestion.value);
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
  }

  function handleSearchInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setSuggestionsOpen(false);
      setActiveSuggestionIndex(-1);
      return;
    }

    if (!showSuggestions) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestionIndex((current) => {
        if (suggestions.length === 0) return -1;
        return current >= suggestions.length - 1 ? 0 : current + 1;
      });
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestionIndex((current) => {
        if (suggestions.length === 0) return -1;
        return current <= 0 ? suggestions.length - 1 : current - 1;
      });
      return;
    }

    if (event.key === 'Enter' && activeSuggestionIndex >= 0) {
      event.preventDefault();
      const suggestion = suggestions[activeSuggestionIndex];

      if (suggestion) {
        selectSuggestion(suggestion);
      }
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (searching) {
      return;
    }

    try {
      setSearching(true);
      setError('');
      setSuccess('');
      setSuggestionsOpen(false);

      await runSearch();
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
      setSearchQuery('');
      setSpecialty('');
      setDate(nextDate);
      setSuggestions([]);
      setSuggestionsOpen(false);
      setActiveSuggestionIndex(-1);

      await runSearch('', '', nextDate);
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

    if (selectedFundingType === 'ORG_BENEFIT' && !benefitFundingAvailable) {
      setError('Organization benefit funding is not available. Choose personal/self-pay to continue.');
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
          bookingFundingType: selectedFundingType,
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
          .filter((therapist) => therapist.matchingAvailabilitySlots.length > 0)
      );

      if (selectedFundingType === 'ORG_BENEFIT' && benefitSummary) {
        const nextSessionsRemaining = Math.max(benefitSummary.sessionsRemaining - 1, 0);

        setBenefitSummary({
          ...benefitSummary,
          sessionsRemaining: nextSessionsRemaining,
          isCurrentlyActive: benefitSummary.isCurrentlyActive && nextSessionsRemaining > 0,
          enrollment: benefitSummary.enrollment
            ? {
                ...benefitSummary.enrollment,
                sessionsUsed: benefitSummary.enrollment.sessionsUsed + 1,
              }
            : null,
        });

        if (nextSessionsRemaining === 0) {
          setSelectedFundingType('PERSONAL');
        }
      }

      setSuccess(
        selectedFundingType === 'ORG_BENEFIT'
          ? 'Appointment request sent using your organization benefit. It is now waiting for therapist confirmation.'
          : 'Appointment request sent as a personal/self-pay booking. It is now waiting for therapist confirmation.'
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
            Therapist discovery and booking is available only to members.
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
        <form onSubmit={handleSearch} className="grid gap-4 xl:grid-cols-[1.25fr_1fr_0.85fr_auto]">
          <div ref={searchContainerRef} className="relative">
            <label htmlFor="therapist-search-query" className="text-sm text-[#6B5F53]">
              Therapist, provider, specialty, or language
            </label>
            <input
              id="therapist-search-query"
              type="text"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setSuggestionsOpen(true);
              }}
              onFocus={() => {
                if (searchQuery.trim().length >= MIN_SUGGESTION_QUERY_LENGTH) {
                  setSuggestionsOpen(true);
                }
              }}
              onKeyDown={handleSearchInputKeyDown}
              placeholder="Search by name, provider, specialty, language"
              role="combobox"
              aria-expanded={showSuggestions}
              aria-controls={suggestionListId}
              aria-autocomplete="list"
              aria-activedescendant={
                activeSuggestionIndex >= 0 && suggestions[activeSuggestionIndex]
                  ? `therapist-suggestion-${suggestions[activeSuggestionIndex].id}`
                  : undefined
              }
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            />

            {showSuggestions ? (
              <div
                id={suggestionListId}
                role="listbox"
                className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-[#E5DDD2] bg-white p-2 shadow-lg"
              >
                {suggestionsLoading ? (
                  <p className="px-3 py-2 text-sm text-[#7B6F63]">Loading suggestions...</p>
                ) : suggestions.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-[#7B6F63]">No suggestions found.</p>
                ) : (
                  suggestions.map((suggestion, index) => (
                    <button
                      key={suggestion.id}
                      id={`therapist-suggestion-${suggestion.id}`}
                      type="button"
                      role="option"
                      aria-selected={activeSuggestionIndex === index}
                      onMouseEnter={() => setActiveSuggestionIndex(index)}
                      onClick={() => selectSuggestion(suggestion)}
                      className={`w-full rounded-xl px-3 py-2 text-left transition ${
                        activeSuggestionIndex === index ? 'bg-[#F6F1E8]' : 'hover:bg-[#F6F1E8]'
                      }`}
                    >
                      <span className="block text-sm font-medium text-[#4A4036]">
                        {suggestion.label}
                      </span>
                      <span className="block text-xs text-[#7B6F63]">
                        {getSuggestionTypeLabel(suggestion.type)}
                        {suggestion.providerName ? ` • ${suggestion.providerName}` : ''}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>

          <div>
            <label htmlFor="therapist-specialty-filter" className="text-sm text-[#6B5F53]">
              Specialty
            </label>
            <input
              id="therapist-specialty-filter"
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
            <label htmlFor="therapist-date-filter" className="text-sm text-[#6B5F53]">
              Date
            </label>
            <input
              id="therapist-date-filter"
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

      {canFindTherapists ? (
        <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
          <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#4A4036]">Choose booking funding</h2>
              <p className="mt-1 text-sm text-[#7B6F63]">
                Pick how this appointment request should be funded before choosing a slot.
              </p>
            </div>
            {benefitLoading ? (
              <span className="rounded-full bg-[#F6F1E8] px-3 py-1 text-xs font-medium text-[#7B6F63]">
                Checking benefit...
              </span>
            ) : null}
          </div>

          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            <label
              className={`rounded-2xl border p-4 transition ${
                selectedFundingType === 'ORG_BENEFIT'
                  ? 'border-[#8B6B55] bg-[#F6F1E8]'
                  : 'border-[#E5DDD2] bg-white'
              } ${!benefitFundingAvailable ? 'opacity-70' : 'cursor-pointer'}`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="bookingFundingType"
                  value="ORG_BENEFIT"
                  checked={selectedFundingType === 'ORG_BENEFIT'}
                  onChange={() => setSelectedFundingType('ORG_BENEFIT')}
                  disabled={!benefitFundingAvailable}
                  className="mt-1"
                />
                <div>
                  <p className="font-semibold text-[#4A4036]">Use organization benefit</p>
                  <p className="mt-1 text-sm text-[#7B6F63]">
                    {isConsumerOrgMemberContext
                      ? getBenefitStatusMessage(benefitSummary)
                      : 'Organization benefit funding is available only inside a consumer organization member context.'}
                  </p>
                </div>
              </div>
            </label>

            <label
              className={`cursor-pointer rounded-2xl border p-4 transition ${
                selectedFundingType === 'PERSONAL'
                  ? 'border-[#8B6B55] bg-[#F6F1E8]'
                  : 'border-[#E5DDD2] bg-white'
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="bookingFundingType"
                  value="PERSONAL"
                  checked={selectedFundingType === 'PERSONAL'}
                  onChange={() => setSelectedFundingType('PERSONAL')}
                  className="mt-1"
                />
                <div>
                  <p className="font-semibold text-[#4A4036]">Book personally / self-pay</p>
                  <p className="mt-1 text-sm text-[#7B6F63]">
                    Always available for service-recipient accounts, including when organization quota is missing or exhausted.
                  </p>
                </div>
              </div>
            </label>
          </div>

          {benefitError ? (
            <p className="mt-3 text-sm text-[#9B4B4B]">
              {benefitError} Personal/self-pay booking is still available.
            </p>
          ) : null}

          <p className="mt-3 text-sm text-[#6B5F53]">{fundingDescription}</p>
        </section>
      ) : null}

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
            Try another search term, specialty, or date to find matching availability.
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
                            <p className="mt-1 text-xs font-medium text-[#8B6B55]">
                              Funding: {selectedFundingType === 'ORG_BENEFIT' ? 'Organization benefit' : 'Personal/self-pay'}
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