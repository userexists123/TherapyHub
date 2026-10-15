import type {
  Appointment,
  AppointmentNoteVisibility,
  AppointmentOutcomeVisibility,
  PaymentStatus,
} from '@/types/appointment';

import type {
  CurrentMemberBenefitSummary,
} from '@/types/benefits';

import type {
  DashboardAppointmentRole,
} from './types';

export function getStatusLabel(
  status: Appointment['status']
) {
  switch (status) {
    case 'pending':
      return 'Pending confirmation';

    case 'confirmed':
      return 'Confirmed';

    case 'declined':
      return 'Declined';

    case 'cancelled':
      return 'Cancelled';

    case 'completed':
      return 'Completed';

    case 'no_show':
      return 'No show';

    default:
      return status;
  }
}

export function getStatusClasses(
  status: Appointment['status']
) {
  switch (status) {
    case 'pending':
      return 'bg-[#F6F1E8] text-[#6B5F53]';

    case 'confirmed':
      return 'bg-[#ECF8EE] text-[#346043]';

    case 'declined':
    case 'cancelled':
      return 'bg-[#FBECEC] text-[#9B4B4B]';

    case 'completed':
      return 'bg-[#EEF5FB] text-[#315E7C]';

    default:
      return 'bg-[#F3EEE7] text-[#6B5F53]';
  }
}

export function getPaymentStatusLabel(
  status: PaymentStatus
) {
  switch (status) {
    case 'NOT_REQUIRED':
      return 'No payment required';

    case 'PENDING':
      return 'Payment pending';

    case 'PAID':
      return 'Paid';

    case 'FAILED':
      return 'Payment failed';

    case 'CANCELLED':
      return 'Payment cancelled';

    case 'REFUNDED':
      return 'Refunded';

    default:
      return status;
  }
}

export function getPaymentStatusClasses(
  status: PaymentStatus
) {
  switch (status) {
    case 'NOT_REQUIRED':
      return 'bg-[#F6F1E8] text-[#6B5F53]';

    case 'PENDING':
      return 'bg-[#FFF4D8] text-[#806020]';

    case 'PAID':
      return 'bg-[#ECF8EE] text-[#346043]';

    case 'FAILED':
    case 'CANCELLED':
      return 'bg-[#FBECEC] text-[#9B4B4B]';

    case 'REFUNDED':
      return 'bg-[#EEF5FB] text-[#315E7C]';

    default:
      return 'bg-[#F3EEE7] text-[#6B5F53]';
  }
}

export function shouldShowMemberPaymentAction(
  role: DashboardAppointmentRole,
  appointment: Appointment
) {
  if (role !== 'Member') {
    return false;
  }

  if (
    appointment.bookingFundingType !==
    'PERSONAL'
  ) {
    return false;
  }

  if (
    ![
      'PENDING',
      'FAILED',
      'CANCELLED',
    ].includes(
      appointment.paymentStatus
    )
  ) {
    return false;
  }

  return ![
    'declined',
    'cancelled',
    'completed',
    'no_show',
  ].includes(appointment.status);
}

export function shouldShowPaymentStatus(
  appointment: Appointment
) {
  return (
    appointment.bookingFundingType ===
    'PERSONAL'
  );
}

export function compareByStartAscending(
  a: Appointment,
  b: Appointment
) {
  return (
    new Date(a.startsAt).getTime() -
    new Date(b.startsAt).getTime()
  );
}

export function compareByStartDescending(
  a: Appointment,
  b: Appointment
) {
  return (
    new Date(b.startsAt).getTime() -
    new Date(a.startsAt).getTime()
  );
}

export function getCounterpartLabel(
  role: DashboardAppointmentRole,
  appointment: Appointment
) {
  if (role === 'Member') {
    return (
      appointment.therapistName ||
      'Assigned therapist'
    );
  }

  if (role === 'Therapist') {
    return (
      appointment.memberName?.trim() ||
      appointment.memberEmail ||
      'Member'
    );
  }

  const therapist =
    appointment.therapistName ||
    'Therapist';

  const member =
    appointment.memberName?.trim() ||
    appointment.memberEmail ||
    'Member';

  return `${member} with ${therapist}`;
}

export function formatBenefitWindow(
  summary: CurrentMemberBenefitSummary | null
) {
  const enrollment =
    summary?.enrollment;

  if (!enrollment) {
    return 'No active company benefit';
  }

  return `${new Date(
    enrollment.validFrom
  ).toLocaleDateString()} - ${new Date(
    enrollment.validUntil
  ).toLocaleDateString()}`;
}

export function getDocumentationEndpoints(
  role: DashboardAppointmentRole,
  appointmentId: string
) {
  if (role === 'Therapist') {
    return {
      notes: `/appointments/${appointmentId}/notes/therapist`,
      outcomes: `/appointments/${appointmentId}/outcomes/therapist`,
    };
  }

  if (role === 'ProviderAdmin') {
    return {
      notes: `/appointments/${appointmentId}/notes/provider`,
      outcomes: `/appointments/${appointmentId}/outcomes/provider`,
    };
  }

  return {
    notes: '',
    outcomes: `/appointments/${appointmentId}/outcomes/me`,
  };
}

export function getDocumentationVisibilityLabel(
  visibility:
    | AppointmentNoteVisibility
    | AppointmentOutcomeVisibility
) {
  switch (visibility) {
    case 'PRIVATE_PROVIDER':
      return 'Private provider note';

    case 'PROVIDER_ORG':
      return 'Provider org visible';

    case 'MEMBER_SUMMARY':
      return 'Member-safe summary';

    default:
      return visibility;
  }
}