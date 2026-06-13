import { randomUUID } from 'crypto';
import {
  createTherapist,
  getTherapistByMembershipId,
  listDiscoverableTherapistsAcrossProviderOrgs,
  listTherapistSuggestions,
  updateTherapist,
  type DiscoverableTherapistRecord,
  type Therapist,
  type TherapistProfilePatch,
  type TherapistSuggestionRecord,
} from '../models/therapist.model';
import {
  createAvailabilitySlot,
  deleteAvailabilitySlot,
  findOverlappingAvailabilitySlot,
  getAvailabilitySlotById,
  listAvailabilitySlotsForTherapist,
  listAvailabilitySlotsForTherapistsGlobal,
  updateAvailabilitySlot,
  type AvailabilitySlot,
} from '../models/availabilitySlot.model';
import { findSlotBlockingAppointmentByAvailabilitySlotId } from '../models/appointment.model';
import { createCacheKey, deleteCacheByPattern, getJsonCache, setJsonCache } from '../lib/cache';
import type { SessionMode } from '../types/booking';
import { writeAuditLog } from './auditLog.service';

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

export type TherapistDiscoveryFilters = {
  query?: string;
  specialty?: string;
  startsAt?: Date;
  endsAt?: Date;
};

export type DiscoverableTherapist = DiscoverableTherapistRecord & {
  matchingAvailabilitySlots: AvailabilitySlot[];
};

const THERAPIST_DISCOVERY_CACHE_TTL_SECONDS = 30;
const THERAPIST_AVAILABILITY_CACHE_TTL_SECONDS = 30;
const THERAPIST_DISCOVERY_CACHE_PREFIX = 'cache:therapist-discovery';
const THERAPIST_AVAILABILITY_CACHE_PREFIX = 'cache:therapist-availability';

function normalizeSearchValue(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function dateCachePart(value?: Date) {
  return value ? value.toISOString() : null;
}

function createTherapistDiscoveryCacheKey(filters: TherapistDiscoveryFilters) {
  return createCacheKey(THERAPIST_DISCOVERY_CACHE_PREFIX, [
    filters.query ? normalizeSearchValue(filters.query) : null,
    filters.specialty ? normalizeSearchValue(filters.specialty) : null,
    dateCachePart(filters.startsAt),
    dateCachePart(filters.endsAt),
  ]);
}

function createTherapistAvailabilityCacheKey(
  orgId: string,
  membershipId: string,
  range: AvailabilitySlotRangeInput
) {
  return createCacheKey(THERAPIST_AVAILABILITY_CACHE_PREFIX, [
    orgId,
    membershipId,
    dateCachePart(range.startsAt),
    dateCachePart(range.endsAt),
  ]);
}

export async function invalidateTherapistDiscoveryCache(): Promise<void> {
  await deleteCacheByPattern(`${THERAPIST_DISCOVERY_CACHE_PREFIX}:*`);
}

async function invalidateCurrentTherapistAvailabilityCache(
  orgId: string,
  membershipId: string
): Promise<void> {
  await deleteCacheByPattern(
    `${THERAPIST_AVAILABILITY_CACHE_PREFIX}:${encodeURIComponent(orgId)}:${encodeURIComponent(
      membershipId
    )}:*`
  );
}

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

  const therapist = await createTherapist({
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

  await invalidateTherapistDiscoveryCache();

  return therapist;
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

  await invalidateTherapistDiscoveryCache();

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
  const cacheKey = createTherapistAvailabilityCacheKey(orgId, membershipId, range);
  const cachedSlots = await getJsonCache<AvailabilitySlot[]>(cacheKey);

  if (cachedSlots) {
    return cachedSlots;
  }

  const therapist = await requireCurrentTherapist(orgId, membershipId);
  const slots = await listAvailabilitySlotsForTherapist(orgId, therapist.id, range);

  await setJsonCache(cacheKey, slots, THERAPIST_AVAILABILITY_CACHE_TTL_SECONDS);

  return slots;
}

export async function createCurrentTherapistAvailabilitySlot(
  orgId: string,
  membershipId: string,
  input: AvailabilitySlotInput
): Promise<AvailabilitySlot> {
  const therapist = await requireCurrentTherapist(orgId, membershipId);
  await ensureNoAvailabilityOverlap(orgId, therapist.id, input);

  const now = new Date();

  const slot = await createAvailabilitySlot({
    id: randomUUID(),
    orgId,
    therapistId: therapist.id,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    sessionMode: input.sessionMode,
    createdAt: now,
    updatedAt: now,
  });

  await writeAuditLog({
    orgId,
    actor: {
      userId: null,
      membershipId,
    },
    action: 'availability.created',
    targetType: 'AvailabilitySlot',
    targetId: slot.id,
    metadata: {
      therapistId: therapist.id,
      startsAt: slot.startsAt.toISOString(),
      endsAt: slot.endsAt.toISOString(),
      sessionMode: slot.sessionMode,
    },
  });

  await Promise.all([
    invalidateCurrentTherapistAvailabilityCache(orgId, membershipId),
    invalidateTherapistDiscoveryCache(),
  ]);

  return slot;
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

  await writeAuditLog({
    orgId,
    actor: {
      userId: null,
      membershipId,
    },
    action: 'availability.updated',
    targetType: 'AvailabilitySlot',
    targetId: updated.id,
    metadata: {
      therapistId: therapist.id,
      previousStartsAt: existing.startsAt.toISOString(),
      previousEndsAt: existing.endsAt.toISOString(),
      previousSessionMode: existing.sessionMode,
      startsAt: updated.startsAt.toISOString(),
      endsAt: updated.endsAt.toISOString(),
      sessionMode: updated.sessionMode,
    },
  });

  await Promise.all([
    invalidateCurrentTherapistAvailabilityCache(orgId, membershipId),
    invalidateTherapistDiscoveryCache(),
  ]);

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

  await writeAuditLog({
    orgId,
    actor: {
      userId: null,
      membershipId,
    },
    action: 'availability.deleted',
    targetType: 'AvailabilitySlot',
    targetId: existing.id,
    metadata: {
      therapistId: therapist.id,
      startsAt: existing.startsAt.toISOString(),
      endsAt: existing.endsAt.toISOString(),
      sessionMode: existing.sessionMode,
    },
  });

  await Promise.all([
    invalidateCurrentTherapistAvailabilityCache(orgId, membershipId),
    invalidateTherapistDiscoveryCache(),
  ]);
}

export async function discoverTherapists(
  _memberOrgId: string,
  filters: TherapistDiscoveryFilters = {}
): Promise<DiscoverableTherapist[]> {
  const cacheKey = createTherapistDiscoveryCacheKey(filters);
  const cachedTherapists = await getJsonCache<DiscoverableTherapist[]>(cacheKey);

  if (cachedTherapists) {
    return cachedTherapists;
  }

  const therapists = await listDiscoverableTherapistsAcrossProviderOrgs({
    query: filters.query,
    specialty: filters.specialty,
  });

  if (!filters.startsAt || !filters.endsAt) {
    const result = therapists.map((therapist) => ({
      ...therapist,
      matchingAvailabilitySlots: [],
    }));

    await setJsonCache(cacheKey, result, THERAPIST_DISCOVERY_CACHE_TTL_SECONDS);

    return result;
  }

  const therapistIds = therapists.map((therapist) => therapist.id);

  if (therapistIds.length === 0) {
    await setJsonCache(cacheKey, [], THERAPIST_DISCOVERY_CACHE_TTL_SECONDS);
    return [];
  }

  const slots = await listAvailabilitySlotsForTherapistsGlobal(therapistIds, {
    startsAt: filters.startsAt,
    endsAt: filters.endsAt,
  });

  const now = new Date();

  const slotAvailabilityChecks = await Promise.all(
    slots.map(async (slot) => {
      if (slot.endsAt <= now) {
        return null;
      }

      const blockingAppointment = await findSlotBlockingAppointmentByAvailabilitySlotId(
        slot.orgId,
        slot.id
      );

      return blockingAppointment ? null : slot;
    })
  );

  const availableSlots = slotAvailabilityChecks.filter(
    (slot): slot is AvailabilitySlot => slot !== null
  );

  const slotsByTherapistId = new Map<string, AvailabilitySlot[]>();

  for (const slot of availableSlots) {
    const existingSlots = slotsByTherapistId.get(slot.therapistId) ?? [];
    existingSlots.push(slot);
    slotsByTherapistId.set(slot.therapistId, existingSlots);
  }

  const result = therapists
    .map((therapist) => ({
      ...therapist,
      matchingAvailabilitySlots: slotsByTherapistId.get(therapist.id) ?? [],
    }))
    .filter(
      (therapist) =>
        !filters.startsAt ||
        !filters.endsAt ||
        therapist.matchingAvailabilitySlots.length > 0
    );

  await setJsonCache(cacheKey, result, THERAPIST_DISCOVERY_CACHE_TTL_SECONDS);

  return result;
}

export async function getTherapistSearchSuggestions(
  query: string,
  limit = 8
): Promise<TherapistSuggestionRecord[]> {
  return listTherapistSuggestions(query, limit);
}