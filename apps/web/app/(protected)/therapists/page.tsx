'use client';

import { KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { DiscoveryPagination } from '@/features/therapists/components/DiscoveryPagination';
import { TherapistCard } from '@/features/therapists/components/TherapistCard';
import { TherapistDiscoveryFilters } from '@/features/therapists/components/TherapistDiscoveryFilters';
import type { DiscoveryFilters, RequestBookingResponse } from '@/features/therapists/types';
import {
  buildDiscoveryQuery,
  buildSuggestionsQuery,
  DEFAULT_FILTERS,
  getDefaultBookingCalendarDate,
  hasActiveDiscoveryFilters,
  normalizeText,
} from '@/features/therapists/utils';
import { apiFetch, ApiError } from '@/lib/api';
import { getContextCapabilities } from '@/lib/context-capabilities';
import {
  addDaysToLocalDateInput,
  getBrowserTimeZone,
  getLocalDateInputValue,
} from '@/lib/date-time';
import { getErrorMessage } from '@/lib/error-messages';
import type { BookingFundingType } from '@/types/appointment';
import type { AvailabilitySlot } from '@/types/availability';
import type {
  DiscoverableTherapist,
  TherapistDiscoveryResponse,
  TherapistSuggestion,
  TherapistSuggestionsResponse,
} from '@/types/therapist-discovery';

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
              next[therapist.id] =
                filters.date || getDefaultBookingCalendarDate(therapist, todayDate);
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

  function handleSearchFocus() {
    if (suggestions.length > 0 || filters.q.trim()) {
      setSuggestionsOpen(true);
    }
  }

  function handleSearchBlur() {
    window.setTimeout(() => setSuggestionsOpen(false), 150);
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

  function updateSlotFundingType(slotId: string, fundingType: BookingFundingType) {
    setSelectedFundingTypeBySlotId((current) => ({
      ...current,
      [slotId]: fundingType,
    }));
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

  const hasActiveFilters = hasActiveDiscoveryFilters(filters);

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

      <TherapistDiscoveryFilters
        filters={filters}
        suggestions={suggestions}
        suggestionsLoading={suggestionsLoading}
        suggestionsOpen={suggestionsOpen}
        activeSuggestionIndex={activeSuggestionIndex}
        searchInputRef={searchInputRef}
        hasActiveFilters={hasActiveFilters}
        onUpdateFilters={updateFilters}
        onSearchFocus={handleSearchFocus}
        onSearchBlur={handleSearchBlur}
        onSearchKeyDown={handleSearchKeyDown}
        onSelectSuggestion={selectSuggestion}
        onResetFilters={resetFilters}
      />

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

            return (
              <TherapistCard
                key={therapist.id}
                therapist={therapist}
                bookingCalendarDate={bookingCalendarDate}
                todayDate={todayDate}
                bookingSlotId={bookingSlotId}
                selectedFundingTypeBySlotId={selectedFundingTypeBySlotId}
                onCalendarDateChange={updateTherapistCalendarDate}
                onMoveCalendar={moveTherapistCalendar}
                onFundingTypeChange={updateSlotFundingType}
                onRequestBooking={(slot, fundingType) => void requestBooking(slot, fundingType)}
              />
            );
          })}
        </div>
      )}

      {pagination && (
        <DiscoveryPagination
          pagination={pagination}
          onPageChange={(page) => updateFilters({ page }, false)}
        />
      )}
    </div>
  );
}
