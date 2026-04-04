import { randomUUID } from 'crypto';
import {
  createTherapist,
  getTherapistByMembershipId,
  updateTherapist,
  type Therapist,
  type TherapistProfilePatch,
} from '../models/therapist.model';
import {
  createAvailabilitySlot,
  deleteAvailabilitySlot,
  findOverlappingAvailabilitySlot,
  getAvailabilitySlotById,
  listAvailabilitySlotsForTherapist,
  updateAvailabilitySlot,
  type AvailabilitySlot,
} from '../models/availabilitySlot.model';
import type { SessionMode } from '../types/booking';

export type TherapistProfileInput = {
  fullName: string;
  bio: string | null;
  specialties: string[];
  languages: string[];
  sessionMode: SessionMode;
};

export type AvailabilitySlotInput = {
  startsAt: Date;
  endsAt: Date;
  sessionMode: SessionMode;
};

export type AvailabilitySlotRangeInput = {
  startsAt?: Date;
  endsAt?: Date;
};

export async function getCurrentTherapistProfile(
  orgId: string,
  membershipId: string
): Promise<Therapist | null> {
  return getTherapistByMembershipId(orgId, membershipId);
}

export async function createCurrentTherapistProfile(
  orgId: string,
  membershipId: string,
  input: TherapistProfileInput
): Promise<Therapist> {
  const existing = await getTherapistByMembershipId(orgId, membershipId);

  if (existing) {
    throw new Error('THERAPIST_PROFILE_ALREADY_EXISTS');
  }

  const now = new Date();

  return createTherapist({
    id: randomUUID(),
    orgId,
    membershipId,
    fullName: input.fullName,
    bio: input.bio,
    specialties: input.specialties,
    languages: input.languages,
    sessionMode: input.sessionMode,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });
}

export async function updateCurrentTherapistProfile(
  orgId: string,
  membershipId: string,
  patch: TherapistProfilePatch
): Promise<Therapist> {
  const existing = await getTherapistByMembershipId(orgId, membershipId);

  if (!existing) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  const updated = await updateTherapist(orgId, existing.id, patch);

  if (!updated) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  return updated;
}

async function requireCurrentTherapist(orgId: string, membershipId: string) {
  const therapist = await getTherapistByMembershipId(orgId, membershipId);

  if (!therapist) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  return therapist;
}

async function ensureNoAvailabilityOverlap(
  orgId: string,
  therapistId: string,
  input: AvailabilitySlotInput,
  excludeSlotId?: string
) {
  const overlapping = await findOverlappingAvailabilitySlot(
    orgId,
    therapistId,
    input.startsAt,
    input.endsAt,
    excludeSlotId
  );

  if (overlapping) {
    throw new Error('AVAILABILITY_SLOT_OVERLAP');
  }
}

export async function listCurrentTherapistAvailabilitySlots(
  orgId: string,
  membershipId: string,
  range: AvailabilitySlotRangeInput = {}
): Promise<AvailabilitySlot[]> {
  const therapist = await requireCurrentTherapist(orgId, membershipId);

  return listAvailabilitySlotsForTherapist(orgId, therapist.id, range);
}

export async function createCurrentTherapistAvailabilitySlot(
  orgId: string,
  membershipId: string,
  input: AvailabilitySlotInput
): Promise<AvailabilitySlot> {
  const therapist = await requireCurrentTherapist(orgId, membershipId);
  await ensureNoAvailabilityOverlap(orgId, therapist.id, input);

  const now = new Date();

  return createAvailabilitySlot({
    id: randomUUID(),
    orgId,
    therapistId: therapist.id,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    sessionMode: input.sessionMode,
    createdAt: now,
    updatedAt: now,
  });
}

export async function updateCurrentTherapistAvailabilitySlot(
  orgId: string,
  membershipId: string,
  slotId: string,
  input: AvailabilitySlotInput
): Promise<AvailabilitySlot> {
  const therapist = await requireCurrentTherapist(orgId, membershipId);
  const existing = await getAvailabilitySlotById(orgId, slotId);

  if (!existing || existing.therapistId !== therapist.id) {
    throw new Error('AVAILABILITY_SLOT_NOT_FOUND');
  }

  await ensureNoAvailabilityOverlap(orgId, therapist.id, input, slotId);

  const updated = await updateAvailabilitySlot(orgId, slotId, {
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    sessionMode: input.sessionMode,
  });

  if (!updated || updated.therapistId !== therapist.id) {
    throw new Error('AVAILABILITY_SLOT_NOT_FOUND');
  }

  return updated;
}

export async function deleteCurrentTherapistAvailabilitySlot(
  orgId: string,
  membershipId: string,
  slotId: string
): Promise<void> {
  const therapist = await requireCurrentTherapist(orgId, membershipId);
  const existing = await getAvailabilitySlotById(orgId, slotId);

  if (!existing || existing.therapistId !== therapist.id) {
    throw new Error('AVAILABILITY_SLOT_NOT_FOUND');
  }

  const deletedCount = await deleteAvailabilitySlot(orgId, slotId);

  if (!deletedCount) {
    throw new Error('AVAILABILITY_SLOT_NOT_FOUND');
  }
}