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
  type TherapistProviderTypeFilter,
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
import {
  findOverlappingBlockingAppointmentForTherapist,
  findSlotBlockingAppointmentByAvailabilitySlotId,
} from '../models/appointment.model';
import {
  createCacheKey,
  deleteCacheByPattern,
  getJsonCache,
  setJsonCache,
} from '../lib/cache';
import type { SessionMode } from '../types/booking';
import { writeAuditLog } from './auditLog.service';
import {
  listGeneratedAvailabilityForTherapist,
  listGeneratedAvailabilityForTherapistsGlobal,
  type AvailabilityOccurrenceSlot,
} from './availabilityRule.service';
import { publishAvailabilityChanged } from '../realtime/publishers';

export type TherapistProfileInput = {
  fullName: string;
  bio: string | null;
  specialties: string[];
  languages: string[];
  sessionMode: SessionMode;
  city: string | null;
  location: string | null;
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

export type TherapistDiscoverySort =
  | 'relevance'
  | 'earliest_availability'
  | 'name';

export type TherapistDiscoveryTimeOfDay = 'morning' | 'afternoon' | 'evening';

export type TherapistDiscoveryFilters = {
  query?: string;
  specialty?: string;
  language?: string;
  sessionMode?: SessionMode;
  providerType?: TherapistProviderTypeFilter;
  city?: string;
  startsAt?: Date;
  endsAt?: Date;
  timeOfDay?: TherapistDiscoveryTimeOfDay;
  availabilityOnly?: boolean;
  page?: number;
  pageSize?: number;
  sort?: TherapistDiscoverySort;
};

export type DiscoverableTherapist = DiscoverableTherapistRecord & {
  matchingAvailabilitySlots: AvailabilityOccurrenceSlot[];
  earliestAvailabilityAt: string | null;
};

export type TherapistDiscoveryResult = {
  therapists: DiscoverableTherapist[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  sort: TherapistDiscoverySort;
};

const THERAPIST_DISCOVERY_CACHE_TTL_SECONDS = 30;
const THERAPIST_AVAILABILITY_CACHE_TTL_SECONDS = 30;
const THERAPIST_DISCOVERY_CACHE_PREFIX = 'cache:therapist-discovery';
const THERAPIST_AVAILABILITY_CACHE_PREFIX = 'cache:therapist-availability';
const DEFAULT_DISCOVERY_PAGE = 1;
const DEFAULT_DISCOVERY_PAGE_SIZE = 12;
const MAX_DISCOVERY_CANDIDATES = 1000;
const AVAILABILITY_LOOKAHEAD_DAYS = 30;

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
    filters.language ? normalizeSearchValue(filters.language) : null,
    filters.sessionMode ?? null,
    filters.providerType ?? null,
    filters.city ? normalizeSearchValue(filters.city) : null,
    dateCachePart(filters.startsAt),
    dateCachePart(filters.endsAt),
    filters.timeOfDay ?? null,
    filters.availabilityOnly ?? false,
    filters.page ?? DEFAULT_DISCOVERY_PAGE,
    filters.pageSize ?? DEFAULT_DISCOVERY_PAGE_SIZE,
    filters.sort ?? 'relevance',
  ]);
}

function createTherapistAvailabilityCacheKey(
  orgId: string,
  membershipId: string,
  range: AvailabilitySlotRangeInput,
) {
  return createCacheKey(THERAPIST_AVAILABILITY_CACHE_PREFIX, [
    orgId,
    membershipId,
    dateCachePart(range.startsAt),
    dateCachePart(range.endsAt),
  ]);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function getDiscoveryAvailabilityRange(filters: TherapistDiscoveryFilters) {
  if (filters.startsAt || filters.endsAt) {
    return {
      startsAt: filters.startsAt,
      endsAt: filters.endsAt,
    };
  }

  if (filters.availabilityOnly || filters.sort === 'earliest_availability') {
    const now = new Date();

    return {
      startsAt: now,
      endsAt: addDays(now, AVAILABILITY_LOOKAHEAD_DAYS),
    };
  }

  return {};
}

function getHourFromDate(date: Date) {
  return date.getUTCHours();
}

function slotMatchesTimeOfDay(
  slot: AvailabilityOccurrenceSlot,
  timeOfDay?: TherapistDiscoveryTimeOfDay,
) {
  if (!timeOfDay) {
    return true;
  }

  const hour = getHourFromDate(slot.startsAt);

  if (timeOfDay === 'morning') {
    return hour >= 5 && hour < 12;
  }

  if (timeOfDay === 'afternoon') {
    return hour >= 12 && hour < 17;
  }

  return hour >= 17 && hour < 23;
}

function slotMatchesSessionMode(
  slot: AvailabilityOccurrenceSlot,
  sessionMode?: SessionMode,
) {
  if (!sessionMode) {
    return true;
  }

  if (sessionMode === 'hybrid') {
    return slot.sessionMode === 'hybrid';
  }

  return slot.sessionMode === sessionMode || slot.sessionMode === 'hybrid';
}

function slotRangesOverlap(
  leftStartsAt: Date,
  leftEndsAt: Date,
  rightStartsAt: Date,
  rightEndsAt: Date,
) {
  return leftStartsAt < rightEndsAt && leftEndsAt > rightStartsAt;
}

function dedupeAvailabilitySlots(slots: AvailabilityOccurrenceSlot[]) {
  const slotsById = new Map<string, AvailabilityOccurrenceSlot>();

  for (const slot of slots) {
    const existing = slotsById.get(slot.id);

    if (!existing) {
      slotsById.set(slot.id, slot);
      continue;
    }

    const existingIsGenerated = 'isGenerated' in existing && existing.isGenerated;
    const nextIsGenerated = 'isGenerated' in slot && slot.isGenerated;

    if (existingIsGenerated && !nextIsGenerated) {
      slotsById.set(slot.id, slot);
    }
  }

  return [...slotsById.values()].sort(
    (left, right) => left.startsAt.getTime() - right.startsAt.getTime(),
  );
}

function therapistRelevanceScore(
  therapist: DiscoverableTherapistRecord,
  query?: string,
) {
  if (!query) {
    return 0;
  }

  const normalizedQuery = normalizeSearchValue(query);
  const fullName = normalizeSearchValue(therapist.fullName);
  const organizationName = normalizeSearchValue(therapist.organizationName);
  const city = therapist.city ? normalizeSearchValue(therapist.city) : '';
  const location = therapist.location
    ? normalizeSearchValue(therapist.location)
    : '';

  if (fullName === normalizedQuery) return 0;
  if (fullName.startsWith(normalizedQuery)) return 1;
  if (fullName.includes(normalizedQuery)) return 2;
  if (organizationName === normalizedQuery) return 3;
  if (organizationName.startsWith(normalizedQuery)) return 4;
  if (organizationName.includes(normalizedQuery)) return 5;

  const matchingSpecialtyIndex = therapist.specialties.findIndex((specialty) =>
    normalizeSearchValue(specialty).includes(normalizedQuery),
  );

  if (matchingSpecialtyIndex >= 0) {
    return 6 + matchingSpecialtyIndex;
  }

  const matchingLanguageIndex = therapist.languages.findIndex((language) =>
    normalizeSearchValue(language).includes(normalizedQuery),
  );

  if (matchingLanguageIndex >= 0) {
    return 20 + matchingLanguageIndex;
  }

  if (city && city.includes(normalizedQuery)) return 40;
  if (location && location.includes(normalizedQuery)) return 41;

  return 100;
}

function compareByEarliestAvailability(
  left: DiscoverableTherapist,
  right: DiscoverableTherapist,
) {
  if (!left.earliestAvailabilityAt && !right.earliestAvailabilityAt) {
    return left.fullName.localeCompare(right.fullName);
  }

  if (!left.earliestAvailabilityAt) {
    return 1;
  }

  if (!right.earliestAvailabilityAt) {
    return -1;
  }

  const dateDelta =
    new Date(left.earliestAvailabilityAt).getTime() -
    new Date(right.earliestAvailabilityAt).getTime();

  if (dateDelta !== 0) {
    return dateDelta;
  }

  return left.fullName.localeCompare(right.fullName);
}

function sortDiscoverableTherapists(
  therapists: DiscoverableTherapist[],
  filters: TherapistDiscoveryFilters,
) {
  const sort = filters.sort ?? 'relevance';

  if (sort === 'name') {
    return therapists.sort((left, right) =>
      left.fullName.localeCompare(right.fullName),
    );
  }

  if (sort === 'earliest_availability') {
    return therapists.sort(compareByEarliestAvailability);
  }

  return therapists.sort((left, right) => {
    const relevanceDelta =
      therapistRelevanceScore(left, filters.query) -
      therapistRelevanceScore(right, filters.query);

    if (relevanceDelta !== 0) {
      return relevanceDelta;
    }

    return compareByEarliestAvailability(left, right);
  });
}

function paginateDiscoverableTherapists(
  therapists: DiscoverableTherapist[],
  filters: TherapistDiscoveryFilters,
) {
  const page = filters.page ?? DEFAULT_DISCOVERY_PAGE;
  const pageSize = filters.pageSize ?? DEFAULT_DISCOVERY_PAGE_SIZE;
  const start = (page - 1) * pageSize;
  const end = start + pageSize;

  return therapists.slice(start, end);
}

export async function invalidateTherapistDiscoveryCache(): Promise<void> {
  await deleteCacheByPattern(`${THERAPIST_DISCOVERY_CACHE_PREFIX}:*`);
}

async function invalidateCurrentTherapistAvailabilityCache(
  orgId: string,
  membershipId: string,
): Promise<void> {
  await deleteCacheByPattern(
    `${THERAPIST_AVAILABILITY_CACHE_PREFIX}:${encodeURIComponent(
      orgId,
    )}:${encodeURIComponent(membershipId)}:*`,
  );
}

export async function createTherapistProfile(
  orgId: string,
  membershipId: string,
  input: TherapistProfileInput,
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
    city: input.city,
    location: input.location,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  await writeAuditLog({
    orgId,
    actor: {
      userId: null,
      membershipId,
    },
    action: 'therapist.created',
    targetType: 'Therapist',
    targetId: therapist.id,
    metadata: {
      fullName: therapist.fullName,
      specialties: therapist.specialties,
      languages: therapist.languages,
      sessionMode: therapist.sessionMode,
      city: therapist.city,
      location: therapist.location,
      isActive: therapist.isActive,
    },
  });

  await invalidateTherapistDiscoveryCache();

  return therapist;
}

export async function createCurrentTherapistProfile(
  orgId: string,
  membershipId: string,
  input: TherapistProfileInput,
): Promise<Therapist> {
  return createTherapistProfile(orgId, membershipId, input);
}

export async function getCurrentTherapistProfile(
  orgId: string,
  membershipId: string,
): Promise<Therapist | null> {
  return getTherapistByMembershipId(orgId, membershipId);
}

export async function updateCurrentTherapistProfile(
  orgId: string,
  membershipId: string,
  input: Partial<TherapistProfileInput> & { isActive?: boolean },
): Promise<Therapist> {
  const existing = await getTherapistByMembershipId(orgId, membershipId);

  if (!existing) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  const patch: TherapistProfilePatch = {
    ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
    ...(input.bio !== undefined ? { bio: input.bio } : {}),
    ...(input.specialties !== undefined
      ? { specialties: input.specialties }
      : {}),
    ...(input.languages !== undefined ? { languages: input.languages } : {}),
    ...(input.sessionMode !== undefined
      ? { sessionMode: input.sessionMode }
      : {}),
    ...(input.city !== undefined ? { city: input.city } : {}),
    ...(input.location !== undefined ? { location: input.location } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  };

  const updated = await updateTherapist(orgId, existing.id, patch);

  if (!updated) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  await writeAuditLog({
    orgId,
    actor: {
      userId: null,
      membershipId,
    },
    action: 'therapist.updated',
    targetType: 'Therapist',
    targetId: updated.id,
    metadata: {
      previous: {
        fullName: existing.fullName,
        bio: existing.bio,
        specialties: existing.specialties,
        languages: existing.languages,
        sessionMode: existing.sessionMode,
        city: existing.city,
        location: existing.location,
      },
      next: {
        fullName: updated.fullName,
        bio: updated.bio,
        specialties: updated.specialties,
        languages: updated.languages,
        sessionMode: updated.sessionMode,
        city: updated.city,
        location: updated.location,
      },
    },
  });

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
  excludeSlotId?: string,
) {
  const overlappingSlot = await findOverlappingAvailabilitySlot(
    orgId,
    therapistId,
    input.startsAt,
    input.endsAt,
    excludeSlotId,
  );

  if (overlappingSlot) {
    throw new Error('AVAILABILITY_SLOT_OVERLAP');
  }

  const generatedSlots = await listGeneratedAvailabilityForTherapist(
    orgId,
    therapistId,
    {
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    },
  );

  const overlappingGeneratedSlot = generatedSlots.find((slot) => {
    if (excludeSlotId && slot.id === excludeSlotId) {
      return false;
    }

    return slotRangesOverlap(
      input.startsAt,
      input.endsAt,
      slot.startsAt,
      slot.endsAt,
    );
  });

  if (overlappingGeneratedSlot) {
    throw new Error('AVAILABILITY_RULE_OVERLAP');
  }

  const overlappingAppointment = await findOverlappingBlockingAppointmentForTherapist(
    orgId,
    therapistId,
    input.startsAt,
    input.endsAt,
  );

  if (overlappingAppointment) {
    throw new Error('AVAILABILITY_APPOINTMENT_OVERLAP');
  }
}

export async function listCurrentTherapistAvailabilitySlots(
  orgId: string,
  membershipId: string,
  range: AvailabilitySlotRangeInput = {},
): Promise<AvailabilityOccurrenceSlot[]> {
  const cacheKey = createTherapistAvailabilityCacheKey(
    orgId,
    membershipId,
    range,
  );
  const cachedSlots = await getJsonCache<AvailabilityOccurrenceSlot[]>(cacheKey);

  if (cachedSlots) {
    return cachedSlots;
  }

  const therapist = await requireCurrentTherapist(orgId, membershipId);
  const [oneOffSlots, generatedSlots] = await Promise.all([
    listAvailabilitySlotsForTherapist(orgId, therapist.id, range),
    listGeneratedAvailabilityForTherapist(orgId, therapist.id, range),
  ]);
  const slots = dedupeAvailabilitySlots([...oneOffSlots, ...generatedSlots]);

  await setJsonCache(cacheKey, slots, THERAPIST_AVAILABILITY_CACHE_TTL_SECONDS);

  return slots;
}

export async function createCurrentTherapistAvailabilitySlot(
  orgId: string,
  membershipId: string,
  input: AvailabilitySlotInput,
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

  publishAvailabilityChanged({
    providerOrgId: orgId,
    therapistId: therapist.id,
    availabilitySlotId: slot.id,
    change: 'created',
    actor: { membershipId, orgId },
  });

  return slot;
}

export async function updateCurrentTherapistAvailabilitySlot(
  orgId: string,
  membershipId: string,
  slotId: string,
  input: AvailabilitySlotInput,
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

  publishAvailabilityChanged({
    providerOrgId: orgId,
    therapistId: therapist.id,
    availabilitySlotId: updated.id,
    change: 'updated',
    actor: { membershipId, orgId },
  });

  return updated;
}

export async function deleteCurrentTherapistAvailabilitySlot(
  orgId: string,
  membershipId: string,
  slotId: string,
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

  publishAvailabilityChanged({
    providerOrgId: orgId,
    therapistId: therapist.id,
    availabilitySlotId: existing.id,
    change: 'deleted',
    actor: { membershipId, orgId },
  });
}

async function getAvailableDiscoverySlots(
  therapists: DiscoverableTherapistRecord[],
  filters: TherapistDiscoveryFilters,
) {
  const range = getDiscoveryAvailabilityRange(filters);

  if (
    !range.startsAt &&
    !range.endsAt &&
    !filters.timeOfDay &&
    !filters.sessionMode
  ) {
    return new Map<string, AvailabilityOccurrenceSlot[]>();
  }

  const therapistIds = therapists.map((therapist) => therapist.id);

  if (therapistIds.length === 0) {
    return new Map<string, AvailabilityOccurrenceSlot[]>();
  }

  const [oneOffSlots, generatedSlots] = await Promise.all([
    listAvailabilitySlotsForTherapistsGlobal(therapistIds, range),
    listGeneratedAvailabilityForTherapistsGlobal(therapistIds, range),
  ]);
  const slots = dedupeAvailabilitySlots([...oneOffSlots, ...generatedSlots]);
  const now = new Date();

  const slotAvailabilityChecks = await Promise.all(
    slots.map(async (slot) => {
      if (slot.endsAt <= now) {
        return null;
      }

      if (!slotMatchesTimeOfDay(slot, filters.timeOfDay)) {
        return null;
      }

      if (!slotMatchesSessionMode(slot, filters.sessionMode)) {
        return null;
      }

      const blockingAppointment =
        await findSlotBlockingAppointmentByAvailabilitySlotId(
          slot.orgId,
          slot.id,
        );

      return blockingAppointment ? null : slot;
    }),
  );

  const availableSlots = slotAvailabilityChecks.filter(
    (slot): slot is AvailabilityOccurrenceSlot => slot !== null,
  );

  const slotsByTherapistId = new Map<string, AvailabilityOccurrenceSlot[]>();

  for (const slot of availableSlots) {
    const existingSlots = slotsByTherapistId.get(slot.therapistId) ?? [];
    existingSlots.push(slot);
    slotsByTherapistId.set(slot.therapistId, existingSlots);
  }

  for (const slotsForTherapist of slotsByTherapistId.values()) {
    slotsForTherapist.sort(
      (left, right) => left.startsAt.getTime() - right.startsAt.getTime(),
    );
  }

  return slotsByTherapistId;
}

export async function discoverTherapists(
  _memberOrgId: string,
  filters: TherapistDiscoveryFilters = {},
): Promise<TherapistDiscoveryResult> {
  const normalizedFilters: TherapistDiscoveryFilters = {
    ...filters,
    page: filters.page ?? DEFAULT_DISCOVERY_PAGE,
    pageSize: filters.pageSize ?? DEFAULT_DISCOVERY_PAGE_SIZE,
    sort: filters.sort ?? 'relevance',
  };

  const cacheKey = createTherapistDiscoveryCacheKey(normalizedFilters);
  const cachedResult = await getJsonCache<TherapistDiscoveryResult>(cacheKey);

  if (cachedResult) {
    return cachedResult;
  }

  const therapists = await listDiscoverableTherapistsAcrossProviderOrgs({
    query: normalizedFilters.query,
    specialty: normalizedFilters.specialty,
    language: normalizedFilters.language,
    sessionMode: normalizedFilters.sessionMode,
    providerType: normalizedFilters.providerType,
    city: normalizedFilters.city,
    limit: MAX_DISCOVERY_CANDIDATES,
    offset: 0,
  });

  const slotsByTherapistId = await getAvailableDiscoverySlots(
    therapists,
    normalizedFilters,
  );

  const shouldRequireAvailability =
    Boolean(normalizedFilters.availabilityOnly) ||
    Boolean(normalizedFilters.startsAt && normalizedFilters.endsAt) ||
    Boolean(normalizedFilters.timeOfDay);

  const enrichedTherapists = therapists
    .map((therapist) => {
      const matchingAvailabilitySlots =
        slotsByTherapistId.get(therapist.id) ?? [];

      return {
        ...therapist,
        matchingAvailabilitySlots,
        earliestAvailabilityAt:
          matchingAvailabilitySlots[0]?.startsAt.toISOString() ?? null,
      };
    })
    .filter(
      (therapist) =>
        !shouldRequireAvailability ||
        therapist.matchingAvailabilitySlots.length > 0,
    );

  const sortedTherapists = sortDiscoverableTherapists(
    enrichedTherapists,
    normalizedFilters,
  );
  const paginatedTherapists = paginateDiscoverableTherapists(
    sortedTherapists,
    normalizedFilters,
  );

  const total = sortedTherapists.length;
  const page = normalizedFilters.page ?? DEFAULT_DISCOVERY_PAGE;
  const pageSize = normalizedFilters.pageSize ?? DEFAULT_DISCOVERY_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const result: TherapistDiscoveryResult = {
    therapists: paginatedTherapists,
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
    sort: normalizedFilters.sort ?? 'relevance',
  };

  await setJsonCache(cacheKey, result, THERAPIST_DISCOVERY_CACHE_TTL_SECONDS);

  return result;
}

export async function getTherapistSearchSuggestions(
  query: string,
  limit = 8,
): Promise<TherapistSuggestionRecord[]> {
  return listTherapistSuggestions(query, limit);
}