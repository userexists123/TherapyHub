import type { OrgRole } from '../auth/roles';
import type {
  OrganizationCategory,
  OrganizationKind,
} from '../models/organization.model';
import type { AppointmentStatus } from '../types/booking';

export type RealtimeRoomScope =
  | 'user'
  | 'org'
  | 'provider'
  | 'therapist'
  | 'appointment';

export type RealtimeActiveContext = {
  orgId: string;
  membershipId: string;
  kind: OrganizationKind;
  category: OrganizationCategory;
  roles: OrgRole[];
};

export type RealtimeActor = {
  userId: string | null;
  membershipId: string | null;
  orgId: string | null;
};

export type RealtimeEnvelope<TType extends string, TPayload> = {
  id: string;
  type: TType;
  occurredAt: string;
  actor: RealtimeActor;
  payload: TPayload;
};

export type AppointmentRealtimePayload = {
  appointmentId: string;
  providerOrgId: string;
  therapistId: string;
  recipientUserId: string;
  recipientMembershipId: string;
  sponsorOrgId: string | null;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
};

export type AvailabilityRealtimePayload = {
  providerOrgId: string;
  therapistId: string;
  availabilitySlotId?: string;
  availabilityRuleId?: string;
  change: 'created' | 'updated' | 'deleted' | 'exception_upserted';
};

export type BenefitRealtimePayload = {
  orgId: string;
  enrollmentId?: string;
  programId?: string;
  memberMembershipId?: string;
  appointmentId?: string | null;
  eventType: 'program_changed' | 'enrollment_changed' | 'quota_consumed' | 'quota_released';
};

export type PaymentRealtimePayload = {
  appointmentId?: string;
  paymentId?: string;
  invoiceId?: string;
  orgId?: string;
  userId?: string;
  status: string;
};

export type InviteRealtimePayload = {
  orgId: string;
  inviteId: string;
  email: string;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
  roles: OrgRole[];
};

export type NotificationRealtimePayload = {
  title: string;
  message: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  href?: string;
};

export type PlatformRealtimeEvent =
  | RealtimeEnvelope<'appointment.requested', AppointmentRealtimePayload>
  | RealtimeEnvelope<'appointment.confirmed', AppointmentRealtimePayload>
  | RealtimeEnvelope<'appointment.declined', AppointmentRealtimePayload>
  | RealtimeEnvelope<'appointment.cancelled', AppointmentRealtimePayload>
  | RealtimeEnvelope<'appointment.completed', AppointmentRealtimePayload>
  | RealtimeEnvelope<'appointment.rescheduled', AppointmentRealtimePayload>
  | RealtimeEnvelope<'availability.changed', AvailabilityRealtimePayload>
  | RealtimeEnvelope<'benefit.changed', BenefitRealtimePayload>
  | RealtimeEnvelope<'payment.changed', PaymentRealtimePayload>
  | RealtimeEnvelope<'invite.changed', InviteRealtimePayload>
  | RealtimeEnvelope<'notification.created', NotificationRealtimePayload>;

export type RealtimeEventType = PlatformRealtimeEvent['type'];

export function userRoom(userId: string) {
  return `user:${userId}`;
}

export function orgRoom(orgId: string) {
  return `org:${orgId}`;
}

export function providerRoom(providerOrgId: string) {
  return `provider:${providerOrgId}`;
}

export function therapistRoom(therapistId: string) {
  return `therapist:${therapistId}`;
}

export function appointmentRoom(appointmentId: string) {
  return `appointment:${appointmentId}`;
}