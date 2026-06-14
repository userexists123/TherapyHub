jest.mock('crypto', () => ({
  randomUUID: jest.fn(() => 'generated-id-1'),
}));

jest.mock('../../src/models/therapist.model', () => ({
  createTherapist: jest.fn(),
  getTherapistByMembershipId: jest.fn(),
  listDiscoverableTherapistsAcrossProviderOrgs: jest.fn(),
  listTherapistSuggestions: jest.fn(),
  updateTherapist: jest.fn(),
}));

jest.mock('../../src/models/availabilitySlot.model', () => ({
  createAvailabilitySlot: jest.fn(),
  deleteAvailabilitySlot: jest.fn(),
  findOverlappingAvailabilitySlot: jest.fn(),
  getAvailabilitySlotById: jest.fn(),
  listAvailabilitySlotsForTherapist: jest.fn(),
  listAvailabilitySlotsForTherapistsGlobal: jest.fn(),
  updateAvailabilitySlot: jest.fn(),
}));

jest.mock('../../src/models/appointment.model', () => ({
  findSlotBlockingAppointmentByAvailabilitySlotId: jest.fn(),
  findOverlappingBlockingAppointmentForTherapist: jest.fn(),
}));

jest.mock('../../src/lib/cache', () => ({
  createCacheKey: jest.fn((prefix: string, parts: unknown[]) => {
    return `${prefix}:${parts.map((part) => encodeURIComponent(String(part))).join(':')}`;
  }),
  deleteCacheByPattern: jest.fn(),
  getJsonCache: jest.fn(),
  setJsonCache: jest.fn(),
}));

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: jest.fn(),
}));

jest.mock('../../src/services/availabilityRule.service', () => ({
  listGeneratedAvailabilityForTherapist: jest.fn(),
  listGeneratedAvailabilityForTherapistsGlobal: jest.fn(),
}));

import {
  createTherapist,
  getTherapistByMembershipId,
  listDiscoverableTherapistsAcrossProviderOrgs,
  listTherapistSuggestions,
  updateTherapist,
} from '../../src/models/therapist.model';
import {
  createAvailabilitySlot,
  deleteAvailabilitySlot,
  findOverlappingAvailabilitySlot,
  getAvailabilitySlotById,
  listAvailabilitySlotsForTherapist,
  listAvailabilitySlotsForTherapistsGlobal,
  updateAvailabilitySlot,
} from '../../src/models/availabilitySlot.model';
import {
  findSlotBlockingAppointmentByAvailabilitySlotId,
  findOverlappingBlockingAppointmentForTherapist,
} from '../../src/models/appointment.model';
import { deleteCacheByPattern, getJsonCache, setJsonCache } from '../../src/lib/cache';
import { writeAuditLog } from '../../src/services/auditLog.service';
import {
  listGeneratedAvailabilityForTherapist,
  listGeneratedAvailabilityForTherapistsGlobal,
} from '../../src/services/availabilityRule.service';
import {
  createCurrentTherapistAvailabilitySlot,
  createCurrentTherapistProfile,
  deleteCurrentTherapistAvailabilitySlot,
  discoverTherapists,
  getCurrentTherapistProfile,
  getTherapistSearchSuggestions,
  invalidateTherapistDiscoveryCache,
  listCurrentTherapistAvailabilitySlots,
  updateCurrentTherapistAvailabilitySlot,
  updateCurrentTherapistProfile,
} from '../../src/services/therapist.service';

const mockedCreateTherapist = jest.mocked(createTherapist);
const mockedGetTherapistByMembershipId = jest.mocked(getTherapistByMembershipId);
const mockedListDiscoverableTherapistsAcrossProviderOrgs = jest.mocked(
  listDiscoverableTherapistsAcrossProviderOrgs,
);
const mockedListTherapistSuggestions = jest.mocked(listTherapistSuggestions);
const mockedUpdateTherapist = jest.mocked(updateTherapist);

const mockedCreateAvailabilitySlot = jest.mocked(createAvailabilitySlot);
const mockedDeleteAvailabilitySlot = jest.mocked(deleteAvailabilitySlot);
const mockedFindOverlappingAvailabilitySlot = jest.mocked(findOverlappingAvailabilitySlot);
const mockedGetAvailabilitySlotById = jest.mocked(getAvailabilitySlotById);
const mockedListAvailabilitySlotsForTherapist = jest.mocked(listAvailabilitySlotsForTherapist);
const mockedListAvailabilitySlotsForTherapistsGlobal = jest.mocked(
  listAvailabilitySlotsForTherapistsGlobal,
);
const mockedUpdateAvailabilitySlot = jest.mocked(updateAvailabilitySlot);

const mockedFindSlotBlockingAppointmentByAvailabilitySlotId = jest.mocked(
  findSlotBlockingAppointmentByAvailabilitySlotId,
);
const mockedFindOverlappingBlockingAppointmentForTherapist = jest.mocked(
  findOverlappingBlockingAppointmentForTherapist,
);

const mockedDeleteCacheByPattern = jest.mocked(deleteCacheByPattern);
const mockedGetJsonCache = jest.mocked(getJsonCache);
const mockedSetJsonCache = jest.mocked(setJsonCache);
const mockedWriteAuditLog = jest.mocked(writeAuditLog);

const mockedListGeneratedAvailabilityForTherapist = jest.mocked(
  listGeneratedAvailabilityForTherapist,
);
const mockedListGeneratedAvailabilityForTherapistsGlobal = jest.mocked(
  listGeneratedAvailabilityForTherapistsGlobal,
);

const now = new Date('2026-06-15T08:00:00.000Z');

const auditLogEntry = {
  id: 'audit-log-1',
  orgId: 'provider-org-1',
  actorUserId: null,
  actorMembershipId: 'provider-membership-1',
  action: 'availability.created' as const,
  targetType: 'AvailabilitySlot' as const,
  targetId: 'slot-morning',
  metadata: {},
  createdAt: new Date('2026-06-15T08:00:00.000Z'),
};

const therapistOne = {
  id: 'therapist-1',
  orgId: 'provider-org-1',
  membershipId: 'provider-membership-1',
  fullName: 'Dr. Anaya Rao',
  bio: 'Supports anxiety, workplace stress, and burnout.',
  specialties: ['Anxiety', 'Stress'],
  languages: ['English', 'Hindi'],
  sessionMode: 'virtual' as const,
  city: 'Bengaluru',
  location: 'Indiranagar, Bengaluru',
  isActive: true,
  createdAt: new Date('2026-06-01T00:00:00.000Z'),
  updatedAt: new Date('2026-06-01T00:00:00.000Z'),
  organizationName: 'Calm Clinic',
  organizationType: 'clinic' as const,
  organizationKind: 'provider_org' as const,
};

const therapistTwo = {
  id: 'therapist-2',
  orgId: 'provider-org-2',
  membershipId: 'provider-membership-2',
  fullName: 'Dr. Zoya Menon',
  bio: 'Relationship and family therapy.',
  specialties: ['Relationships'],
  languages: ['English', 'Malayalam'],
  sessionMode: 'hybrid' as const,
  city: 'Kochi',
  location: 'Marine Drive, Kochi',
  isActive: true,
  createdAt: new Date('2026-06-01T00:00:00.000Z'),
  updatedAt: new Date('2026-06-01T00:00:00.000Z'),
  organizationName: 'Zoya Therapy',
  organizationType: 'solo' as const,
  organizationKind: 'solo_provider' as const,
};

const morningSlot = {
  id: 'slot-morning',
  orgId: 'provider-org-1',
  therapistId: 'therapist-1',
  startsAt: new Date('2026-06-20T05:30:00.000Z'),
  endsAt: new Date('2026-06-20T06:30:00.000Z'),
  sessionMode: 'virtual' as const,
  createdAt: new Date('2026-06-01T00:00:00.000Z'),
  updatedAt: new Date('2026-06-01T00:00:00.000Z'),
};

const eveningSlot = {
  id: 'slot-evening',
  orgId: 'provider-org-2',
  therapistId: 'therapist-2',
  startsAt: new Date('2026-06-20T13:30:00.000Z'),
  endsAt: new Date('2026-06-20T14:30:00.000Z'),
  sessionMode: 'hybrid' as const,
  createdAt: new Date('2026-06-01T00:00:00.000Z'),
  updatedAt: new Date('2026-06-01T00:00:00.000Z'),
};

describe('therapist.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(now);

    mockedGetJsonCache.mockResolvedValue(null);
    mockedSetJsonCache.mockResolvedValue(undefined);
    mockedDeleteCacheByPattern.mockResolvedValue(undefined);
    mockedWriteAuditLog.mockResolvedValue(auditLogEntry);

    mockedFindOverlappingBlockingAppointmentForTherapist.mockResolvedValue(null);
    mockedListGeneratedAvailabilityForTherapist.mockResolvedValue([]);
    mockedListGeneratedAvailabilityForTherapistsGlobal.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('profile management', () => {
    it('returns the current therapist profile for the active provider membership', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(therapistOne);

      const profile = await getCurrentTherapistProfile(
        'provider-org-1',
        'provider-membership-1',
      );

      expect(profile).toEqual(therapistOne);
      expect(mockedGetTherapistByMembershipId).toHaveBeenCalledWith(
        'provider-org-1',
        'provider-membership-1',
      );
    });

    it('creates a current therapist profile and invalidates discovery cache', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(null);
      mockedCreateTherapist.mockImplementation(async (input) => input);

      const profile = await createCurrentTherapistProfile(
        'provider-org-1',
        'provider-membership-1',
        {
          fullName: 'Dr. New Therapist',
          bio: 'Care profile.',
          specialties: ['Anxiety'],
          languages: ['English'],
          sessionMode: 'hybrid',
          city: 'Bengaluru',
          location: 'Whitefield, Bengaluru',
        },
      );

      expect(mockedCreateTherapist).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'generated-id-1',
          orgId: 'provider-org-1',
          membershipId: 'provider-membership-1',
          fullName: 'Dr. New Therapist',
          bio: 'Care profile.',
          specialties: ['Anxiety'],
          languages: ['English'],
          sessionMode: 'hybrid',
          city: 'Bengaluru',
          location: 'Whitefield, Bengaluru',
          isActive: true,
        }),
      );

      expect(profile).toEqual(
        expect.objectContaining({
          fullName: 'Dr. New Therapist',
          city: 'Bengaluru',
          location: 'Whitefield, Bengaluru',
        }),
      );

      expect(mockedDeleteCacheByPattern).toHaveBeenCalledWith('cache:therapist-discovery:*');
    });

    it('blocks duplicate therapist profile creation for the same membership', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(therapistOne);

      await expect(
        createCurrentTherapistProfile('provider-org-1', 'provider-membership-1', {
          fullName: 'Dr. Duplicate',
          bio: null,
          specialties: [],
          languages: [],
          sessionMode: 'virtual',
          city: null,
          location: null,
        }),
      ).rejects.toThrow('THERAPIST_PROFILE_ALREADY_EXISTS');

      expect(mockedCreateTherapist).not.toHaveBeenCalled();
      expect(mockedDeleteCacheByPattern).not.toHaveBeenCalled();
    });

    it('updates a current therapist profile and invalidates discovery cache', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(therapistOne);
      mockedUpdateTherapist.mockResolvedValue({
        ...therapistOne,
        city: 'Mumbai',
        location: 'Bandra, Mumbai',
      });

      const profile = await updateCurrentTherapistProfile(
        'provider-org-1',
        'provider-membership-1',
        {
          city: 'Mumbai',
          location: 'Bandra, Mumbai',
        },
      );

      expect(mockedUpdateTherapist).toHaveBeenCalledWith('provider-org-1', 'therapist-1', {
        city: 'Mumbai',
        location: 'Bandra, Mumbai',
      });

      expect(profile.city).toBe('Mumbai');
      expect(profile.location).toBe('Bandra, Mumbai');
      expect(mockedDeleteCacheByPattern).toHaveBeenCalledWith('cache:therapist-discovery:*');
    });
  });

  describe('discovery', () => {
    it('returns cached discovery results without querying the database again', async () => {
      const cachedResult = {
        therapists: [],
        pagination: {
          page: 1,
          pageSize: 12,
          total: 0,
          totalPages: 1,
          hasNextPage: false,
          hasPreviousPage: false,
        },
        sort: 'relevance' as const,
      };

      mockedGetJsonCache.mockResolvedValue(cachedResult);

      const result = await discoverTherapists('consumer-org-1', {
        query: 'anxiety',
      });

      expect(result).toEqual(cachedResult);
      expect(mockedListDiscoverableTherapistsAcrossProviderOrgs).not.toHaveBeenCalled();
      expect(mockedListAvailabilitySlotsForTherapistsGlobal).not.toHaveBeenCalled();
      expect(mockedListGeneratedAvailabilityForTherapistsGlobal).not.toHaveBeenCalled();
      expect(mockedSetJsonCache).not.toHaveBeenCalled();
    });

    it('passes advanced text filters to therapist discovery model and caches the filtered result', async () => {
      mockedListDiscoverableTherapistsAcrossProviderOrgs.mockResolvedValue([therapistOne]);
      mockedListAvailabilitySlotsForTherapistsGlobal.mockResolvedValue([]);
      mockedListGeneratedAvailabilityForTherapistsGlobal.mockResolvedValue([]);

      const result = await discoverTherapists('consumer-org-1', {
        query: 'Anaya',
        specialty: 'Anxiety',
        language: 'Hindi',
        sessionMode: 'virtual',
        providerType: 'provider_org',
        city: 'Bengaluru',
        page: 1,
        pageSize: 12,
        sort: 'relevance',
      });

      expect(mockedListDiscoverableTherapistsAcrossProviderOrgs).toHaveBeenCalledWith({
        query: 'Anaya',
        specialty: 'Anxiety',
        language: 'Hindi',
        sessionMode: 'virtual',
        providerType: 'provider_org',
        city: 'Bengaluru',
        limit: 1000,
        offset: 0,
      });

      expect(result.therapists).toHaveLength(1);
      expect(result.therapists[0]).toEqual(
        expect.objectContaining({
          id: 'therapist-1',
          fullName: 'Dr. Anaya Rao',
          matchingAvailabilitySlots: [],
          earliestAvailabilityAt: null,
        }),
      );

      expect(mockedSetJsonCache).toHaveBeenCalledWith(
        expect.stringContaining('cache:therapist-discovery:'),
        result,
        30,
      );
    });

    it('filters by date/time availability and removes therapists without matching available slots', async () => {
      mockedListDiscoverableTherapistsAcrossProviderOrgs.mockResolvedValue([
        therapistOne,
        therapistTwo,
      ]);
      mockedListAvailabilitySlotsForTherapistsGlobal.mockResolvedValue([
        morningSlot,
        eveningSlot,
      ]);
      mockedListGeneratedAvailabilityForTherapistsGlobal.mockResolvedValue([]);
      mockedFindSlotBlockingAppointmentByAvailabilitySlotId.mockImplementation(
        async (_orgId, slotId) => {
          if (slotId === 'slot-evening') {
            return { id: 'blocking-appointment-1' } as never;
          }

          return null;
        },
      );

      const result = await discoverTherapists('consumer-org-1', {
        startsAt: new Date('2026-06-20T00:00:00.000Z'),
        endsAt: new Date('2026-06-21T00:00:00.000Z'),
        timeOfDay: 'morning',
        availabilityOnly: true,
        page: 1,
        pageSize: 12,
        sort: 'earliest_availability',
      });

      expect(mockedListAvailabilitySlotsForTherapistsGlobal).toHaveBeenCalledWith(
        ['therapist-1', 'therapist-2'],
        {
          startsAt: new Date('2026-06-20T00:00:00.000Z'),
          endsAt: new Date('2026-06-21T00:00:00.000Z'),
        },
      );

      expect(mockedListGeneratedAvailabilityForTherapistsGlobal).toHaveBeenCalledWith(
        ['therapist-1', 'therapist-2'],
        {
          startsAt: new Date('2026-06-20T00:00:00.000Z'),
          endsAt: new Date('2026-06-21T00:00:00.000Z'),
        },
      );

      expect(mockedFindSlotBlockingAppointmentByAvailabilitySlotId).toHaveBeenCalledWith(
        'provider-org-1',
        'slot-morning',
      );

      expect(result.therapists).toHaveLength(1);
      expect(result.therapists[0]).toEqual(
        expect.objectContaining({
          id: 'therapist-1',
          earliestAvailabilityAt: morningSlot.startsAt.toISOString(),
          matchingAvailabilitySlots: [morningSlot],
        }),
      );

      expect(result.pagination).toEqual({
        page: 1,
        pageSize: 12,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      });
    });

    it('sorts by earliest availability and paginates large result sets', async () => {
      mockedListDiscoverableTherapistsAcrossProviderOrgs.mockResolvedValue([
        therapistTwo,
        therapistOne,
      ]);
      mockedListAvailabilitySlotsForTherapistsGlobal.mockResolvedValue([
        eveningSlot,
        morningSlot,
      ]);
      mockedListGeneratedAvailabilityForTherapistsGlobal.mockResolvedValue([]);
      mockedFindSlotBlockingAppointmentByAvailabilitySlotId.mockResolvedValue(null);

      const result = await discoverTherapists('consumer-org-1', {
        availabilityOnly: true,
        sort: 'earliest_availability',
        page: 1,
        pageSize: 1,
      });

      expect(result.therapists).toHaveLength(1);
      expect(result.therapists[0].id).toBe('therapist-1');
      expect(result.pagination).toEqual({
        page: 1,
        pageSize: 1,
        total: 2,
        totalPages: 2,
        hasNextPage: true,
        hasPreviousPage: false,
      });
    });

    it('sorts by therapist name when requested', async () => {
      mockedListDiscoverableTherapistsAcrossProviderOrgs.mockResolvedValue([
        therapistTwo,
        therapistOne,
      ]);
      mockedListAvailabilitySlotsForTherapistsGlobal.mockResolvedValue([]);
      mockedListGeneratedAvailabilityForTherapistsGlobal.mockResolvedValue([]);

      const result = await discoverTherapists('consumer-org-1', {
        sort: 'name',
      });

      expect(result.therapists.map((therapist) => therapist.fullName)).toEqual([
        'Dr. Anaya Rao',
        'Dr. Zoya Menon',
      ]);
    });

    it('delegates safe therapist search suggestions to the model', async () => {
      mockedListTherapistSuggestions.mockResolvedValue([
        {
          id: 'therapist:dr-anaya-rao:0',
          type: 'therapist',
          label: 'Dr. Anaya Rao',
          value: 'Dr. Anaya Rao',
          providerName: 'Calm Clinic',
        },
      ]);

      const suggestions = await getTherapistSearchSuggestions('ana', 8);

      expect(mockedListTherapistSuggestions).toHaveBeenCalledWith('ana', 8);
      expect(suggestions).toEqual([
        {
          id: 'therapist:dr-anaya-rao:0',
          type: 'therapist',
          label: 'Dr. Anaya Rao',
          value: 'Dr. Anaya Rao',
          providerName: 'Calm Clinic',
        },
      ]);
    });
  });

  describe('availability management and cache invalidation', () => {
    it('caches current therapist availability reads by range', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(therapistOne);
      mockedListAvailabilitySlotsForTherapist.mockResolvedValue([morningSlot]);
      mockedListGeneratedAvailabilityForTherapist.mockResolvedValue([]);

      const slots = await listCurrentTherapistAvailabilitySlots(
        'provider-org-1',
        'provider-membership-1',
        {
          startsAt: new Date('2026-06-20T00:00:00.000Z'),
          endsAt: new Date('2026-06-21T00:00:00.000Z'),
        },
      );

      expect(slots).toEqual([morningSlot]);
      expect(mockedListAvailabilitySlotsForTherapist).toHaveBeenCalledWith(
        'provider-org-1',
        'therapist-1',
        {
          startsAt: new Date('2026-06-20T00:00:00.000Z'),
          endsAt: new Date('2026-06-21T00:00:00.000Z'),
        },
      );

      expect(mockedListGeneratedAvailabilityForTherapist).toHaveBeenCalledWith(
        'provider-org-1',
        'therapist-1',
        {
          startsAt: new Date('2026-06-20T00:00:00.000Z'),
          endsAt: new Date('2026-06-21T00:00:00.000Z'),
        },
      );

      expect(mockedSetJsonCache).toHaveBeenCalledWith(
        expect.stringContaining('cache:therapist-availability:'),
        [morningSlot],
        30,
      );
    });

    it('creates availability, writes audit, and invalidates availability plus discovery caches', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(therapistOne);
      mockedFindOverlappingAvailabilitySlot.mockResolvedValue(null);
      mockedFindOverlappingBlockingAppointmentForTherapist.mockResolvedValue(null);
      mockedListGeneratedAvailabilityForTherapist.mockResolvedValue([]);
      mockedCreateAvailabilitySlot.mockImplementation(async (input) => input);

      const slot = await createCurrentTherapistAvailabilitySlot(
        'provider-org-1',
        'provider-membership-1',
        {
          startsAt: new Date('2026-06-22T09:00:00.000Z'),
          endsAt: new Date('2026-06-22T10:00:00.000Z'),
          sessionMode: 'virtual',
        },
      );

      expect(slot).toEqual(
        expect.objectContaining({
          id: 'generated-id-1',
          orgId: 'provider-org-1',
          therapistId: 'therapist-1',
          sessionMode: 'virtual',
        }),
      );

      expect(mockedFindOverlappingBlockingAppointmentForTherapist).toHaveBeenCalledWith(
        'provider-org-1',
        'therapist-1',
        new Date('2026-06-22T09:00:00.000Z'),
        new Date('2026-06-22T10:00:00.000Z'),
      );

      expect(mockedWriteAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId: 'provider-org-1',
          action: 'availability.created',
          targetType: 'AvailabilitySlot',
          targetId: 'generated-id-1',
        }),
      );

      expect(mockedDeleteCacheByPattern).toHaveBeenCalledWith(
        'cache:therapist-availability:provider-org-1:provider-membership-1:*',
      );
      expect(mockedDeleteCacheByPattern).toHaveBeenCalledWith('cache:therapist-discovery:*');
    });

    it('blocks overlapping availability slots', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(therapistOne);
      mockedFindOverlappingAvailabilitySlot.mockResolvedValue(morningSlot);

      await expect(
        createCurrentTherapistAvailabilitySlot('provider-org-1', 'provider-membership-1', {
          startsAt: morningSlot.startsAt,
          endsAt: morningSlot.endsAt,
          sessionMode: 'virtual',
        }),
      ).rejects.toThrow('AVAILABILITY_SLOT_OVERLAP');

      expect(mockedCreateAvailabilitySlot).not.toHaveBeenCalled();
      expect(mockedDeleteCacheByPattern).not.toHaveBeenCalled();
    });

    it('updates availability owned by the current therapist and invalidates discovery cache', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(therapistOne);
      mockedGetAvailabilitySlotById.mockResolvedValue(morningSlot);
      mockedFindOverlappingAvailabilitySlot.mockResolvedValue(null);
      mockedFindOverlappingBlockingAppointmentForTherapist.mockResolvedValue(null);
      mockedListGeneratedAvailabilityForTherapist.mockResolvedValue([]);
      mockedUpdateAvailabilitySlot.mockResolvedValue({
        ...morningSlot,
        startsAt: new Date('2026-06-20T06:00:00.000Z'),
        endsAt: new Date('2026-06-20T07:00:00.000Z'),
      });

      const updated = await updateCurrentTherapistAvailabilitySlot(
        'provider-org-1',
        'provider-membership-1',
        'slot-morning',
        {
          startsAt: new Date('2026-06-20T06:00:00.000Z'),
          endsAt: new Date('2026-06-20T07:00:00.000Z'),
          sessionMode: 'virtual',
        },
      );

      expect(updated.startsAt).toEqual(new Date('2026-06-20T06:00:00.000Z'));

      expect(mockedFindOverlappingBlockingAppointmentForTherapist).toHaveBeenCalledWith(
        'provider-org-1',
        'therapist-1',
        new Date('2026-06-20T06:00:00.000Z'),
        new Date('2026-06-20T07:00:00.000Z'),
      );

      expect(mockedWriteAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'availability.updated',
          targetId: 'slot-morning',
        }),
      );
      expect(mockedDeleteCacheByPattern).toHaveBeenCalledWith('cache:therapist-discovery:*');
    });

    it('does not update availability owned by another therapist', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(therapistOne);
      mockedGetAvailabilitySlotById.mockResolvedValue({
        ...morningSlot,
        therapistId: 'other-therapist',
      });

      await expect(
        updateCurrentTherapistAvailabilitySlot(
          'provider-org-1',
          'provider-membership-1',
          'slot-morning',
          {
            startsAt: new Date('2026-06-20T06:00:00.000Z'),
            endsAt: new Date('2026-06-20T07:00:00.000Z'),
            sessionMode: 'virtual',
          },
        ),
      ).rejects.toThrow('AVAILABILITY_SLOT_NOT_FOUND');

      expect(mockedUpdateAvailabilitySlot).not.toHaveBeenCalled();
    });

    it('deletes availability owned by the current therapist and invalidates discovery cache', async () => {
      mockedGetTherapistByMembershipId.mockResolvedValue(therapistOne);
      mockedGetAvailabilitySlotById.mockResolvedValue(morningSlot);
      mockedDeleteAvailabilitySlot.mockResolvedValue(1);

      await deleteCurrentTherapistAvailabilitySlot(
        'provider-org-1',
        'provider-membership-1',
        'slot-morning',
      );

      expect(mockedDeleteAvailabilitySlot).toHaveBeenCalledWith(
        'provider-org-1',
        'slot-morning',
      );
      expect(mockedWriteAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'availability.deleted',
          targetId: 'slot-morning',
        }),
      );
      expect(mockedDeleteCacheByPattern).toHaveBeenCalledWith('cache:therapist-discovery:*');
    });

    it('exposes a direct discovery cache invalidation helper', async () => {
      await invalidateTherapistDiscoveryCache();

      expect(mockedDeleteCacheByPattern).toHaveBeenCalledWith('cache:therapist-discovery:*');
    });
  });
});