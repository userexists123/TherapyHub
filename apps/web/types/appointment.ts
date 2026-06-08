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

export type Appointment = {
  id: string;
  orgId: string;
  therapistId: string;
  availabilitySlotId: string;
  memberMembershipId: string;
  benefitEnrollmentId: string | null;
  bookingFundingType: BookingFundingType;
  sponsorOrgId: string | null;
  recipientUserId: string;
  paymentStatus: PaymentStatus;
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