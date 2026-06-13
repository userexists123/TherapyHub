import type { AvailabilitySlot } from './availability';
import type { TherapistProfile } from './therapist';
import type { OrganizationType } from './benefits';
import type { OrganizationKind } from './auth';

export type TherapistProviderTypeFilter = 'provider_org' | 'solo_provider';

export type TherapistDiscoverySort = 'relevance' | 'earliest_availability' | 'name';

export type TherapistDiscoveryTimeOfDay = 'morning' | 'afternoon' | 'evening';

export type DiscoverableTherapist = TherapistProfile & {
  organizationName: string;
  organizationType: OrganizationType;
  organizationKind: OrganizationKind;
  matchingAvailabilitySlots: AvailabilitySlot[];
  earliestAvailabilityAt: string | null;
};

export type TherapistDiscoveryPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type TherapistDiscoveryResponse = {
  ok: boolean;
  therapists: DiscoverableTherapist[];
  pagination: TherapistDiscoveryPagination;
  sort: TherapistDiscoverySort;
  filters: {
    q: string | null;
    specialty: string | null;
    language: string | null;
    sessionMode: string | null;
    providerType: TherapistProviderTypeFilter | null;
    city: string | null;
    date: string | null;
    timeOfDay: TherapistDiscoveryTimeOfDay | null;
    availabilityOnly: boolean;
  };
};

export type TherapistSuggestionType =
  | 'therapist'
  | 'provider'
  | 'specialty'
  | 'language'
  | 'city';

export type TherapistSuggestion = {
  id: string;
  type: TherapistSuggestionType;
  label: string;
  value: string;
  providerName?: string;
};

export type TherapistSuggestionsResponse = {
  ok: boolean;
  suggestions: TherapistSuggestion[];
};