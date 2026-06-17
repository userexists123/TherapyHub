import type { OrgRole } from '../auth/roles';
import type { Appointment } from '../models/appointment.model';
import {
  appointmentRoom,
  orgRoom,
  providerRoom,
  therapistRoom,
  userRoom,
  type BenefitRealtimePayload,
  type InviteRealtimePayload,
  type NotificationRealtimePayload,
  type PaymentRealtimePayload,
  type RealtimeActor,
} from './events';
import { createRealtimeEnvelope, emitPlatformEvent } from './socket';

function dateToIso(value: Date | string) {
  return value instanceof Date ? value.toISOString() : value;
}

function actorWithFallback(actor?: Partial<RealtimeActor>): RealtimeActor {
  return {
    userId: actor?.userId ?? null,
    membershipId: actor?.membershipId ?? null,
    orgId: actor?.orgId ?? null,
  };
}

export function publishAppointmentEvent(input: {
  type:
    | 'appointment.requested'
    | 'appointment.confirmed'
    | 'appointment.declined'
    | 'appointment.cancelled'
    | 'appointment.completed'
    | 'appointment.rescheduled';
  appointment: Appointment;
  actor?: Partial<RealtimeActor>;
}) {
  const appointment = input.appointment;

  const event = createRealtimeEnvelope(
    input.type,
    actorWithFallback(input.actor),
    {
      appointmentId: appointment.id,
      providerOrgId: appointment.orgId,
      therapistId: appointment.therapistId,
      recipientUserId: appointment.recipientUserId,
      recipientMembershipId: appointment.recipientMembershipId,
      sponsorOrgId: appointment.sponsorOrgId,
      status: appointment.status,
      startsAt: dateToIso(appointment.startsAt),
      endsAt: dateToIso(appointment.endsAt),
    }
  );

  emitPlatformEvent(event, [
    appointmentRoom(appointment.id),
    providerRoom(appointment.orgId),
    therapistRoom(appointment.therapistId),
    userRoom(appointment.recipientUserId),
    ...(appointment.sponsorOrgId ? [orgRoom(appointment.sponsorOrgId)] : []),
  ]);
}

export function publishAvailabilityChanged(input: {
  providerOrgId: string;
  therapistId: string;
  availabilitySlotId?: string;
  availabilityRuleId?: string;
  change: 'created' | 'updated' | 'deleted' | 'exception_upserted';
  actor?: Partial<RealtimeActor>;
}) {
  const event = createRealtimeEnvelope(
    'availability.changed',
    actorWithFallback(input.actor),
    {
      providerOrgId: input.providerOrgId,
      therapistId: input.therapistId,
      availabilitySlotId: input.availabilitySlotId,
      availabilityRuleId: input.availabilityRuleId,
      change: input.change,
    }
  );

  emitPlatformEvent(event, [
    providerRoom(input.providerOrgId),
    therapistRoom(input.therapistId),
  ]);
}

export function publishBenefitChanged(
  input: BenefitRealtimePayload & {
    actor?: Partial<RealtimeActor>;
  }
) {
  const event = createRealtimeEnvelope(
    'benefit.changed',
    actorWithFallback(input.actor),
    {
      orgId: input.orgId,
      enrollmentId: input.enrollmentId,
      programId: input.programId,
      memberMembershipId: input.memberMembershipId,
      appointmentId: input.appointmentId,
      eventType: input.eventType,
    }
  );

  emitPlatformEvent(event, [orgRoom(input.orgId)]);
}

export function publishPaymentChanged(
  input: PaymentRealtimePayload & {
    actor?: Partial<RealtimeActor>;
  }
) {
  const event = createRealtimeEnvelope(
    'payment.changed',
    actorWithFallback(input.actor),
    {
      appointmentId: input.appointmentId,
      paymentId: input.paymentId,
      invoiceId: input.invoiceId,
      orgId: input.orgId,
      userId: input.userId,
      status: input.status,
    }
  );

  emitPlatformEvent(event, [
    ...(input.orgId ? [orgRoom(input.orgId)] : []),
    ...(input.userId ? [userRoom(input.userId)] : []),
    ...(input.appointmentId ? [appointmentRoom(input.appointmentId)] : []),
  ]);
}

export function publishInviteChanged(input: {
  orgId: string;
  inviteId: string;
  email: string;
  status: InviteRealtimePayload['status'];
  roles: OrgRole[];
  actor?: Partial<RealtimeActor>;
}) {
  const event = createRealtimeEnvelope(
    'invite.changed',
    actorWithFallback(input.actor),
    {
      orgId: input.orgId,
      inviteId: input.inviteId,
      email: input.email,
      status: input.status,
      roles: input.roles,
    }
  );

  emitPlatformEvent(event, [orgRoom(input.orgId)]);
}

export function publishNotification(
  input: NotificationRealtimePayload & {
    userId?: string;
    orgId?: string;
    providerOrgId?: string;
    therapistId?: string;
    appointmentId?: string;
    actor?: Partial<RealtimeActor>;
  }
) {
  const event = createRealtimeEnvelope(
    'notification.created',
    actorWithFallback(input.actor),
    {
      title: input.title,
      message: input.message,
      tone: input.tone,
      href: input.href,
    }
  );

  emitPlatformEvent(event, [
    ...(input.userId ? [userRoom(input.userId)] : []),
    ...(input.orgId ? [orgRoom(input.orgId)] : []),
    ...(input.providerOrgId ? [providerRoom(input.providerOrgId)] : []),
    ...(input.therapistId ? [therapistRoom(input.therapistId)] : []),
    ...(input.appointmentId ? [appointmentRoom(input.appointmentId)] : []),
  ]);
}