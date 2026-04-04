import type { SessionMode } from './therapist';

export type AvailabilitySlot = {
  id: string;
  orgId: string;
  therapistId: string;
  startsAt: string;
  endsAt: string;
  sessionMode: SessionMode;
  createdAt: string;
  updatedAt: string;
};

export type AvailabilitySlotResponse = {
  ok: boolean;
  slot: AvailabilitySlot;
};

export type AvailabilitySlotListResponse = {
  ok: boolean;
  slots: AvailabilitySlot[];
};

export type AvailabilitySlotPayload = {
  startsAt: string;
  endsAt: string;
  sessionMode: SessionMode;
};