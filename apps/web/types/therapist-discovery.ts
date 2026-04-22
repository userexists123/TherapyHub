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
    specialty: string | null;
    date: string | null;
  };
};