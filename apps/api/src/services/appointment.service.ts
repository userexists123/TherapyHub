import { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import {
  createAppointment,
  getAppointmentById,
  listAppointmentsForMemberMembership,
  listAppointmentsForTherapist,
  findSlotBlockingAppointmentByAvailabilitySlotId,
  updateAppointment,
  type Appointment,
} from '../models/appointment.model';
import { getAvailabilitySlotById } from '../models/availabilitySlot.model';
import {
  getTherapistById,
  getTherapistByMembershipId,
} from '../models/therapist.model';

const MEMBER_CANCELLABLE_STATUSES = new Set(['pending', 'confirmed']);
const THERAPIST_PENDING_STATUS = 'pending';

export async function requestAppointment(
  orgId: string,
  memberMembershipId: string,
  availabilitySlotId: string
): Promise<Appointment> {
  return getDb().transaction(async (trx) => {
    const slot = await getAvailabilitySlotById(orgId, availabilitySlotId, trx);

    if (!slot) {
      throw new Error('APPOINTMENT_SLOT_NOT_FOUND');
    }

    if (slot.endsAt <= new Date()) {
      throw new Error('APPOINTMENT_SLOT_NOT_BOOKABLE');
    }

    const therapist = await getTherapistById(orgId, slot.therapistId, trx);

    if (!therapist) {
      throw new Error('THERAPIST_PROFILE_NOT_FOUND');
    }

    if (!therapist.isActive) {
      throw new Error('THERAPIST_PROFILE_INACTIVE');
    }

    const existing =
      await findSlotBlockingAppointmentByAvailabilitySlotId(
        orgId,
        availabilitySlotId,
        trx
      );

    if (existing) {
      throw new Error('APPOINTMENT_SLOT_ALREADY_RESERVED');
    }

    const now = new Date();

    return createAppointment(
      {
        id: randomUUID(),
        orgId,
        therapistId: slot.therapistId,
        availabilitySlotId: slot.id,
        memberMembershipId,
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
  });
}

export async function listCurrentMemberAppointments(
  orgId: string,
  memberMembershipId: string
): Promise<Appointment[]> {
  return listAppointmentsForMemberMembership(orgId, memberMembershipId);
}

export async function listCurrentTherapistPendingRequests(
  orgId: string,
  membershipId: string
): Promise<Appointment[]> {
  const therapist = await getTherapistByMembershipId(orgId, membershipId);

  if (!therapist) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  const appointments = await listAppointmentsForTherapist(orgId, therapist.id);

  return appointments.filter(
    (appointment) => appointment.status === THERAPIST_PENDING_STATUS
  );
}

export async function confirmCurrentTherapistAppointment(
  orgId: string,
  membershipId: string,
  appointmentId: string
): Promise<Appointment> {
  return getDb().transaction(async (trx) => {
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

    return updated;
  });
}

export async function declineCurrentTherapistAppointment(
  orgId: string,
  membershipId: string,
  appointmentId: string
): Promise<Appointment> {
  return getDb().transaction(async (trx) => {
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
        status: 'declined',
      },
      trx
    );

    if (!updated) {
      throw new Error('APPOINTMENT_NOT_FOUND');
    }

    return updated;
  });
}

export async function cancelCurrentMemberAppointment(
  orgId: string,
  memberMembershipId: string,
  appointmentId: string
): Promise<Appointment> {
  return getDb().transaction(async (trx) => {
    const appointment = await getAppointmentById(orgId, appointmentId, trx);

    if (!appointment) {
      throw new Error('APPOINTMENT_NOT_FOUND');
    }

    if (appointment.memberMembershipId !== memberMembershipId) {
      throw new Error('FORBIDDEN');
    }

    if (!MEMBER_CANCELLABLE_STATUSES.has(appointment.status)) {
      throw new Error('APPOINTMENT_STATUS_INVALID');
    }

    const updated = await updateAppointment(
      orgId,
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

    return updated;
  });
}