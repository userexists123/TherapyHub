import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import { scopedToOrg } from '../utils/orgScope';
import type { RescheduleRequestStatus, SessionMode } from '../types/booking';

export interface AppointmentRescheduleRequest {
  id: string;
  orgId: string;
  appointmentId: string;
  oldAvailabilitySlotId: string;
  requestedAvailabilitySlotId: string;
  oldStartsAt: Date;
  oldEndsAt: Date;
  requestedStartsAt: Date;
  requestedEndsAt: Date;
  requestedSessionMode: SessionMode;
  requestedByUserId: string;
  requestedByMembershipId: string;
  responderUserId: string | null;
  responderMembershipId: string | null;
  status: RescheduleRequestStatus;
  responseReason: string | null;
  acceptedAt: Date | null;
  declinedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CreateAppointmentRescheduleRequestInput = {
  id: string;
  orgId: string;
  appointmentId: string;
  oldAvailabilitySlotId: string;
  requestedAvailabilitySlotId: string;
  oldStartsAt: Date;
  oldEndsAt: Date;
  requestedStartsAt: Date;
  requestedEndsAt: Date;
  requestedSessionMode: SessionMode;
  requestedByUserId: string;
  requestedByMembershipId: string;
  status: RescheduleRequestStatus;
  createdAt: Date;
  updatedAt: Date;
};

export type AppointmentRescheduleRequestPatch = {
  status?: RescheduleRequestStatus;
  responderUserId?: string | null;
  responderMembershipId?: string | null;
  responseReason?: string | null;
  acceptedAt?: Date | null;
  declinedAt?: Date | null;
  cancelledAt?: Date | null;
};

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createAppointmentRescheduleRequest(
  input: CreateAppointmentRescheduleRequestInput,
  trx?: Knex.Transaction
): Promise<AppointmentRescheduleRequest> {
  const db = getExecutor(trx);

  const [request] = await db<AppointmentRescheduleRequest>(
    'AppointmentRescheduleRequest'
  )
    .insert(input)
    .returning('*');

  return request;
}

export async function getAppointmentRescheduleRequestById(
  orgId: string,
  requestId: string,
  trx?: Knex.Transaction
): Promise<AppointmentRescheduleRequest | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<AppointmentRescheduleRequest>(
      db,
      'AppointmentRescheduleRequest',
      orgId
    )
      .andWhere({ id: requestId })
      .first()) ?? null
  );
}

export async function getAppointmentRescheduleRequestByIdForUpdate(
  orgId: string,
  requestId: string,
  trx: Knex.Transaction
): Promise<AppointmentRescheduleRequest | null> {
  return (
    (await scopedToOrg<AppointmentRescheduleRequest>(
      trx,
      'AppointmentRescheduleRequest',
      orgId
    )
      .andWhere({ id: requestId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function findOpenRescheduleRequestForAppointment(
  orgId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentRescheduleRequest | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<AppointmentRescheduleRequest>(
      db,
      'AppointmentRescheduleRequest',
      orgId
    )
      .andWhere({ appointmentId, status: 'requested' })
      .first()) ?? null
  );
}

export async function listRescheduleRequestsForAppointment(
  orgId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentRescheduleRequest[]> {
  const db = getExecutor(trx);

  return scopedToOrg<AppointmentRescheduleRequest>(
    db,
    'AppointmentRescheduleRequest',
    orgId
  )
    .andWhere({ appointmentId })
    .orderBy('createdAt', 'desc');
}

export async function updateAppointmentRescheduleRequest(
  orgId: string,
  requestId: string,
  patch: AppointmentRescheduleRequestPatch,
  trx?: Knex.Transaction
): Promise<AppointmentRescheduleRequest | null> {
  const db = getExecutor(trx);

  await scopedToOrg<AppointmentRescheduleRequest>(
    db,
    'AppointmentRescheduleRequest',
    orgId
  )
    .andWhere({ id: requestId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getAppointmentRescheduleRequestById(orgId, requestId, trx);
}