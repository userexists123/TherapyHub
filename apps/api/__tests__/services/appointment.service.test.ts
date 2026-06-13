import type { Knex } from 'knex';

jest.mock('crypto', () => ({
  randomUUID: jest.fn(() => 'appointment_1'),
}));

jest.mock('../../src/db/knex', () => ({
  getDb: jest.fn(),
}));

jest.mock('../../src/models/availabilitySlot.model', () => ({
  getAvailabilitySlotByIdGlobalForUpdate: jest.fn(),
}));

jest.mock('../../src/models/therapist.model', () => ({
  getTherapistById: jest.fn(),
  getTherapistByMembershipId: jest.fn(),
}));

jest.mock('../../src/models/membership.model', () => ({
  getMembershipById: jest.fn(),
}));

jest.mock('../../src/models/appointment.model', () => ({
  createAppointment: jest.fn(),
  findSlotBlockingAppointmentByAvailabilitySlotId: jest.fn(),
}));

jest.mock('../../src/lib/redisLock', () => ({
  acquireRedisLock: jest.fn(),
  createAvailabilitySlotLockKey: jest.fn(
    (slotId: string) => `lock:availability-slot:${slotId}`
  ),
  releaseRedisLock: jest.fn(),
}));

jest.mock('../../src/services/benefit.service', () => ({
  consumeBenefitEnrollmentForBooking: jest.fn(),
  releaseConsumedBenefitEnrollmentById: jest.fn(),
}));

jest.mock('../../src/services/therapist.service', () => ({
  invalidateTherapistDiscoveryCache: jest.fn(),
}));

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: jest.fn(),
}));

import { getDb } from '../../src/db/knex';
import { getAvailabilitySlotByIdGlobalForUpdate } from '../../src/models/availabilitySlot.model';
import { getTherapistById } from '../../src/models/therapist.model';
import { getMembershipById } from '../../src/models/membership.model';
import {
  createAppointment,
  findSlotBlockingAppointmentByAvailabilitySlotId,
} from '../../src/models/appointment.model';
import { acquireRedisLock, releaseRedisLock } from '../../src/lib/redisLock';
import { consumeBenefitEnrollmentForBooking } from '../../src/services/benefit.service';
import { invalidateTherapistDiscoveryCache } from '../../src/services/therapist.service';
import { writeAuditLog } from '../../src/services/auditLog.service';
import { requestAppointment } from '../../src/services/appointment.service';

const mockedGetDb = jest.mocked(getDb);
const mockedGetAvailabilitySlotByIdGlobalForUpdate = jest.mocked(
  getAvailabilitySlotByIdGlobalForUpdate
);
const mockedGetTherapistById = jest.mocked(getTherapistById);
const mockedGetMembershipById = jest.mocked(getMembershipById);
const mockedCreateAppointment = jest.mocked(createAppointment);
const mockedFindSlotBlockingAppointmentByAvailabilitySlotId = jest.mocked(
  findSlotBlockingAppointmentByAvailabilitySlotId
);
const mockedAcquireRedisLock = jest.mocked(acquireRedisLock);
const mockedReleaseRedisLock = jest.mocked(releaseRedisLock);
const mockedConsumeBenefitEnrollmentForBooking = jest.mocked(
  consumeBenefitEnrollmentForBooking
);
const mockedInvalidateTherapistDiscoveryCache = jest.mocked(
  invalidateTherapistDiscoveryCache
);
const mockedWriteAuditLog = jest.mocked(writeAuditLog);

const trx = {} as Knex.Transaction;
const lock = { key: 'lock:availability-slot:slot_1', token: 'token_1' };

const futureStart = new Date(Date.now() + 60 * 60 * 1000);
const futureEnd = new Date(Date.now() + 2 * 60 * 60 * 1000);

const slot = {
  id: 'slot_1',
  orgId: 'provider_org_1',
  therapistId: 'therapist_1',
  startsAt: futureStart,
  endsAt: futureEnd,
  sessionMode: 'virtual' as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const therapist = {
  id: 'therapist_1',
  orgId: 'provider_org_1',
  membershipId: 'therapist_membership_1',
  fullName: 'Provider One',
  bio: null,
  specialties: [],
  languages: [],
  sessionMode: 'virtual' as const,
  city: null,
  location: null,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const memberMembership = {
  id: 'member_membership_1',
  orgId: 'member_org_1',
  userId: 'member_user_1',
  roles: ['Member' as const],
  createdAt: new Date(),
  updatedAt: new Date(),
};

const consumedEnrollment = {
  id: 'enrollment_1',
  orgId: 'member_org_1',
  programId: 'program_1',
  memberMembershipId: 'member_membership_1',
  sessionsAllowed: 3,
  sessionsUsed: 1,
  validFrom: new Date(Date.now() - 60 * 60 * 1000),
  validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  programName: 'Core plan',
  programDescription: null,
  memberUserId: 'member_user_1',
  memberEmail: 'member@example.com',
  memberFullName: 'Member One',
};

function arrangeTransaction() {
  mockedGetDb.mockReturnValue({
    transaction: jest.fn(async (handler: (transaction: Knex.Transaction) => unknown) =>
      handler(trx)
    ),
  } as never);
}

describe('requestAppointment', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    arrangeTransaction();

    mockedAcquireRedisLock.mockResolvedValue(lock);
    mockedGetAvailabilitySlotByIdGlobalForUpdate.mockResolvedValue(slot);
    mockedGetTherapistById.mockResolvedValue(therapist);
    mockedFindSlotBlockingAppointmentByAvailabilitySlotId.mockResolvedValue(null);
    mockedGetMembershipById.mockResolvedValue(memberMembership);
    mockedConsumeBenefitEnrollmentForBooking.mockResolvedValue(consumedEnrollment);

    mockedCreateAppointment.mockImplementation(async (input) => ({
      ...input,
      cancelledAt: null,
      cancellationReason: null,
    }));
  });

  it('books a slot inside a transaction, consumes quota, writes audit, invalidates cache, and releases the lock', async () => {
    const appointment = await requestAppointment({
      memberOrgId: 'member_org_1',
      memberMembershipId: 'member_membership_1',
      availabilitySlotId: 'slot_1',
      bookingFundingType: 'ORG_BENEFIT',
    });

    expect(mockedAcquireRedisLock).toHaveBeenCalledWith('lock:availability-slot:slot_1', {
      ttlMs: 10000,
      waitMs: 2500,
    });

    expect(mockedGetAvailabilitySlotByIdGlobalForUpdate).toHaveBeenCalledWith(
      'slot_1',
      trx
    );

    expect(mockedGetTherapistById).toHaveBeenCalledWith(
      'provider_org_1',
      'therapist_1',
      trx
    );

    expect(mockedFindSlotBlockingAppointmentByAvailabilitySlotId).toHaveBeenCalledWith(
      'provider_org_1',
      'slot_1',
      trx
    );

    expect(mockedGetMembershipById).toHaveBeenCalledWith(
      'member_org_1',
      'member_membership_1',
      trx
    );

    expect(mockedConsumeBenefitEnrollmentForBooking).toHaveBeenCalledWith(
      'member_org_1',
      'member_membership_1',
      trx
    );

    expect(mockedCreateAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'appointment_1',
        orgId: 'provider_org_1',
        therapistId: 'therapist_1',
        availabilitySlotId: 'slot_1',
        memberMembershipId: 'member_membership_1',
        recipientMembershipId: 'member_membership_1',
        benefitEnrollmentId: 'enrollment_1',
        bookingFundingType: 'ORG_BENEFIT',
        sponsorOrgId: 'member_org_1',
        recipientUserId: 'member_user_1',
        paymentStatus: 'NOT_REQUIRED',
        status: 'pending',
        startsAt: futureStart,
        endsAt: futureEnd,
        sessionMode: 'virtual',
      }),
      trx
    );

    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'provider_org_1',
        action: 'appointment.created',
        targetType: 'Appointment',
        targetId: 'appointment_1',
      }),
      trx
    );

    expect(mockedInvalidateTherapistDiscoveryCache).toHaveBeenCalledTimes(1);
    expect(mockedReleaseRedisLock).toHaveBeenCalledWith(lock);
    expect(appointment).toEqual(expect.objectContaining({ id: 'appointment_1' }));
  });

  it('blocks a slot that already has a blocking appointment and still releases the lock', async () => {
    mockedFindSlotBlockingAppointmentByAvailabilitySlotId.mockResolvedValue({
      id: 'existing_appointment_1',
    } as never);

    await expect(
      requestAppointment({
        memberOrgId: 'member_org_1',
        memberMembershipId: 'member_membership_1',
        availabilitySlotId: 'slot_1',
      })
    ).rejects.toThrow('APPOINTMENT_SLOT_ALREADY_RESERVED');

    expect(mockedCreateAppointment).not.toHaveBeenCalled();
    expect(mockedInvalidateTherapistDiscoveryCache).not.toHaveBeenCalled();
    expect(mockedReleaseRedisLock).toHaveBeenCalledWith(lock);
  });

  it('defaults omitted funding to a personal booking so benefit quota is never consumed accidentally', async () => {
    await requestAppointment({
      memberOrgId: 'member_org_1',
      memberMembershipId: 'member_membership_1',
      availabilitySlotId: 'slot_1',
    });

    expect(mockedConsumeBenefitEnrollmentForBooking).not.toHaveBeenCalled();
    expect(mockedCreateAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        benefitEnrollmentId: null,
        bookingFundingType: 'PERSONAL',
        sponsorOrgId: null,
        recipientMembershipId: 'member_membership_1',
        recipientUserId: 'member_user_1',
        paymentStatus: 'PENDING',
      }),
      trx
    );
  });

  it('stores personal booking metadata without consuming benefit quota when personal funding is selected', async () => {
    await requestAppointment({
      memberOrgId: 'member_org_1',
      memberMembershipId: 'member_membership_1',
      availabilitySlotId: 'slot_1',
      bookingFundingType: 'PERSONAL',
    });

    expect(mockedConsumeBenefitEnrollmentForBooking).not.toHaveBeenCalled();
    expect(mockedCreateAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        benefitEnrollmentId: null,
        bookingFundingType: 'PERSONAL',
        sponsorOrgId: null,
        recipientMembershipId: 'member_membership_1',
        recipientUserId: 'member_user_1',
        paymentStatus: 'PENDING',
      }),
      trx
    );
  });

  it('fails fast when the per-slot Redis lock cannot be acquired', async () => {
    mockedAcquireRedisLock.mockResolvedValue(null);

    await expect(
      requestAppointment({
        memberOrgId: 'member_org_1',
        memberMembershipId: 'member_membership_1',
        availabilitySlotId: 'slot_1',
      })
    ).rejects.toThrow('BOOKING_SLOT_LOCK_BUSY');

    expect(mockedGetDb).not.toHaveBeenCalled();
    expect(mockedReleaseRedisLock).not.toHaveBeenCalled();
  });
});