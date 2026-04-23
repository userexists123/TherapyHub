import type { SessionMode } from './therapist';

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
};