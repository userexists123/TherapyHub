import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { scopedToOrg } from '../utils/orgScope';
import {
  SLOT_BLOCKING_APPOINTMENT_STATUSES,
  type AppointmentStatus,
  type SessionMode,
} from '../types/booking';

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

export type CreateAppointmentInput = {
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
  createdAt: Date;
  updatedAt: Date;
};

export type AppointmentDashboardItem = Appointment & {
  therapistName: string;
  memberName: string | null;
  memberEmail: string;
};

type AppointmentDashboardRow = AppointmentDashboardItem;

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function createAppointmentDashboardBaseQuery(
  db: Knex | Knex.Transaction,
  orgId: string
) {
  return scopedToOrg<AppointmentDashboardRow>(db, 'Appointment as appointment', orgId)
    .join('Therapist as therapist', function joinTherapist(this: Knex.JoinClause) {
      this.on('therapist.id', '=', 'appointment.therapistId').andOn(
        'therapist.orgId',
        '=',
        'appointment.orgId'
      );
    })
    .join(
      'OrgMembership as memberMembership',
      function joinMemberMembership(this: Knex.JoinClause) {
        this.on('memberMembership.id', '=', 'appointment.memberMembershipId').andOn(
          'memberMembership.orgId',
          '=',
          'appointment.orgId'
        );
      }
    )
    .join('User as memberUser', 'memberUser.id', 'memberMembership.userId')
    .select(
      'appointment.id',
      'appointment.orgId',
      'appointment.therapistId',
      'appointment.availabilitySlotId',
      'appointment.memberMembershipId',
      'appointment.status',
      'appointment.startsAt',
      'appointment.endsAt',
      'appointment.sessionMode',
      'appointment.bookedAt',
      'appointment.cancelledAt',
      'appointment.cancellationReason',
      'appointment.createdAt',
      'appointment.updatedAt',
      'therapist.fullName as therapistName',
      'memberUser.fullName as memberName',
      'memberUser.email as memberEmail'
    );
}

export async function createAppointment(
  input: CreateAppointmentInput,
  trx?: Knex.Transaction
): Promise<Appointment> {
  const db = getExecutor(trx);

  const [appointment] = await db<Appointment>('Appointment')
    .insert(input)
    .returning('*');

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

export async function getAppointmentDashboardItemById(
  orgId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentDashboardItem | null> {
  const db = getExecutor(trx);

  return (
    (await createAppointmentDashboardBaseQuery(db, orgId)
      .andWhere('appointment.id', appointmentId)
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

export async function listAppointmentDashboardItemsForTherapist(
  orgId: string,
  therapistId: string,
  trx?: Knex.Transaction
): Promise<AppointmentDashboardItem[]> {
  const db = getExecutor(trx);

  return createAppointmentDashboardBaseQuery(db, orgId)
    .andWhere('appointment.therapistId', therapistId)
    .orderBy('appointment.startsAt', 'asc');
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

export async function listAppointmentDashboardItemsForMemberMembership(
  orgId: string,
  memberMembershipId: string,
  trx?: Knex.Transaction
): Promise<AppointmentDashboardItem[]> {
  const db = getExecutor(trx);

  return createAppointmentDashboardBaseQuery(db, orgId)
    .andWhere('appointment.memberMembershipId', memberMembershipId)
    .orderBy('appointment.startsAt', 'asc');
}

export async function findSlotBlockingAppointmentByAvailabilitySlotId(
  orgId: string,
  availabilitySlotId: string,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<Appointment>(db, 'Appointment', orgId)
      .andWhere({ availabilitySlotId })
      .whereIn('status', SLOT_BLOCKING_APPOINTMENT_STATUSES)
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