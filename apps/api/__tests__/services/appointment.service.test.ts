import type { Knex } from 'knex';

jest.mock('crypto', () => ({
  randomUUID: jest.fn(() => '00000000-0000-4000-8000-000000000001'),
}));

jest.mock('../../src/db/knex', () => ({
  getDb: jest.fn(),
}));

jest.mock('../../src/models/availabilitySlot.model', () => ({
  getAvailabilitySlotByIdGlobalForUpdate: jest.fn(),
}));

jest.mock('../../src/services/availabilityRule.service', () => ({
  materializeGeneratedAvailabilitySlot: jest.fn(),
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
  findSlotBlockingAppointmentByAvailabilitySlotIdExcludingAppointment: jest.fn(),
  getAppointmentById: jest.fn(),
  getAppointmentByIdForUpdate: jest.fn(),
  getAppointmentByIdForMemberMembership: jest.fn(),
  getAppointmentDashboardItemById: jest.fn(),
  getAppointmentDashboardItemByIdForMemberMembership: jest.fn(),
  listAppointmentDashboardItemsForMemberMembership: jest.fn(),
  listAppointmentDashboardItemsForProviderOrg: jest.fn(),
  listAppointmentDashboardItemsForTherapist: jest.fn(),
  listProviderClientsForBookedAppointments: jest.fn(),
  updateAppointment: jest.fn(),
  updateAppointmentForMemberMembership: jest.fn(),
}));

jest.mock('../../src/models/appointmentRescheduleRequest.model', () => ({
  createAppointmentRescheduleRequest: jest.fn(),
  findOpenRescheduleRequestForAppointment: jest.fn(),
  getAppointmentRescheduleRequestByIdForUpdate: jest.fn(),
  listRescheduleRequestsForAppointment: jest.fn(),
  updateAppointmentRescheduleRequest: jest.fn(),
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

import { randomUUID } from 'crypto';
import { getDb } from '../../src/db/knex';
import { getAvailabilitySlotByIdGlobalForUpdate } from '../../src/models/availabilitySlot.model';
import { materializeGeneratedAvailabilitySlot } from '../../src/services/availabilityRule.service';
import {
  getTherapistById,
  getTherapistByMembershipId,
} from '../../src/models/therapist.model';
import { getMembershipById } from '../../src/models/membership.model';
import {
  createAppointment,
  findSlotBlockingAppointmentByAvailabilitySlotId,
  findSlotBlockingAppointmentByAvailabilitySlotIdExcludingAppointment,
  getAppointmentById,
  getAppointmentByIdForUpdate,
  updateAppointment,
} from '../../src/models/appointment.model';
import {
  createAppointmentRescheduleRequest,
  findOpenRescheduleRequestForAppointment,
  getAppointmentRescheduleRequestByIdForUpdate,
  listRescheduleRequestsForAppointment,
  updateAppointmentRescheduleRequest,
} from '../../src/models/appointmentRescheduleRequest.model';
import { acquireRedisLock, releaseRedisLock } from '../../src/lib/redisLock';
import { consumeBenefitEnrollmentForBooking } from '../../src/services/benefit.service';
import { invalidateTherapistDiscoveryCache } from '../../src/services/therapist.service';
import { writeAuditLog } from '../../src/services/auditLog.service';
import {
  acceptCurrentTherapistAppointmentReschedule,
  listCurrentMemberAppointmentRescheduleRequests,
  requestAppointment,
  requestCurrentMemberAppointmentReschedule,
  requestCurrentTherapistAppointmentReschedule,
} from '../../src/services/appointment.service';

const mockedRandomUUID = jest.mocked(randomUUID);
const mockedGetDb = jest.mocked(getDb);
const mockedGetAvailabilitySlotByIdGlobalForUpdate = jest.mocked(
  getAvailabilitySlotByIdGlobalForUpdate
);
const mockedMaterializeGeneratedAvailabilitySlot = jest.mocked(
  materializeGeneratedAvailabilitySlot
);
const mockedGetTherapistById = jest.mocked(getTherapistById);
const mockedGetTherapistByMembershipId = jest.mocked(getTherapistByMembershipId);
const mockedGetMembershipById = jest.mocked(getMembershipById);
const mockedCreateAppointment = jest.mocked(createAppointment);
const mockedFindSlotBlockingAppointmentByAvailabilitySlotId = jest.mocked(
  findSlotBlockingAppointmentByAvailabilitySlotId
);
const mockedFindSlotBlockingAppointmentByAvailabilitySlotIdExcludingAppointment =
  jest.mocked(findSlotBlockingAppointmentByAvailabilitySlotIdExcludingAppointment);
const mockedGetAppointmentById = jest.mocked(getAppointmentById);
const mockedGetAppointmentByIdForUpdate = jest.mocked(getAppointmentByIdForUpdate);
const mockedUpdateAppointment = jest.mocked(updateAppointment);
const mockedCreateAppointmentRescheduleRequest = jest.mocked(
  createAppointmentRescheduleRequest
);
const mockedFindOpenRescheduleRequestForAppointment = jest.mocked(
  findOpenRescheduleRequestForAppointment
);
const mockedGetAppointmentRescheduleRequestByIdForUpdate = jest.mocked(
  getAppointmentRescheduleRequestByIdForUpdate
);
const mockedListRescheduleRequestsForAppointment = jest.mocked(
  listRescheduleRequestsForAppointment
);
const mockedUpdateAppointmentRescheduleRequest = jest.mocked(
  updateAppointmentRescheduleRequest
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

function mockRandomUUID(value: string) {
  mockedRandomUUID.mockReturnValue(value as ReturnType<typeof randomUUID>);
}

const trx = {} as Knex.Transaction;

const APPOINTMENT_ID = '10000000-0000-4000-8000-000000000001';
const RESCHEDULE_REQUEST_ID = '20000000-0000-4000-8000-000000000001';

const lock = {
  key: 'lock:availability-slot:slot_1',
  token: 'token_1',
};

const futureStart = new Date(Date.now() + 60 * 60 * 1000);
const futureEnd = new Date(Date.now() + 2 * 60 * 60 * 1000);
const requestedStart = new Date(Date.now() + 3 * 60 * 60 * 1000);
const requestedEnd = new Date(Date.now() + 4 * 60 * 60 * 1000);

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

const requestedSlot = {
  id: 'slot_2',
  orgId: 'provider_org_1',
  therapistId: 'therapist_1',
  startsAt: requestedStart,
  endsAt: requestedEnd,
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
  selectedAt: new Date(Date.now() - 30 * 60 * 1000),
  createdAt: new Date(),
  updatedAt: new Date(),
  programName: 'Core plan',
  programDescription: null,
  programPriority: 0,
  quotaPeriodUnit: 'ANNUAL' as const,
  quotaPeriodAnchorMonth: 1,
  quotaPeriodAnchorDay: 1,
  rolloverPolicy: 'NO_ROLLOVER' as const,
  currentQuotaWindowId: 'quota_window_1',
  currentWindowStartsAt: new Date(Date.now() - 60 * 60 * 1000),
  currentWindowEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  currentWindowSessionsAllowed: 3,
  currentWindowSessionsUsed: 1,
  currentWindowSessionsRemaining: 2,
  memberUserId: 'member_user_1',
  memberEmail: 'member@example.com',
  memberFullName: 'Member One',
  sessionsRemaining: 2,
  isCurrentlyActive: true,
};

const appointment = {
  id: APPOINTMENT_ID,
  orgId: 'provider_org_1',
  therapistId: 'therapist_1',
  availabilitySlotId: 'slot_1',
  memberMembershipId: 'member_membership_1',
  recipientMembershipId: 'member_membership_1',
  benefitEnrollmentId: 'enrollment_1',
  bookingFundingType: 'ORG_BENEFIT' as const,
  sponsorOrgId: 'member_org_1',
  recipientUserId: 'member_user_1',
  paymentStatus: 'NOT_REQUIRED' as const,
  status: 'confirmed' as const,
  startsAt: futureStart,
  endsAt: futureEnd,
  sessionMode: 'virtual' as const,
  bookedAt: new Date(),
  cancelledAt: null,
  cancellationReason: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const openRescheduleRequest = {
  id: RESCHEDULE_REQUEST_ID,
  orgId: 'provider_org_1',
  appointmentId: APPOINTMENT_ID,
  oldAvailabilitySlotId: 'slot_1',
  requestedAvailabilitySlotId: 'slot_2',
  oldStartsAt: futureStart,
  oldEndsAt: futureEnd,
  requestedStartsAt: requestedStart,
  requestedEndsAt: requestedEnd,
  requestedSessionMode: 'virtual' as const,
  requestedByUserId: 'member_user_1',
  requestedByMembershipId: 'member_membership_1',
  responderUserId: null,
  responderMembershipId: null,
  status: 'requested' as const,
  responseReason: null,
  acceptedAt: null,
  declinedAt: null,
  cancelledAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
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

    mockRandomUUID(APPOINTMENT_ID);
    arrangeTransaction();

    mockedAcquireRedisLock.mockResolvedValue(lock);
    mockedGetAvailabilitySlotByIdGlobalForUpdate.mockResolvedValue(slot);
    mockedMaterializeGeneratedAvailabilitySlot.mockResolvedValue(null);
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
    const createdAppointment = await requestAppointment({
      memberOrgId: 'member_org_1',
      memberMembershipId: 'member_membership_1',
      availabilitySlotId: 'slot_1',
      bookingFundingType: 'ORG_BENEFIT',
    });

    expect(mockedAcquireRedisLock).toHaveBeenCalledWith(
      'lock:availability-slot:slot_1',
      {
        ttlMs: 10000,
        waitMs: 2500,
      }
    );

    expect(mockedGetAvailabilitySlotByIdGlobalForUpdate).toHaveBeenCalledWith(
      'slot_1',
      trx
    );

    expect(mockedMaterializeGeneratedAvailabilitySlot).not.toHaveBeenCalled();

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
      trx,
      APPOINTMENT_ID
    );

    expect(mockedCreateAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        id: APPOINTMENT_ID,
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
        targetId: APPOINTMENT_ID,
      }),
      trx
    );

    expect(mockedInvalidateTherapistDiscoveryCache).toHaveBeenCalledTimes(1);
    expect(mockedReleaseRedisLock).toHaveBeenCalledWith(lock);
    expect(createdAppointment).toEqual(
      expect.objectContaining({
        id: APPOINTMENT_ID,
      })
    );
  });

  it('materializes a generated availability slot when the concrete slot is not already stored', async () => {
    mockedGetAvailabilitySlotByIdGlobalForUpdate.mockResolvedValue(null);
    mockedMaterializeGeneratedAvailabilitySlot.mockResolvedValue(slot);

    await requestAppointment({
      memberOrgId: 'member_org_1',
      memberMembershipId: 'member_membership_1',
      availabilitySlotId: 'slot_1',
      bookingFundingType: 'PERSONAL',
    });

    expect(mockedMaterializeGeneratedAvailabilitySlot).toHaveBeenCalledWith(
      'slot_1',
      trx
    );

    expect(mockedCreateAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        availabilitySlotId: 'slot_1',
        bookingFundingType: 'PERSONAL',
      }),
      trx
    );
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

describe('appointment reschedule requests', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockRandomUUID(RESCHEDULE_REQUEST_ID);
    arrangeTransaction();

    mockedAcquireRedisLock.mockResolvedValue({
      key: 'lock:availability-slot:slot_2',
      token: 'token_2',
    });

    mockedGetAppointmentByIdForUpdate.mockResolvedValue(appointment);
    mockedGetAppointmentById.mockResolvedValue(appointment);
    mockedGetAvailabilitySlotByIdGlobalForUpdate.mockResolvedValue(requestedSlot);
    mockedMaterializeGeneratedAvailabilitySlot.mockResolvedValue(null);
    mockedFindSlotBlockingAppointmentByAvailabilitySlotIdExcludingAppointment.mockResolvedValue(
      null
    );
    mockedFindOpenRescheduleRequestForAppointment.mockResolvedValue(null);
    mockedCreateAppointmentRescheduleRequest.mockImplementation(async (input) => ({
      ...openRescheduleRequest,
      ...input,
      responderUserId: null,
      responderMembershipId: null,
      responseReason: null,
      acceptedAt: null,
      declinedAt: null,
      cancelledAt: null,
    }));
    mockedGetTherapistByMembershipId.mockResolvedValue(therapist);
  });

  it('allows the appointment recipient to request a reschedule for another same-therapist slot', async () => {
    const request = await requestCurrentMemberAppointmentReschedule({
      orgId: 'provider_org_1',
      userId: 'member_user_1',
      membershipId: 'member_membership_1',
      appointmentId: APPOINTMENT_ID,
      requestedAvailabilitySlotId: 'slot_2',
    });

    expect(mockedAcquireRedisLock).toHaveBeenCalledWith(
      'lock:availability-slot:slot_2',
      {
        ttlMs: 10000,
        waitMs: 2500,
      }
    );

    expect(mockedGetAppointmentByIdForUpdate).toHaveBeenCalledWith(
      'provider_org_1',
      APPOINTMENT_ID,
      trx
    );

    expect(mockedFindOpenRescheduleRequestForAppointment).toHaveBeenCalledWith(
      'provider_org_1',
      APPOINTMENT_ID,
      trx
    );

    expect(mockedGetAvailabilitySlotByIdGlobalForUpdate).toHaveBeenCalledWith(
      'slot_2',
      trx
    );

    expect(
      mockedFindSlotBlockingAppointmentByAvailabilitySlotIdExcludingAppointment
    ).toHaveBeenCalledWith('provider_org_1', 'slot_2', APPOINTMENT_ID, trx);

    expect(mockedCreateAppointmentRescheduleRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        id: RESCHEDULE_REQUEST_ID,
        orgId: 'provider_org_1',
        appointmentId: APPOINTMENT_ID,
        oldAvailabilitySlotId: 'slot_1',
        requestedAvailabilitySlotId: 'slot_2',
        oldStartsAt: futureStart,
        oldEndsAt: futureEnd,
        requestedStartsAt: requestedStart,
        requestedEndsAt: requestedEnd,
        requestedSessionMode: 'virtual',
        requestedByUserId: 'member_user_1',
        requestedByMembershipId: 'member_membership_1',
        status: 'requested',
      }),
      trx
    );

    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'provider_org_1',
        action: 'appointment_reschedule.requested',
        targetType: 'AppointmentRescheduleRequest',
        targetId: RESCHEDULE_REQUEST_ID,
      }),
      trx
    );

    expect(mockedReleaseRedisLock).toHaveBeenCalledWith({
      key: 'lock:availability-slot:slot_2',
      token: 'token_2',
    });

    expect(request).toEqual(
      expect.objectContaining({
        id: RESCHEDULE_REQUEST_ID,
        status: 'requested',
      })
    );
  });

  it('allows the assigned therapist to request a reschedule', async () => {
    await requestCurrentTherapistAppointmentReschedule({
      orgId: 'provider_org_1',
      userId: 'therapist_user_1',
      membershipId: 'therapist_membership_1',
      appointmentId: APPOINTMENT_ID,
      requestedAvailabilitySlotId: 'slot_2',
    });

    expect(mockedGetTherapistByMembershipId).toHaveBeenCalledWith(
      'provider_org_1',
      'therapist_membership_1',
      trx
    );

    expect(mockedCreateAppointmentRescheduleRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        requestedByUserId: 'therapist_user_1',
        requestedByMembershipId: 'therapist_membership_1',
      }),
      trx
    );

    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          requestedBy: 'therapist',
        }),
      }),
      trx
    );
  });

  it('blocks a reschedule request when another request is already open', async () => {
    mockedFindOpenRescheduleRequestForAppointment.mockResolvedValue(
      openRescheduleRequest
    );

    await expect(
      requestCurrentMemberAppointmentReschedule({
        orgId: 'provider_org_1',
        userId: 'member_user_1',
        membershipId: 'member_membership_1',
        appointmentId: APPOINTMENT_ID,
        requestedAvailabilitySlotId: 'slot_2',
      })
    ).rejects.toThrow('RESCHEDULE_REQUEST_ALREADY_OPEN');

    expect(mockedCreateAppointmentRescheduleRequest).not.toHaveBeenCalled();
    expect(mockedReleaseRedisLock).toHaveBeenCalled();
  });

  it('blocks requesting the same slot as the current appointment', async () => {
    await expect(
      requestCurrentMemberAppointmentReschedule({
        orgId: 'provider_org_1',
        userId: 'member_user_1',
        membershipId: 'member_membership_1',
        appointmentId: APPOINTMENT_ID,
        requestedAvailabilitySlotId: 'slot_1',
      })
    ).rejects.toThrow('RESCHEDULE_SLOT_UNCHANGED');

    expect(mockedCreateAppointmentRescheduleRequest).not.toHaveBeenCalled();
  });

  it('blocks requesting a slot for a different therapist', async () => {
    mockedGetAvailabilitySlotByIdGlobalForUpdate.mockResolvedValue({
      ...requestedSlot,
      therapistId: 'different_therapist_1',
    });

    await expect(
      requestCurrentMemberAppointmentReschedule({
        orgId: 'provider_org_1',
        userId: 'member_user_1',
        membershipId: 'member_membership_1',
        appointmentId: APPOINTMENT_ID,
        requestedAvailabilitySlotId: 'slot_2',
      })
    ).rejects.toThrow('RESCHEDULE_SLOT_THERAPIST_MISMATCH');

    expect(mockedCreateAppointmentRescheduleRequest).not.toHaveBeenCalled();
  });

  it('lists member reschedule requests only for the appointment recipient', async () => {
    mockedListRescheduleRequestsForAppointment.mockResolvedValue([
      openRescheduleRequest,
    ]);

    const requests = await listCurrentMemberAppointmentRescheduleRequests(
      'provider_org_1',
      'member_membership_1',
      APPOINTMENT_ID
    );

    expect(mockedGetAppointmentById).toHaveBeenCalledWith(
      'provider_org_1',
      APPOINTMENT_ID
    );
    expect(mockedListRescheduleRequestsForAppointment).toHaveBeenCalledWith(
      'provider_org_1',
      APPOINTMENT_ID
    );
    expect(requests).toEqual([openRescheduleRequest]);
  });

  it('accepts a member-requested reschedule by the assigned therapist and moves the original appointment', async () => {
    mockedGetAppointmentRescheduleRequestByIdForUpdate.mockResolvedValue(
      openRescheduleRequest
    );
    mockedUpdateAppointment.mockResolvedValue({
      ...appointment,
      availabilitySlotId: 'slot_2',
      startsAt: requestedStart,
      endsAt: requestedEnd,
    });
    mockedUpdateAppointmentRescheduleRequest.mockResolvedValue({
      ...openRescheduleRequest,
      status: 'accepted',
      responderUserId: 'therapist_user_1',
      responderMembershipId: 'therapist_membership_1',
      acceptedAt: new Date(),
      updatedAt: new Date(),
    });

    const accepted = await acceptCurrentTherapistAppointmentReschedule({
      orgId: 'provider_org_1',
      userId: 'therapist_user_1',
      membershipId: 'therapist_membership_1',
      appointmentId: APPOINTMENT_ID,
      requestId: RESCHEDULE_REQUEST_ID,
      reason: 'Works for me',
    });

    expect(mockedGetAppointmentRescheduleRequestByIdForUpdate).toHaveBeenCalledWith(
      'provider_org_1',
      RESCHEDULE_REQUEST_ID,
      trx
    );

    expect(mockedUpdateAppointment).toHaveBeenCalledWith(
      'provider_org_1',
      APPOINTMENT_ID,
      {
        availabilitySlotId: 'slot_2',
        startsAt: requestedStart,
        endsAt: requestedEnd,
        sessionMode: 'virtual',
      },
      trx
    );

    expect(mockedUpdateAppointmentRescheduleRequest).toHaveBeenCalledWith(
      'provider_org_1',
      RESCHEDULE_REQUEST_ID,
      expect.objectContaining({
        status: 'accepted',
        responderUserId: 'therapist_user_1',
        responderMembershipId: 'therapist_membership_1',
        responseReason: 'Works for me',
      }),
      trx
    );

    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'provider_org_1',
        action: 'appointment_reschedule.accepted',
        targetType: 'AppointmentRescheduleRequest',
        targetId: RESCHEDULE_REQUEST_ID,
        metadata: expect.objectContaining({
          appointmentId: APPOINTMENT_ID,
          previousAvailabilitySlotId: 'slot_1',
          requestedAvailabilitySlotId: 'slot_2',
          benefitEnrollmentId: 'enrollment_1',
          bookingFundingType: 'ORG_BENEFIT',
        }),
      }),
      trx
    );

    expect(mockedInvalidateTherapistDiscoveryCache).toHaveBeenCalledTimes(1);
    expect(accepted).toEqual(
      expect.objectContaining({
        status: 'accepted',
      })
    );
  });

  it('prevents the requester from accepting their own request', async () => {
    mockedGetAppointmentRescheduleRequestByIdForUpdate.mockResolvedValue(
      openRescheduleRequest
    );

    await expect(
      acceptCurrentTherapistAppointmentReschedule({
        orgId: 'provider_org_1',
        userId: 'member_user_1',
        membershipId: 'member_membership_1',
        appointmentId: APPOINTMENT_ID,
        requestId: RESCHEDULE_REQUEST_ID,
      })
    ).rejects.toThrow('FORBIDDEN');

    expect(mockedUpdateAppointment).not.toHaveBeenCalled();
  });
});