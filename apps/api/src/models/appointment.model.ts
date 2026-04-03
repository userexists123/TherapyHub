import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { scopedToOrg } from '../utils/orgScope';
import type { AppointmentStatus, SessionMode } from '../types/booking';

export interface Appointment {
  id: string;
  orgId: string;
  therapistId: string;
  availabilitySlotId: string;
  memberMembershipId: string;
  status: AppointmentStatus;
  startsAt: Date;
  endsAt: Date;
  sessionMode: SessionMode;
  bookedAt: Date;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AppointmentPatch {
  status?: AppointmentStatus;
  cancelledAt?: Date | null;
  cancellationReason?: string | null;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createAppointment(
  appointment: Appointment,
  trx?: Knex.Transaction
): Promise<Appointment> {
  const db = getExecutor(trx);
  await db<Appointment>('Appointment').insert(appointment);
  return appointment;
}

export async function getAppointmentById(
  orgId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<Appointment>(db, 'Appointment', orgId)
      .andWhere({ id: appointmentId })
      .first()) ?? null
  );
}

export async function listAppointmentsForTherapist(
  orgId: string,
  therapistId: string,
  trx?: Knex.Transaction
): Promise<Appointment[]> {
  const db = getExecutor(trx);

  return scopedToOrg<Appointment>(db, 'Appointment', orgId)
    .andWhere({ therapistId })
    .orderBy('startsAt', 'asc');
}

export async function listAppointmentsForMemberMembership(
  orgId: string,
  memberMembershipId: string,
  trx?: Knex.Transaction
): Promise<Appointment[]> {
  const db = getExecutor(trx);

  return scopedToOrg<Appointment>(db, 'Appointment', orgId)
    .andWhere({ memberMembershipId })
    .orderBy('startsAt', 'asc');
}

export async function findActiveAppointmentByAvailabilitySlotId(
  orgId: string,
  availabilitySlotId: string,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<Appointment>(db, 'Appointment', orgId)
      .andWhere({ availabilitySlotId })
      .whereIn('status', ['scheduled', 'completed', 'no_show'])
      .first()) ?? null
  );
}

export async function updateAppointment(
  orgId: string,
  appointmentId: string,
  patch: AppointmentPatch,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  await scopedToOrg<Appointment>(db, 'Appointment', orgId)
    .andWhere({ id: appointmentId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getAppointmentById(orgId, appointmentId, trx);
}