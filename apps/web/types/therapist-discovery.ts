import type { AvailabilitySlot } from './availability';
import type { TherapistProfile } from './therapist';
import type { OrganizationType } from './benefits';

export type DiscoverableTherapist = TherapistProfile & {
  organizationName: string;
  organizationType: OrganizationType;
  matchingAvailabilitySlots: AvailabilitySlot[];
};

export type TherapistDiscoveryResponse = {
  ok: boolean;
  therapists: DiscoverableTherapist[];
  filters: {
    q: string | null;
    specialty: string | null;
    date: string | null;
  };
};

export type TherapistSuggestionType = 'therapist' | 'provider' | 'specialty' | 'language';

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