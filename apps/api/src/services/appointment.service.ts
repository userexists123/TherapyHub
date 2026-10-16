import type { Knex } from 'knex';
import { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import {
  createAppointment,
  getAppointmentById,
  getAppointmentByIdForMemberMembership,
  getAppointmentDashboardItemById,
  getAppointmentDashboardItemByIdForMemberMembership,
  listAppointmentDashboardItemsForMemberMembership,
  listAppointmentDashboardItemsForProviderOrg,
  listAppointmentDashboardItemsForTherapist,
  listProviderClientsForBookedAppointments,
  findSlotBlockingAppointmentByAvailabilitySlotId,
  updateAppointment,
  updateAppointmentForMemberMembership,
  type Appointment,
  type AppointmentDashboardItem,
  type ProviderClientSummary,
} from '../models/appointment.model';
import {
  acquireRedisLock,
  createAvailabilitySlotLockKey,
  releaseRedisLock,
} from '../lib/redisLock';
import {
  getTherapistById,
  getTherapistByMembershipId,
} from '../models/therapist.model';
import {
  consumeBenefitEnrollmentForBooking,
  releaseConsumedBenefitEnrollmentById,
} from './benefit.service';
import { getMembershipById } from '../models/membership.model';
import type { BookingFundingType } from '../types/booking';
import { invalidateTherapistDiscoveryCache } from './therapist.service';
import { writeAuditLog } from './auditLog.service';
import { publishAppointmentEvent } from '../realtime/publishers';
import {
  BOOKING_SLOT_LOCK_TTL_MS,
  BOOKING_SLOT_LOCK_WAIT_MS,
  isUniqueViolationForActiveSlot,
  resolveBookableAvailabilitySlotForUpdate,
} from './appointment.shared';

export type { RequestAppointmentRescheduleInput } from './appointmentReschedule.service';
export {
  requestCurrentMemberAppointmentReschedule,
  requestCurrentTherapistAppointmentReschedule,
  acceptCurrentMemberAppointmentReschedule,
  declineCurrentMemberAppointmentReschedule,
  cancelCurrentMemberAppointmentReschedule,
  acceptCurrentTherapistAppointmentReschedule,
  declineCurrentTherapistAppointmentReschedule,
  cancelCurrentTherapistAppointmentReschedule,
  listCurrentMemberAppointmentRescheduleRequests,
  listCurrentTherapistAppointmentRescheduleRequests,
} from './appointmentReschedule.service';

const MEMBER_CANCELLABLE_STATUSES = new Set(['pending', 'confirmed']);
const THERAPIST_PENDING_STATUS = 'pending';

export type RequestAppointmentInput = {
  memberOrgId: string;
  memberMembershipId: string;
  availabilitySlotId: string;
  bookingFundingType?: BookingFundingType;
};

export async function requestAppointment(
  input: RequestAppointmentInput
): Promise<Appointment> {
  const {
    memberOrgId,
    memberMembershipId,
    availabilitySlotId,
    bookingFundingType = 'PERSONAL',
  } = input;

  const lock = await acquireRedisLock(
    createAvailabilitySlotLockKey(availabilitySlotId),
    {
      ttlMs: BOOKING_SLOT_LOCK_TTL_MS,
      waitMs: BOOKING_SLOT_LOCK_WAIT_MS,
    }
  );

  if (!lock) {
    throw new Error('BOOKING_SLOT_LOCK_BUSY');
  }

  try {
    const appointment = await getDb().transaction(async (trx: Knex.Transaction) => {
      const slot = await resolveBookableAvailabilitySlotForUpdate(
        availabilitySlotId,
        trx
      );

      if (slot.endsAt <= new Date()) {
        throw new Error('APPOINTMENT_SLOT_NOT_BOOKABLE');
      }

      const therapist = await getTherapistById(slot.orgId, slot.therapistId, trx);

      if (!therapist) {
        throw new Error('THERAPIST_PROFILE_NOT_FOUND');
      }

      if (!therapist.isActive) {
        throw new Error('THERAPIST_PROFILE_INACTIVE');
      }

      const existing = await findSlotBlockingAppointmentByAvailabilitySlotId(
        slot.orgId,
        slot.id,
        trx
      );

      if (existing) {
        throw new Error('APPOINTMENT_SLOT_ALREADY_RESERVED');
      }

      const memberMembership = await getMembershipById(
        memberOrgId,
        memberMembershipId,
        trx
      );

      if (!memberMembership) {
        throw new Error('MEMBER_MEMBERSHIP_NOT_FOUND');
      }

      const appointmentId = randomUUID();

      const consumedEnrollment =
        bookingFundingType === 'ORG_BENEFIT'
          ? await consumeBenefitEnrollmentForBooking(
              memberOrgId,
              memberMembershipId,
              trx,
              appointmentId
            )
          : null;

      if (bookingFundingType === 'ORG_BENEFIT' && !consumedEnrollment) {
        throw new Error('BENEFIT_FUNDING_UNAVAILABLE');
      }

      const now = new Date();

      try {
        const createdAppointment = await createAppointment(
          {
            id: appointmentId,
            orgId: slot.orgId,
            therapistId: slot.therapistId,
            availabilitySlotId: slot.id,
            memberMembershipId,
            recipientMembershipId: memberMembership.id,
            benefitEnrollmentId: consumedEnrollment?.id ?? null,
            bookingFundingType,
            sponsorOrgId:
              bookingFundingType === 'ORG_BENEFIT'
                ? consumedEnrollment?.orgId ?? null
                : null,
            recipientUserId: memberMembership.userId,
            paymentStatus:
              bookingFundingType === 'ORG_BENEFIT' ? 'NOT_REQUIRED' : 'PENDING',
            status: 'pending',
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
            sessionMode: slot.sessionMode,
            bookedAt: now,
            createdAt: now,
            updatedAt: now,
          },
          trx
        );

        await writeAuditLog(
          {
            orgId: createdAppointment.orgId,
            actor: {
              userId: memberMembership.userId,
              membershipId: memberMembershipId,
            },
            action: 'appointment.created',
            targetType: 'Appointment',
            targetId: createdAppointment.id,
            metadata: {
              therapistId: createdAppointment.therapistId,
              availabilitySlotId: createdAppointment.availabilitySlotId,
              memberMembershipId: createdAppointment.memberMembershipId,
              recipientMembershipId: createdAppointment.recipientMembershipId,
              benefitEnrollmentId: createdAppointment.benefitEnrollmentId,
              bookingFundingType: createdAppointment.bookingFundingType,
              sponsorOrgId: createdAppointment.sponsorOrgId,
              recipientUserId: createdAppointment.recipientUserId,
              paymentStatus: createdAppointment.paymentStatus,
              status: createdAppointment.status,
              startsAt: createdAppointment.startsAt.toISOString(),
              endsAt: createdAppointment.endsAt.toISOString(),
              sessionMode: createdAppointment.sessionMode,
            },
          },
          trx
        );

        return createdAppointment;
      } catch (err) {
        if (isUniqueViolationForActiveSlot(err)) {
          throw new Error('APPOINTMENT_SLOT_ALREADY_RESERVED');
        }

        throw err;
      }
    });

    await invalidateTherapistDiscoveryCache();

    publishAppointmentEvent({
      type: 'appointment.requested',
      appointment,
      actor: {
        userId: appointment.recipientUserId,
        membershipId: memberMembershipId,
        orgId: memberOrgId,
      },
    });

    return appointment;
  } finally {
    await releaseRedisLock(lock);
  }
}


export async function listCurrentMemberAppointments(
  _memberOrgId: string,
  memberMembershipId: string
): Promise<AppointmentDashboardItem[]> {
  return listAppointmentDashboardItemsForMemberMembership(memberMembershipId);
}

export async function listCurrentTherapistAppointments(
  orgId: string,
  membershipId: string
): Promise<AppointmentDashboardItem[]> {
  const therapist = await getTherapistByMembershipId(orgId, membershipId);

  if (!therapist) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  return listAppointmentDashboardItemsForTherapist(orgId, therapist.id);
}

export async function listCurrentTherapistPendingRequests(
  orgId: string,
  membershipId: string
): Promise<AppointmentDashboardItem[]> {
  const appointments = await listCurrentTherapistAppointments(orgId, membershipId);

  return appointments.filter(
    (appointment) => appointment.status === THERAPIST_PENDING_STATUS
  );
}

export async function listCurrentProviderOrgAppointments(
  orgId: string
): Promise<AppointmentDashboardItem[]> {
  return listAppointmentDashboardItemsForProviderOrg(orgId);
}

export async function listCurrentProviderOrgClients(
  orgId: string
): Promise<ProviderClientSummary[]> {
  return listProviderClientsForBookedAppointments(orgId);
}

export async function confirmCurrentTherapistAppointment(
  orgId: string,
  membershipId: string,
  appointmentId: string
): Promise<AppointmentDashboardItem> {
  const result = await getDb().transaction(
    async (
      trx: Knex.Transaction
    ): Promise<{
      dashboardItem: AppointmentDashboardItem;
      updatedAppointment: Appointment;
    }> => {
      const therapist = await getTherapistByMembershipId(orgId, membershipId, trx);

      if (!therapist) {
        throw new Error('THERAPIST_PROFILE_NOT_FOUND');
      }

      const appointment = await getAppointmentById(orgId, appointmentId, trx);

      if (!appointment) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      if (appointment.therapistId !== therapist.id) {
        throw new Error('FORBIDDEN');
      }

      if (appointment.status !== 'pending') {
        throw new Error('APPOINTMENT_STATUS_INVALID');
      }

      const updated = await updateAppointment(
        orgId,
        appointmentId,
        {
          status: 'confirmed',
        },
        trx
      );

      if (!updated) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      await writeAuditLog(
        {
          orgId,
          actor: {
            userId: null,
            membershipId,
          },
          action: 'appointment.confirmed',
          targetType: 'Appointment',
          targetId: appointmentId,
          metadata: {
            therapistId: appointment.therapistId,
            memberMembershipId: appointment.memberMembershipId,
            recipientMembershipId: appointment.recipientMembershipId,
            availabilitySlotId: appointment.availabilitySlotId,
            previousStatus: appointment.status,
            status: updated.status,
          },
        },
        trx
      );

      const dashboardItem = await getAppointmentDashboardItemById(
        orgId,
        appointmentId,
        trx
      );

      if (!dashboardItem) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      return {
        dashboardItem,
        updatedAppointment: updated,
      };
    }
  );

  publishAppointmentEvent({
    type: 'appointment.confirmed',
    appointment: result.updatedAppointment,
    actor: {
      userId: null,
      membershipId,
      orgId,
    },
  });

  return result.dashboardItem;
}

export async function declineCurrentTherapistAppointment(
  orgId: string,
  membershipId: string,
  appointmentId: string
): Promise<AppointmentDashboardItem> {
  const result = await getDb().transaction(
    async (
      trx: Knex.Transaction
    ): Promise<{
      dashboardItem: AppointmentDashboardItem;
      updatedAppointment: Appointment;
    }> => {
      const therapist = await getTherapistByMembershipId(orgId, membershipId, trx);

      if (!therapist) {
        throw new Error('THERAPIST_PROFILE_NOT_FOUND');
      }

      const appointment = await getAppointmentById(orgId, appointmentId, trx);

      if (!appointment) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      if (appointment.therapistId !== therapist.id) {
        throw new Error('FORBIDDEN');
      }

      if (appointment.status !== 'pending') {
        throw new Error('APPOINTMENT_STATUS_INVALID');
      }

      await releaseConsumedBenefitEnrollmentById(
        appointment.benefitEnrollmentId,
        trx,
        appointment.id
      );

      const updated = await updateAppointment(
        orgId,
        appointmentId,
        {
          status: 'declined',
        },
        trx
      );

      if (!updated) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      await writeAuditLog(
        {
          orgId,
          actor: {
            userId: null,
            membershipId,
          },
          action: 'appointment.declined',
          targetType: 'Appointment',
          targetId: appointmentId,
          metadata: {
            therapistId: appointment.therapistId,
            memberMembershipId: appointment.memberMembershipId,
            recipientMembershipId: appointment.recipientMembershipId,
            availabilitySlotId: appointment.availabilitySlotId,
            benefitEnrollmentId: appointment.benefitEnrollmentId,
            bookingFundingType: appointment.bookingFundingType,
            sponsorOrgId: appointment.sponsorOrgId,
            previousStatus: appointment.status,
            status: updated.status,
          },
        },
        trx
      );

      const dashboardItem = await getAppointmentDashboardItemById(
        orgId,
        appointmentId,
        trx
      );

      if (!dashboardItem) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      return {
        dashboardItem,
        updatedAppointment: updated,
      };
    }
  );

  await invalidateTherapistDiscoveryCache();

  publishAppointmentEvent({
    type: 'appointment.declined',
    appointment: result.updatedAppointment,
    actor: {
      userId: null,
      membershipId,
      orgId,
    },
  });

  return result.dashboardItem;
}

export async function cancelCurrentMemberAppointment(
  _memberOrgId: string,
  memberMembershipId: string,
  appointmentId: string
): Promise<AppointmentDashboardItem> {
  const result = await getDb().transaction(
    async (
      trx: Knex.Transaction
    ): Promise<{
      dashboardItem: AppointmentDashboardItem;
      updatedAppointment: Appointment;
    }> => {
      const appointment = await getAppointmentByIdForMemberMembership(
        memberMembershipId,
        appointmentId,
        trx
      );

      if (!appointment) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      if (appointment.recipientMembershipId !== memberMembershipId) {
        throw new Error('FORBIDDEN');
      }

      if (!MEMBER_CANCELLABLE_STATUSES.has(appointment.status)) {
        throw new Error('APPOINTMENT_STATUS_INVALID');
      }

      await releaseConsumedBenefitEnrollmentById(
        appointment.benefitEnrollmentId,
        trx,
        appointment.id
      );

      const updated = await updateAppointmentForMemberMembership(
        memberMembershipId,
        appointmentId,
        {
          status: 'cancelled',
          cancelledAt: new Date(),
          cancellationReason: 'Cancelled by member',
        },
        trx
      );

      if (!updated) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      await writeAuditLog(
        {
          orgId: appointment.orgId,
          actor: {
            userId: appointment.recipientUserId,
            membershipId: memberMembershipId,
          },
          action: 'appointment.cancelled',
          targetType: 'Appointment',
          targetId: appointmentId,
          metadata: {
            therapistId: appointment.therapistId,
            memberMembershipId: appointment.memberMembershipId,
            recipientMembershipId: appointment.recipientMembershipId,
            availabilitySlotId: appointment.availabilitySlotId,
            benefitEnrollmentId: appointment.benefitEnrollmentId,
            bookingFundingType: appointment.bookingFundingType,
            sponsorOrgId: appointment.sponsorOrgId,
            previousStatus: appointment.status,
            status: updated.status,
            cancellationReason: 'Cancelled by member',
          },
        },
        trx
      );

      const dashboardItem = await getAppointmentDashboardItemByIdForMemberMembership(
        memberMembershipId,
        appointmentId,
        trx
      );

      if (!dashboardItem) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      return {
        dashboardItem,
        updatedAppointment: updated,
      };
    }
  );

  await invalidateTherapistDiscoveryCache();

  publishAppointmentEvent({
    type: 'appointment.cancelled',
    appointment: result.updatedAppointment,
    actor: {
      userId: result.updatedAppointment.recipientUserId,
      membershipId: memberMembershipId,
      orgId: _memberOrgId,
    },
  });

  return result.dashboardItem;
}
