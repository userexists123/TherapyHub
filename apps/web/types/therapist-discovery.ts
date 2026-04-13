import type { AvailabilitySlot } from './availability';
import type { TherapistProfile } from './therapist';

export type DiscoverableTherapist = TherapistProfile & {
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