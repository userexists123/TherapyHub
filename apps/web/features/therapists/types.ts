import type { SessionMode } from '@/types/therapist';
import type {
  TherapistDiscoverySort,
  TherapistDiscoveryTimeOfDay,
  TherapistProviderTypeFilter,
} from '@/types/therapist-discovery';

export type DiscoveryFilters = {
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

export type RequestBookingResponse = {
  ok: boolean;
  appointment: {
    id: string;
  };
};
