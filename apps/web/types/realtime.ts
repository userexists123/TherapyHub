export type RealtimeActor = {
  userId: string | null;
  membershipId: string | null;
  orgId: string | null;
};

export type AppointmentRealtimePayload = {
  appointmentId: string;
  providerOrgId: string;
  therapistId: string;
  recipientUserId: string;
  recipientMembershipId: string;
  sponsorOrgId: string | null;
  status: string;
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
  eventType:
    | 'program_changed'
    | 'enrollment_changed'
    | 'quota_consumed'
    | 'quota_released';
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
  roles: string[];
};

export type NotificationRealtimePayload = {
  title: string;
  message: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  href?: string;
};

export type PlatformRealtimeEvent = {
  id: string;
  type:
    | 'appointment.requested'
    | 'appointment.confirmed'
    | 'appointment.declined'
    | 'appointment.cancelled'
    | 'appointment.completed'
    | 'appointment.rescheduled'
    | 'availability.changed'
    | 'benefit.changed'
    | 'payment.changed'
    | 'invite.changed'
    | 'notification.created';
  occurredAt: string;
  actor: RealtimeActor;
  payload:
    | AppointmentRealtimePayload
    | AvailabilityRealtimePayload
    | BenefitRealtimePayload
    | PaymentRealtimePayload
    | InviteRealtimePayload
    | NotificationRealtimePayload;
};

export type RealtimeConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';