import type { SessionMode } from './therapist';

export type BookingFundingType = 'ORG_BENEFIT' | 'PERSONAL';

export type PaymentStatus =
  | 'NOT_REQUIRED'
  | 'PENDING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED';

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'declined'
  | 'cancelled'
  | 'completed'
  | 'no_show';

export type RescheduleRequestStatus =
  | 'requested'
  | 'accepted'
  | 'declined'
  | 'cancelled';

export type AppointmentNoteVisibility = 'PRIVATE_PROVIDER' | 'PROVIDER_ORG';

export type AppointmentOutcomeVisibility =
  | 'PRIVATE_PROVIDER'
  | 'PROVIDER_ORG'
  | 'MEMBER_SUMMARY';

export type Appointment = {
  id: string;
  orgId: string;
  therapistId: string;
  availabilitySlotId: string;
  memberMembershipId: string;
  recipientMembershipId: string;
  benefitEnrollmentId: string | null;
  bookingFundingType: BookingFundingType;
  sponsorOrgId: string | null;
  recipientUserId: string;
  paymentStatus: PaymentStatus;
  invoiceId?: string | null;
  paymentId?: string | null;
  paymentRequiredAt?: string | null;
  paymentCompletedAt?: string | null;
  paymentFailedAt?: string | null;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  sessionMode: SessionMode;
  bookedAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
  therapistName?: string;
  memberName?: string | null;
  memberEmail?: string;
  providerOrgName?: string;
  providerOrgType?: string;
};

export type AppointmentRescheduleRequest = {
  id: string;
  orgId: string;
  appointmentId: string;
  oldAvailabilitySlotId: string;
  requestedAvailabilitySlotId: string;
  oldStartsAt: string;
  oldEndsAt: string;
  requestedStartsAt: string;
  requestedEndsAt: string;
  requestedSessionMode: SessionMode;
  requestedByUserId: string;
  requestedByMembershipId: string;
  responderUserId: string | null;
  responderMembershipId: string | null;
  status: RescheduleRequestStatus;
  responseReason: string | null;
  acceptedAt: string | null;
  declinedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AppointmentNote = {
  id: string;
  appointmentId: string;
  providerOrgId: string;
  therapistId: string;
  authorUserId: string;
  authorMembershipId: string;
  visibility: AppointmentNoteVisibility;
  content: string;
  createdAt: string;
  updatedAt: string;
};

export type AppointmentOutcome = {
  id: string;
  appointmentId: string;
  providerOrgId: string;
  therapistId: string;
  authorUserId: string;
  authorMembershipId: string;
  visibility: AppointmentOutcomeVisibility;
  summary: string;
  recommendation: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AppointmentResponse = {
  ok: boolean;
  appointment: Appointment;
};

export type AppointmentListResponse = {
  ok: boolean;
  appointments: Appointment[];
};

export type AppointmentRequestPayload = {
  availabilitySlotId: string;
  bookingFundingType?: BookingFundingType;
};

export type AppointmentRescheduleRequestPayload = {
  requestedAvailabilitySlotId: string;
};

export type AppointmentRescheduleDecisionPayload = {
  reason?: string | null;
};

export type AppointmentRescheduleRequestResponse = {
  ok: boolean;
  rescheduleRequest: AppointmentRescheduleRequest;
};

export type AppointmentRescheduleRequestListResponse = {
  ok: boolean;
  rescheduleRequests: AppointmentRescheduleRequest[];
};

export type AppointmentNoteListResponse = {
  ok: boolean;
  notes: AppointmentNote[];
};

export type AppointmentNoteResponse = {
  ok: boolean;
  note: AppointmentNote;
};

export type AppointmentOutcomeListResponse = {
  ok: boolean;
  outcomes: AppointmentOutcome[];
};

export type AppointmentOutcomeResponse = {
  ok: boolean;
  outcome: AppointmentOutcome;
};

export type ProviderClientSummary = {
  memberMembershipId: string;
  memberUserId: string;
  memberName: string | null;
  memberEmail: string;
  firstBookedAt: string;
  lastBookedAt: string;
  totalAppointments: number;
  pendingAppointments: number;
  confirmedAppointments: number;
  completedAppointments: number;
};

export type ProviderClientListResponse = {
  ok: boolean;
  clients: ProviderClientSummary[];
};