import type { Knex } from 'knex';
import { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import {
  getAppointmentById,
  getAppointmentByIdForUpdate,
  findSlotBlockingAppointmentByAvailabilitySlotIdExcludingAppointment,
  updateAppointment,
  type Appointment,
} from '../models/appointment.model';
import {
  createAppointmentRescheduleRequest,
  findOpenRescheduleRequestForAppointment,
  getAppointmentRescheduleRequestByIdForUpdate,
  listRescheduleRequestsForAppointment,
  updateAppointmentRescheduleRequest,
  type AppointmentRescheduleRequest,
} from '../models/appointmentRescheduleRequest.model';
import {
  acquireRedisLock,
  createAvailabilitySlotLockKey,
  releaseRedisLock,
} from '../lib/redisLock';
import { getTherapistByMembershipId } from '../models/therapist.model';
import { invalidateTherapistDiscoveryCache } from './therapist.service';
import { writeAuditLog } from './auditLog.service';
import {
  publishAppointmentEvent,
  publishNotification,
} from '../realtime/publishers';
import {
  BOOKING_SLOT_LOCK_TTL_MS,
  BOOKING_SLOT_LOCK_WAIT_MS,
  isUniqueViolationForActiveSlot,
  resolveBookableAvailabilitySlotForUpdate,
} from './appointment.shared';

const RESCHEDULABLE_APPOINTMENT_STATUSES = new Set(['pending', 'confirmed']);

function isOpenRescheduleUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }

  const error = err as {
    code?: string;
    constraint?: string;
    message?: string;
  };

  return (
    error.code === '23505' &&
    (error.constraint ===
      'appointment_reschedule_request_one_open_per_appointment_idx' ||
      error.message?.includes(
        'appointment_reschedule_request_one_open_per_appointment_idx'
      ) === true)
  );
}

function isAppointmentRequester(
  appointment: Appointment,
  membershipId: string
): boolean {
  return appointment.recipientMembershipId === membershipId;
}

async function assertRequestedSlotCanReceiveReschedule(
  appointment: Appointment,
  requestedAvailabilitySlotId: string,
  trx: Knex.Transaction
) {
  if (requestedAvailabilitySlotId === appointment.availabilitySlotId) {
    throw new Error('RESCHEDULE_SLOT_UNCHANGED');
  }

  const requestedSlot = await resolveBookableAvailabilitySlotForUpdate(
    requestedAvailabilitySlotId,
    trx
  );

  if (requestedSlot.endsAt <= new Date()) {
    throw new Error('APPOINTMENT_SLOT_NOT_BOOKABLE');
  }

  if (requestedSlot.orgId !== appointment.orgId) {
    throw new Error('RESCHEDULE_SLOT_PROVIDER_MISMATCH');
  }

  if (requestedSlot.therapistId !== appointment.therapistId) {
    throw new Error('RESCHEDULE_SLOT_THERAPIST_MISMATCH');
  }

  const blockingAppointment =
    await findSlotBlockingAppointmentByAvailabilitySlotIdExcludingAppointment(
      requestedSlot.orgId,
      requestedSlot.id,
      appointment.id,
      trx
    );

  if (blockingAppointment) {
    throw new Error('APPOINTMENT_SLOT_ALREADY_RESERVED');
  }

  return requestedSlot;
}

function publishRescheduleNotification(input: {
  appointment: Appointment;
  title: string;
  message: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  actorUserId?: string | null;
  actorMembershipId?: string | null;
  actorOrgId?: string | null;
}) {
  publishNotification({
    userId: input.appointment.recipientUserId,
    providerOrgId: input.appointment.orgId,
    therapistId: input.appointment.therapistId,
    appointmentId: input.appointment.id,
    title: input.title,
    message: input.message,
    tone: input.tone ?? 'info',
    href: `/appointments/${input.appointment.id}`,
    actor: {
      userId: input.actorUserId ?? null,
      membershipId: input.actorMembershipId ?? null,
      orgId: input.actorOrgId ?? null,
    },
  });
}

async function createRescheduleRequestForAppointment(input: {
  orgId: string;
  userId: string;
  requesterMembershipId: string;
  appointmentId: string;
  requestedAvailabilitySlotId: string;
  requesterKind: 'member' | 'therapist';
}): Promise<AppointmentRescheduleRequest> {
  const lock = await acquireRedisLock(
    createAvailabilitySlotLockKey(input.requestedAvailabilitySlotId),
    {
      ttlMs: BOOKING_SLOT_LOCK_TTL_MS,
      waitMs: BOOKING_SLOT_LOCK_WAIT_MS,
    }
  );

  if (!lock) {
    throw new Error('BOOKING_SLOT_LOCK_BUSY');
  }

  try {
    const result = await getDb().transaction(
      async (trx: Knex.Transaction): Promise<{
        request: AppointmentRescheduleRequest;
        appointment: Appointment;
      }> => {
        const appointment = await getAppointmentByIdForUpdate(
          input.orgId,
          input.appointmentId,
          trx
        );

        if (!appointment) {
          throw new Error('APPOINTMENT_NOT_FOUND');
        }

        if (!RESCHEDULABLE_APPOINTMENT_STATUSES.has(appointment.status)) {
          throw new Error('APPOINTMENT_STATUS_INVALID');
        }

        if (input.requesterKind === 'member') {
          if (!isAppointmentRequester(appointment, input.requesterMembershipId)) {
            throw new Error('FORBIDDEN');
          }
        } else {
          const therapist = await getTherapistByMembershipId(
            input.orgId,
            input.requesterMembershipId,
            trx
          );

          if (!therapist) {
            throw new Error('THERAPIST_PROFILE_NOT_FOUND');
          }

          if (appointment.therapistId !== therapist.id) {
            throw new Error('FORBIDDEN');
          }
        }

        const existingRequest = await findOpenRescheduleRequestForAppointment(
          input.orgId,
          input.appointmentId,
          trx
        );

        if (existingRequest) {
          throw new Error('RESCHEDULE_REQUEST_ALREADY_OPEN');
        }

        const requestedSlot = await assertRequestedSlotCanReceiveReschedule(
          appointment,
          input.requestedAvailabilitySlotId,
          trx
        );

        const now = new Date();

        try {
          const created = await createAppointmentRescheduleRequest(
            {
              id: randomUUID(),
              orgId: appointment.orgId,
              appointmentId: appointment.id,
              oldAvailabilitySlotId: appointment.availabilitySlotId,
              requestedAvailabilitySlotId: requestedSlot.id,
              oldStartsAt: appointment.startsAt,
              oldEndsAt: appointment.endsAt,
              requestedStartsAt: requestedSlot.startsAt,
              requestedEndsAt: requestedSlot.endsAt,
              requestedSessionMode: requestedSlot.sessionMode,
              requestedByUserId: input.userId,
              requestedByMembershipId: input.requesterMembershipId,
              status: 'requested',
              createdAt: now,
              updatedAt: now,
            },
            trx
          );

          await writeAuditLog(
            {
              orgId: appointment.orgId,
              actor: {
                userId: input.userId,
                membershipId: input.requesterMembershipId,
              },
              action: 'appointment_reschedule.requested',
              targetType: 'AppointmentRescheduleRequest',
              targetId: created.id,
              metadata: {
                appointmentId: appointment.id,
                oldAvailabilitySlotId: appointment.availabilitySlotId,
                requestedAvailabilitySlotId: requestedSlot.id,
                requestedBy: input.requesterKind,
                oldStartsAt: appointment.startsAt.toISOString(),
                oldEndsAt: appointment.endsAt.toISOString(),
                requestedStartsAt: requestedSlot.startsAt.toISOString(),
                requestedEndsAt: requestedSlot.endsAt.toISOString(),
                requestedSessionMode: requestedSlot.sessionMode,
              },
            },
            trx
          );

          return { request: created, appointment };
        } catch (err) {
          if (isOpenRescheduleUniqueViolation(err)) {
            throw new Error('RESCHEDULE_REQUEST_ALREADY_OPEN');
          }

          throw err;
        }
      }
    );

    publishRescheduleNotification({
      appointment: result.appointment,
      title: 'Reschedule requested',
      message: 'A reschedule request was created for an appointment.',
      tone: 'info',
      actorUserId: input.userId,
      actorMembershipId: input.requesterMembershipId,
      actorOrgId: input.orgId,
    });

    return result.request;
  } finally {
    await releaseRedisLock(lock);
  }
}

export type RequestAppointmentRescheduleInput = {
  orgId: string;
  userId: string;
  membershipId: string;
  appointmentId: string;
  requestedAvailabilitySlotId: string;
};

export async function requestCurrentMemberAppointmentReschedule(
  input: RequestAppointmentRescheduleInput
): Promise<AppointmentRescheduleRequest> {
  return createRescheduleRequestForAppointment({
    ...input,
    requesterMembershipId: input.membershipId,
    requesterKind: 'member',
  });
}

export async function requestCurrentTherapistAppointmentReschedule(
  input: RequestAppointmentRescheduleInput
): Promise<AppointmentRescheduleRequest> {
  return createRescheduleRequestForAppointment({
    ...input,
    requesterMembershipId: input.membershipId,
    requesterKind: 'therapist',
  });
}

async function resolveRescheduleParticipant(input: {
  orgId: string;
  membershipId: string;
  appointment: Appointment;
  expectedActor: 'member' | 'therapist';
}) {
  if (input.expectedActor === 'member') {
    if (!isAppointmentRequester(input.appointment, input.membershipId)) {
      throw new Error('FORBIDDEN');
    }

    return;
  }

  const therapist = await getTherapistByMembershipId(
    input.orgId,
    input.membershipId
  );

  if (!therapist) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  if (input.appointment.therapistId !== therapist.id) {
    throw new Error('FORBIDDEN');
  }
}

async function completeRescheduleRequest(input: {
  orgId: string;
  userId: string;
  membershipId: string;
  appointmentId: string;
  requestId: string;
  action: 'accept' | 'decline' | 'cancel';
  actorKind: 'member' | 'therapist';
  reason?: string | null;
}): Promise<AppointmentRescheduleRequest> {
  const trxResult = await getDb().transaction(
    async (
      trx: Knex.Transaction
    ): Promise<{
      request: AppointmentRescheduleRequest;
      appointment: Appointment;
      updatedAppointment: Appointment | null;
    }> => {
      const request = await getAppointmentRescheduleRequestByIdForUpdate(
        input.orgId,
        input.requestId,
        trx
      );

      if (!request || request.appointmentId !== input.appointmentId) {
        throw new Error('RESCHEDULE_REQUEST_NOT_FOUND');
      }

      if (request.status !== 'requested') {
        throw new Error('RESCHEDULE_REQUEST_STATUS_INVALID');
      }

      const appointment = await getAppointmentByIdForUpdate(
        input.orgId,
        input.appointmentId,
        trx
      );

      if (!appointment) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      if (!RESCHEDULABLE_APPOINTMENT_STATUSES.has(appointment.status)) {
        throw new Error('APPOINTMENT_STATUS_INVALID');
      }

      await resolveRescheduleParticipant({
        orgId: input.orgId,
        membershipId: input.membershipId,
        appointment,
        expectedActor: input.actorKind,
      });

      const isRequester = request.requestedByMembershipId === input.membershipId;

      if (input.action === 'cancel') {
        if (!isRequester) {
          throw new Error('FORBIDDEN');
        }
      } else if (isRequester) {
        throw new Error('RESCHEDULE_REQUEST_SELF_RESPONSE_FORBIDDEN');
      }

      const now = new Date();
      const reason = input.reason?.trim() || null;

      if (input.action === 'decline') {
        const updatedRequest = await updateAppointmentRescheduleRequest(
          input.orgId,
          input.requestId,
          {
            status: 'declined',
            responderUserId: input.userId,
            responderMembershipId: input.membershipId,
            responseReason: reason,
            declinedAt: now,
          },
          trx
        );

        if (!updatedRequest) {
          throw new Error('RESCHEDULE_REQUEST_NOT_FOUND');
        }

        await writeAuditLog(
          {
            orgId: input.orgId,
            actor: { userId: input.userId, membershipId: input.membershipId },
            action: 'appointment_reschedule.declined',
            targetType: 'AppointmentRescheduleRequest',
            targetId: input.requestId,
            metadata: {
              appointmentId: appointment.id,
              requestedAvailabilitySlotId: request.requestedAvailabilitySlotId,
              responseReason: reason,
            },
          },
          trx
        );

        return {
          request: updatedRequest,
          appointment,
          updatedAppointment: null,
        };
      }

      if (input.action === 'cancel') {
        const updatedRequest = await updateAppointmentRescheduleRequest(
          input.orgId,
          input.requestId,
          {
            status: 'cancelled',
            responderUserId: input.userId,
            responderMembershipId: input.membershipId,
            responseReason: reason,
            cancelledAt: now,
          },
          trx
        );

        if (!updatedRequest) {
          throw new Error('RESCHEDULE_REQUEST_NOT_FOUND');
        }

        await writeAuditLog(
          {
            orgId: input.orgId,
            actor: { userId: input.userId, membershipId: input.membershipId },
            action: 'appointment_reschedule.cancelled',
            targetType: 'AppointmentRescheduleRequest',
            targetId: input.requestId,
            metadata: {
              appointmentId: appointment.id,
              requestedAvailabilitySlotId: request.requestedAvailabilitySlotId,
              responseReason: reason,
            },
          },
          trx
        );

        return {
          request: updatedRequest,
          appointment,
          updatedAppointment: null,
        };
      }

      const requestedSlot = await assertRequestedSlotCanReceiveReschedule(
        appointment,
        request.requestedAvailabilitySlotId,
        trx
      );

      let updatedAppointment: Appointment | null;

      try {
        updatedAppointment = await updateAppointment(
          input.orgId,
          appointment.id,
          {
            availabilitySlotId: requestedSlot.id,
            startsAt: requestedSlot.startsAt,
            endsAt: requestedSlot.endsAt,
            sessionMode: requestedSlot.sessionMode,
          },
          trx
        );
      } catch (err) {
        if (isUniqueViolationForActiveSlot(err)) {
          throw new Error('APPOINTMENT_SLOT_ALREADY_RESERVED');
        }

        throw err;
      }

      if (!updatedAppointment) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      const updatedRequest = await updateAppointmentRescheduleRequest(
        input.orgId,
        input.requestId,
        {
          status: 'accepted',
          responderUserId: input.userId,
          responderMembershipId: input.membershipId,
          responseReason: reason,
          acceptedAt: now,
        },
        trx
      );

      if (!updatedRequest) {
        throw new Error('RESCHEDULE_REQUEST_NOT_FOUND');
      }

      await writeAuditLog(
        {
          orgId: input.orgId,
          actor: { userId: input.userId, membershipId: input.membershipId },
          action: 'appointment_reschedule.accepted',
          targetType: 'AppointmentRescheduleRequest',
          targetId: input.requestId,
          metadata: {
            appointmentId: appointment.id,
            previousAvailabilitySlotId: appointment.availabilitySlotId,
            requestedAvailabilitySlotId: requestedSlot.id,
            previousStartsAt: appointment.startsAt.toISOString(),
            previousEndsAt: appointment.endsAt.toISOString(),
            newStartsAt: requestedSlot.startsAt.toISOString(),
            newEndsAt: requestedSlot.endsAt.toISOString(),
            sessionMode: requestedSlot.sessionMode,
            benefitEnrollmentId: appointment.benefitEnrollmentId,
            bookingFundingType: appointment.bookingFundingType,
          },
        },
        trx
      );

      return {
        request: updatedRequest,
        appointment,
        updatedAppointment,
      };
    }
  );

  if (input.action === 'accept' && trxResult.updatedAppointment) {
    await invalidateTherapistDiscoveryCache();

    publishAppointmentEvent({
      type: 'appointment.rescheduled',
      appointment: trxResult.updatedAppointment,
      actor: {
        userId: input.userId,
        membershipId: input.membershipId,
        orgId: input.orgId,
      },
    });
  }

  if (input.action === 'decline') {
    publishRescheduleNotification({
      appointment: trxResult.appointment,
      title: 'Reschedule declined',
      message: 'A reschedule request was declined.',
      tone: 'warning',
      actorUserId: input.userId,
      actorMembershipId: input.membershipId,
      actorOrgId: input.orgId,
    });
  }

  if (input.action === 'cancel') {
    publishRescheduleNotification({
      appointment: trxResult.appointment,
      title: 'Reschedule cancelled',
      message: 'A reschedule request was cancelled.',
      tone: 'info',
      actorUserId: input.userId,
      actorMembershipId: input.membershipId,
      actorOrgId: input.orgId,
    });
  }

  return trxResult.request;
}

export async function acceptCurrentMemberAppointmentReschedule(input: {
  orgId: string;
  userId: string;
  membershipId: string;
  appointmentId: string;
  requestId: string;
  reason?: string | null;
}): Promise<AppointmentRescheduleRequest> {
  return completeRescheduleRequest({
    ...input,
    action: 'accept',
    actorKind: 'member',
  });
}

export async function declineCurrentMemberAppointmentReschedule(input: {
  orgId: string;
  userId: string;
  membershipId: string;
  appointmentId: string;
  requestId: string;
  reason?: string | null;
}): Promise<AppointmentRescheduleRequest> {
  return completeRescheduleRequest({
    ...input,
    action: 'decline',
    actorKind: 'member',
  });
}

export async function cancelCurrentMemberAppointmentReschedule(input: {
  orgId: string;
  userId: string;
  membershipId: string;
  appointmentId: string;
  requestId: string;
  reason?: string | null;
}): Promise<AppointmentRescheduleRequest> {
  return completeRescheduleRequest({
    ...input,
    action: 'cancel',
    actorKind: 'member',
  });
}

export async function acceptCurrentTherapistAppointmentReschedule(input: {
  orgId: string;
  userId: string;
  membershipId: string;
  appointmentId: string;
  requestId: string;
  reason?: string | null;
}): Promise<AppointmentRescheduleRequest> {
  return completeRescheduleRequest({
    ...input,
    action: 'accept',
    actorKind: 'therapist',
  });
}

export async function declineCurrentTherapistAppointmentReschedule(input: {
  orgId: string;
  userId: string;
  membershipId: string;
  appointmentId: string;
  requestId: string;
  reason?: string | null;
}): Promise<AppointmentRescheduleRequest> {
  return completeRescheduleRequest({
    ...input,
    action: 'decline',
    actorKind: 'therapist',
  });
}

export async function cancelCurrentTherapistAppointmentReschedule(input: {
  orgId: string;
  userId: string;
  membershipId: string;
  appointmentId: string;
  requestId: string;
  reason?: string | null;
}): Promise<AppointmentRescheduleRequest> {
  return completeRescheduleRequest({
    ...input,
    action: 'cancel',
    actorKind: 'therapist',
  });
}

export async function listCurrentMemberAppointmentRescheduleRequests(
  orgId: string,
  membershipId: string,
  appointmentId: string
): Promise<AppointmentRescheduleRequest[]> {
  const appointment = await getAppointmentById(orgId, appointmentId);

  if (!appointment) {
    throw new Error('APPOINTMENT_NOT_FOUND');
  }

  if (!isAppointmentRequester(appointment, membershipId)) {
    throw new Error('FORBIDDEN');
  }

  return listRescheduleRequestsForAppointment(orgId, appointmentId);
}

export async function listCurrentTherapistAppointmentRescheduleRequests(
  orgId: string,
  membershipId: string,
  appointmentId: string
): Promise<AppointmentRescheduleRequest[]> {
  const appointment = await getAppointmentById(orgId, appointmentId);

  if (!appointment) {
    throw new Error('APPOINTMENT_NOT_FOUND');
  }

  const therapist = await getTherapistByMembershipId(orgId, membershipId);

  if (!therapist) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  if (appointment.therapistId !== therapist.id) {
    throw new Error('FORBIDDEN');
  }

  return listRescheduleRequestsForAppointment(orgId, appointmentId);
}
