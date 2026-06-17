import { randomUUID } from 'crypto';
import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import {
  getAppointmentById,
  updateAppointment,
  type Appointment,
} from '../models/appointment.model';
import {
  createAppointmentNote,
  createAppointmentOutcome,
  isAppointmentNoteVisibility,
  isAppointmentOutcomeVisibility,
  listAppointmentNotesForTherapistAppointment,
  listAppointmentOutcomesForTherapistAppointment,
  listMemberVisibleAppointmentOutcomes,
  listProviderOrgVisibleAppointmentNotes,
  listProviderOrgVisibleAppointmentOutcomes,
  type AppointmentNote,
  type AppointmentNoteVisibility,
  type AppointmentOutcome,
  type AppointmentOutcomeVisibility,
} from '../models/appointmentDocumentation.model';
import { getTherapistByMembershipId } from '../models/therapist.model';
import { writeAuditLog } from './auditLog.service';
import { invalidateTherapistDiscoveryCache } from './therapist.service';
import { publishAppointmentEvent } from '../realtime/publishers';

type TherapistRecord = NonNullable<
  Awaited<ReturnType<typeof getTherapistByMembershipId>>
>;

const DOCUMENTABLE_APPOINTMENT_STATUSES = new Set(['completed']);
const COMPLETABLE_APPOINTMENT_STATUSES = new Set(['confirmed']);

const NOTE_CONTENT_MAX_LENGTH = 8000;
const OUTCOME_SUMMARY_MAX_LENGTH = 5000;
const OUTCOME_RECOMMENDATION_MAX_LENGTH = 5000;

export type CreateTherapistAppointmentNoteInput = {
  providerOrgId: string;
  therapistMembershipId: string;
  authorUserId: string;
  appointmentId: string;
  visibility?: AppointmentNoteVisibility;
  content: string;
};

export type CreateTherapistAppointmentOutcomeInput = {
  providerOrgId: string;
  therapistMembershipId: string;
  authorUserId: string;
  appointmentId: string;
  visibility?: AppointmentOutcomeVisibility;
  summary: string;
  recommendation?: string | null;
};

function normalizeText(
  value: string,
  maxLength: number,
  errorCode: string
): string {
  const trimmed = value.trim();

  if (!trimmed) {
    throw new Error(errorCode);
  }

  if (trimmed.length > maxLength) {
    throw new Error(`${errorCode}_TOO_LONG`);
  }

  return trimmed;
}

async function assertTherapistOwnsAppointment(input: {
  providerOrgId: string;
  therapistMembershipId: string;
  appointmentId: string;
  trx?: Knex.Transaction;
}): Promise<{
  therapist: TherapistRecord;
  appointment: Appointment;
}> {
  const therapist = await getTherapistByMembershipId(
    input.providerOrgId,
    input.therapistMembershipId,
    input.trx
  );

  if (!therapist) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  const appointment = await getAppointmentById(
    input.providerOrgId,
    input.appointmentId,
    input.trx
  );

  if (!appointment) {
    throw new Error('APPOINTMENT_NOT_FOUND');
  }

  if (appointment.therapistId !== therapist.id) {
    throw new Error('FORBIDDEN');
  }

  return { therapist, appointment };
}

export async function completeCurrentTherapistAppointment(
  providerOrgId: string,
  therapistMembershipId: string,
  authorUserId: string,
  appointmentId: string
): Promise<Appointment> {
  const appointment = await getDb().transaction(
    async (trx: Knex.Transaction): Promise<Appointment> => {
      const { therapist, appointment: currentAppointment } =
        await assertTherapistOwnsAppointment({
          providerOrgId,
          therapistMembershipId,
          appointmentId,
          trx,
        });

      if (!COMPLETABLE_APPOINTMENT_STATUSES.has(currentAppointment.status)) {
        throw new Error('APPOINTMENT_STATUS_INVALID');
      }

      const updated = await updateAppointment(
        providerOrgId,
        appointmentId,
        {
          status: 'completed',
        },
        trx
      );

      if (!updated) {
        throw new Error('APPOINTMENT_NOT_FOUND');
      }

      await writeAuditLog(
        {
          orgId: providerOrgId,
          actor: {
            userId: authorUserId,
            membershipId: therapistMembershipId,
          },
          action: 'appointment.completed',
          targetType: 'Appointment',
          targetId: appointmentId,
          metadata: {
            therapistId: therapist.id,
            previousStatus: currentAppointment.status,
            status: updated.status,
          },
        },
        trx
      );

      return updated;
    }
  );

  await invalidateTherapistDiscoveryCache();

  publishAppointmentEvent({
    type: 'appointment.completed',
    appointment,
    actor: {
      userId: authorUserId,
      membershipId: therapistMembershipId,
      orgId: providerOrgId,
    },
  });

  return appointment;
}

export async function createTherapistAppointmentNote(
  input: CreateTherapistAppointmentNoteInput
): Promise<AppointmentNote> {
  const content = normalizeText(
    input.content,
    NOTE_CONTENT_MAX_LENGTH,
    'APPOINTMENT_NOTE_CONTENT_REQUIRED'
  );
  const visibility = input.visibility ?? 'PRIVATE_PROVIDER';

  if (!isAppointmentNoteVisibility(visibility)) {
    throw new Error('APPOINTMENT_NOTE_VISIBILITY_INVALID');
  }

  return getDb().transaction(
    async (trx: Knex.Transaction): Promise<AppointmentNote> => {
      const { therapist, appointment } = await assertTherapistOwnsAppointment({
        providerOrgId: input.providerOrgId,
        therapistMembershipId: input.therapistMembershipId,
        appointmentId: input.appointmentId,
        trx,
      });

      if (!DOCUMENTABLE_APPOINTMENT_STATUSES.has(appointment.status)) {
        throw new Error('APPOINTMENT_NOT_COMPLETED');
      }

      const now = new Date();

      const note = await createAppointmentNote(
        {
          id: randomUUID(),
          appointmentId: appointment.id,
          providerOrgId: appointment.orgId,
          therapistId: therapist.id,
          authorUserId: input.authorUserId,
          authorMembershipId: input.therapistMembershipId,
          visibility,
          content,
          createdAt: now,
          updatedAt: now,
        },
        trx
      );

      await writeAuditLog(
        {
          orgId: appointment.orgId,
          actor: {
            userId: input.authorUserId,
            membershipId: input.therapistMembershipId,
          },
          action: 'appointment_note.created',
          targetType: 'AppointmentNote',
          targetId: note.id,
          metadata: {
            appointmentId: appointment.id,
            therapistId: therapist.id,
            visibility: note.visibility,
          },
        },
        trx
      );

      return note;
    }
  );
}

export async function listCurrentTherapistAppointmentNotes(
  providerOrgId: string,
  therapistMembershipId: string,
  appointmentId: string
): Promise<AppointmentNote[]> {
  const { therapist } = await assertTherapistOwnsAppointment({
    providerOrgId,
    therapistMembershipId,
    appointmentId,
  });

  return listAppointmentNotesForTherapistAppointment(
    providerOrgId,
    therapist.id,
    appointmentId
  );
}

export async function listCurrentProviderOrgAppointmentNotes(
  providerOrgId: string,
  appointmentId: string
): Promise<AppointmentNote[]> {
  const appointment = await getAppointmentById(providerOrgId, appointmentId);

  if (!appointment) {
    throw new Error('APPOINTMENT_NOT_FOUND');
  }

  return listProviderOrgVisibleAppointmentNotes(providerOrgId, appointmentId);
}

export async function createTherapistAppointmentOutcome(
  input: CreateTherapistAppointmentOutcomeInput
): Promise<AppointmentOutcome> {
  const summary = normalizeText(
    input.summary,
    OUTCOME_SUMMARY_MAX_LENGTH,
    'APPOINTMENT_OUTCOME_SUMMARY_REQUIRED'
  );

  const recommendation = input.recommendation
    ? normalizeText(
        input.recommendation,
        OUTCOME_RECOMMENDATION_MAX_LENGTH,
        'APPOINTMENT_OUTCOME_RECOMMENDATION_INVALID'
      )
    : null;

  const visibility = input.visibility ?? 'PROVIDER_ORG';

  if (!isAppointmentOutcomeVisibility(visibility)) {
    throw new Error('APPOINTMENT_OUTCOME_VISIBILITY_INVALID');
  }

  return getDb().transaction(
    async (trx: Knex.Transaction): Promise<AppointmentOutcome> => {
      const { therapist, appointment } = await assertTherapistOwnsAppointment({
        providerOrgId: input.providerOrgId,
        therapistMembershipId: input.therapistMembershipId,
        appointmentId: input.appointmentId,
        trx,
      });

      if (!DOCUMENTABLE_APPOINTMENT_STATUSES.has(appointment.status)) {
        throw new Error('APPOINTMENT_NOT_COMPLETED');
      }

      const now = new Date();

      const outcome = await createAppointmentOutcome(
        {
          id: randomUUID(),
          appointmentId: appointment.id,
          providerOrgId: appointment.orgId,
          therapistId: therapist.id,
          authorUserId: input.authorUserId,
          authorMembershipId: input.therapistMembershipId,
          visibility,
          summary,
          recommendation,
          createdAt: now,
          updatedAt: now,
        },
        trx
      );

      await writeAuditLog(
        {
          orgId: appointment.orgId,
          actor: {
            userId: input.authorUserId,
            membershipId: input.therapistMembershipId,
          },
          action: 'appointment_outcome.created',
          targetType: 'AppointmentOutcome',
          targetId: outcome.id,
          metadata: {
            appointmentId: appointment.id,
            therapistId: therapist.id,
            visibility: outcome.visibility,
          },
        },
        trx
      );

      return outcome;
    }
  );
}

export async function listCurrentTherapistAppointmentOutcomes(
  providerOrgId: string,
  therapistMembershipId: string,
  appointmentId: string
): Promise<AppointmentOutcome[]> {
  const { therapist } = await assertTherapistOwnsAppointment({
    providerOrgId,
    therapistMembershipId,
    appointmentId,
  });

  return listAppointmentOutcomesForTherapistAppointment(
    providerOrgId,
    therapist.id,
    appointmentId
  );
}

export async function listCurrentProviderOrgAppointmentOutcomes(
  providerOrgId: string,
  appointmentId: string
): Promise<AppointmentOutcome[]> {
  const appointment = await getAppointmentById(providerOrgId, appointmentId);

  if (!appointment) {
    throw new Error('APPOINTMENT_NOT_FOUND');
  }

  return listProviderOrgVisibleAppointmentOutcomes(
    providerOrgId,
    appointmentId
  );
}

export async function listCurrentMemberAppointmentOutcomes(
  memberMembershipId: string,
  appointmentId: string
): Promise<AppointmentOutcome[]> {
  return listMemberVisibleAppointmentOutcomes(memberMembershipId, appointmentId);
}