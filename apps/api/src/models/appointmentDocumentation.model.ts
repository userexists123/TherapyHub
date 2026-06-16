import type { Knex } from 'knex';
import { getDb } from '../db/knex';

export const APPOINTMENT_NOTE_VISIBILITIES = [
  'PRIVATE_PROVIDER',
  'PROVIDER_ORG',
] as const;

export type AppointmentNoteVisibility =
  (typeof APPOINTMENT_NOTE_VISIBILITIES)[number];

export const APPOINTMENT_OUTCOME_VISIBILITIES = [
  'PRIVATE_PROVIDER',
  'PROVIDER_ORG',
  'MEMBER_SUMMARY',
] as const;

export type AppointmentOutcomeVisibility =
  (typeof APPOINTMENT_OUTCOME_VISIBILITIES)[number];

export interface AppointmentNote {
  id: string;
  appointmentId: string;
  providerOrgId: string;
  therapistId: string;
  authorUserId: string;
  authorMembershipId: string;
  visibility: AppointmentNoteVisibility;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AppointmentOutcome {
  id: string;
  appointmentId: string;
  providerOrgId: string;
  therapistId: string;
  authorUserId: string;
  authorMembershipId: string;
  visibility: AppointmentOutcomeVisibility;
  summary: string;
  recommendation: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CreateAppointmentNoteInput = AppointmentNote;
export type CreateAppointmentOutcomeInput = AppointmentOutcome;

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export function isAppointmentNoteVisibility(
  value: unknown
): value is AppointmentNoteVisibility {
  return (
    typeof value === 'string' &&
    APPOINTMENT_NOTE_VISIBILITIES.includes(value as AppointmentNoteVisibility)
  );
}

export function isAppointmentOutcomeVisibility(
  value: unknown
): value is AppointmentOutcomeVisibility {
  return (
    typeof value === 'string' &&
    APPOINTMENT_OUTCOME_VISIBILITIES.includes(
      value as AppointmentOutcomeVisibility
    )
  );
}

export async function createAppointmentNote(
  input: CreateAppointmentNoteInput,
  trx?: Knex.Transaction
): Promise<AppointmentNote> {
  const db = getExecutor(trx);

  const [note] = await db<AppointmentNote>('AppointmentNote')
    .insert(input)
    .returning('*');

  return note;
}

export async function listAppointmentNotesForTherapistAppointment(
  providerOrgId: string,
  therapistId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentNote[]> {
  const db = getExecutor(trx);

  return db<AppointmentNote>('AppointmentNote')
    .where({ providerOrgId, therapistId, appointmentId })
    .orderBy('createdAt', 'desc');
}

export async function listProviderOrgVisibleAppointmentNotes(
  providerOrgId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentNote[]> {
  const db = getExecutor(trx);

  return db<AppointmentNote>('AppointmentNote')
    .where({ providerOrgId, appointmentId })
    .where('visibility', 'PROVIDER_ORG')
    .orderBy('createdAt', 'desc');
}

export async function createAppointmentOutcome(
  input: CreateAppointmentOutcomeInput,
  trx?: Knex.Transaction
): Promise<AppointmentOutcome> {
  const db = getExecutor(trx);

  const [outcome] = await db<AppointmentOutcome>('AppointmentOutcome')
    .insert(input)
    .returning('*');

  return outcome;
}

export async function listAppointmentOutcomesForTherapistAppointment(
  providerOrgId: string,
  therapistId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentOutcome[]> {
  const db = getExecutor(trx);

  return db<AppointmentOutcome>('AppointmentOutcome')
    .where({ providerOrgId, therapistId, appointmentId })
    .orderBy('createdAt', 'desc');
}

export async function listProviderOrgVisibleAppointmentOutcomes(
  providerOrgId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentOutcome[]> {
  const db = getExecutor(trx);

  return db<AppointmentOutcome>('AppointmentOutcome')
    .where({ providerOrgId, appointmentId })
    .whereIn('visibility', ['PROVIDER_ORG', 'MEMBER_SUMMARY'])
    .orderBy('createdAt', 'desc');
}

export async function listMemberVisibleAppointmentOutcomes(
  recipientMembershipId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentOutcome[]> {
  const db = getExecutor(trx);

  return db<AppointmentOutcome>('AppointmentOutcome as outcome')
    .join('Appointment as appointment', function joinAppointment(
      this: Knex.JoinClause
    ) {
      this.on('appointment.id', '=', 'outcome.appointmentId').andOn(
        'appointment.orgId',
        '=',
        'outcome.providerOrgId'
      );
    })
    .where('appointment.recipientMembershipId', recipientMembershipId)
    .andWhere('outcome.appointmentId', appointmentId)
    .andWhere('outcome.visibility', 'MEMBER_SUMMARY')
    .select('outcome.*')
    .orderBy('outcome.createdAt', 'desc');
}