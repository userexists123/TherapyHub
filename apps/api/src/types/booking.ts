export const SESSION_MODES = ['in_person', 'virtual', 'hybrid'] as const;

export type SessionMode = (typeof SESSION_MODES)[number];

export function isSessionMode(value: unknown): value is SessionMode {
  return typeof value === 'string' && SESSION_MODES.includes(value as SessionMode);
}

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'declined',
  'cancelled',
  'completed',
  'no_show',
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const SLOT_BLOCKING_APPOINTMENT_STATUSES: AppointmentStatus[] = [
  'pending',
  'confirmed',
  'completed',
  'no_show',
];

export function isAppointmentStatus(value: unknown): value is AppointmentStatus {
  return (
    typeof value === 'string' &&
    APPOINTMENT_STATUSES.includes(value as AppointmentStatus)
  );
}

export const BOOKING_FUNDING_TYPES = ['ORG_BENEFIT', 'PERSONAL'] as const;

export type BookingFundingType = (typeof BOOKING_FUNDING_TYPES)[number];

export function isBookingFundingType(value: unknown): value is BookingFundingType {
  return (
    typeof value === 'string' &&
    BOOKING_FUNDING_TYPES.includes(value as BookingFundingType)
  );
}

export const RESCHEDULE_REQUEST_STATUSES = [
  'requested',
  'accepted',
  'declined',
  'cancelled',
] as const;

export type RescheduleRequestStatus =
  (typeof RESCHEDULE_REQUEST_STATUSES)[number];

export function isRescheduleRequestStatus(
  value: unknown
): value is RescheduleRequestStatus {
  return (
    typeof value === 'string' &&
    RESCHEDULE_REQUEST_STATUSES.includes(value as RescheduleRequestStatus)
  );
}

export const PAYMENT_STATUSES = [
  'NOT_REQUIRED',
  'PENDING',
  'PAID',
  'FAILED',
  'CANCELLED',
  'REFUNDED',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export function isPaymentStatus(value: unknown): value is PaymentStatus {
  return typeof value === 'string' && PAYMENT_STATUSES.includes(value as PaymentStatus);
}