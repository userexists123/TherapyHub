import {
  addDaysToLocalDateInput,
  getBrowserTimeZoneOffsetMinutes,
  getLocalDateInputForIso,
  getLocalWeekRangeForDateInput,
} from '@/lib/date-time';
import type { AvailabilitySlot } from '@/types/availability';
import type { SessionMode } from '@/types/therapist';
import type {
  DiscoverableTherapist,
  TherapistSuggestion,
} from '@/types/therapist-discovery';
import type { DiscoveryFilters } from './types';

export const DEFAULT_FILTERS: DiscoveryFilters = {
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

export function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

export function formatSessionMode(mode: SessionMode) {
  if (mode === 'in_person') return 'In person';
  if (mode === 'virtual') return 'Virtual';
  return 'Hybrid';
}

export function formatProviderType(therapist: DiscoverableTherapist) {
  return therapist.organizationKind === 'solo_provider'
    ? 'Solo therapist'
    : 'Provider organization';
}

export function buildDiscoveryQuery(filters: DiscoveryFilters) {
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

export function buildSuggestionsQuery(search: string) {
  const params = new URLSearchParams();
  const normalized = normalizeText(search);

  if (normalized) {
    params.set('q', normalized);
  }

  return params.toString();
}

export function getSuggestionIcon(type: TherapistSuggestion['type']) {
  if (type === 'therapist') return 'Therapist';
  if (type === 'provider') return 'Provider';
  if (type === 'specialty') return 'Specialty';
  if (type === 'language') return 'Language';
  return 'City';
}

export function sortSlotsByStartTime(slots: AvailabilitySlot[]) {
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

export function groupSlotsByLocalDate(slots: AvailabilitySlot[]) {
  return sortSlotsByStartTime(slots).reduce<Record<string, AvailabilitySlot[]>>(
    (acc, slot) => {
      const key = getLocalDateInputForIso(slot.startsAt);
      acc[key] = acc[key] ? [...acc[key], slot] : [slot];
      return acc;
    },
    {},
  );
}

export function getDefaultBookingCalendarDate(
  therapist: DiscoverableTherapist,
  fallbackDate: string,
) {
  if (therapist.earliestAvailabilityAt) {
    return getLocalDateInputForIso(therapist.earliestAvailabilityAt);
  }

  const firstSlot = sortSlotsByStartTime(therapist.matchingAvailabilitySlots)[0];

  if (firstSlot) {
    return getLocalDateInputForIso(firstSlot.startsAt);
  }

  return fallbackDate;
}

export function getCalendarWeekForDate(date: string) {
  const week = getLocalWeekRangeForDateInput(date);

  return {
    ...week,
    days: getDayLabels(week.startDate, week.endDate),
  };
}

export function hasActiveDiscoveryFilters(filters: DiscoveryFilters) {
  return (
    Boolean(normalizeText(filters.q)) ||
    Boolean(normalizeText(filters.specialty)) ||
    Boolean(normalizeText(filters.language)) ||
    Boolean(filters.sessionMode) ||
    Boolean(filters.providerType) ||
    Boolean(normalizeText(filters.city)) ||
    Boolean(filters.date) ||
    Boolean(filters.timeOfDay) ||
    filters.availabilityOnly ||
    filters.sort !== DEFAULT_FILTERS.sort
  );
}
