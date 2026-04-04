import { randomUUID } from 'crypto';
import {
  createTherapist,
  getTherapistByMembershipId,
  updateTherapist,
  type Therapist,
  type TherapistProfilePatch,
} from '../models/therapist.model';
import type { SessionMode } from '../types/booking';

export type TherapistProfileInput = {
  fullName: string;
  bio: string | null;
  specialties: string[];
  languages: string[];
  sessionMode: SessionMode;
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