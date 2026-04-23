export function getErrorMessage(code?: string, fallback = 'Something went wrong.') {
  switch (code) {
    case 'INVALID_CREDENTIALS':
      return 'Invalid email or password.';
    case 'EMAIL_EXISTS':
      return 'An account with this email already exists.';
    case 'CSRF_INVALID':
      return 'Your session security token is invalid. Please refresh and try again.';
    case 'SESSION_EXPIRED':
      return 'Your session expired. Please sign in again.';
    case 'UNAUTHORIZED':
      return 'Please sign in to continue.';
    case 'FORBIDDEN':
      return 'You do not have access to this page.';
    case 'ORG_CONTEXT_REQUIRED':
      return 'Your account does not have an active organization context.';
    case 'INVITE_INVALID':
      return 'This invite is invalid.';
    case 'INVITE_EXPIRED':
      return 'This invite has expired.';
    case 'INVITE_ALREADY_USED':
      return 'This invite has already been used.';
    case 'INVITE_REVOKED':
      return 'This invite has been revoked.';
    case 'INVITE_EMAIL_ALREADY_REGISTERED':
      return 'An account with this invite email already exists. Please log in instead.';
    case 'THERAPIST_PROFILE_NOT_FOUND':
      return 'No therapist profile exists yet for this account.';
    case 'THERAPIST_PROFILE_ALREADY_EXISTS':
      return 'A therapist profile already exists for this account.';
    case 'THERAPIST_PROFILE_INACTIVE':
      return 'This therapist is not currently accepting bookings.';
    case 'AVAILABILITY_SLOT_NOT_FOUND':
      return 'That availability slot could not be found.';
    case 'AVAILABILITY_SLOT_OVERLAP':
      return 'This time range overlaps an existing availability slot.';
    case 'APPOINTMENT_SLOT_NOT_FOUND':
      return 'That appointment slot could not be found.';
    case 'APPOINTMENT_SLOT_NOT_BOOKABLE':
      return 'This slot is no longer bookable.';
    case 'APPOINTMENT_SLOT_ALREADY_RESERVED':
      return 'That slot was already reserved. Please choose another one.';
    case 'APPOINTMENT_NOT_FOUND':
      return 'That appointment could not be found.';
    case 'APPOINTMENT_STATUS_INVALID':
      return 'This appointment cannot be updated from its current status.';
    case 'BENEFIT_ENROLLMENT_REQUIRED':
      return 'You need an active company benefit before you can book this session.';
    case 'BENEFIT_ENROLLMENT_INACTIVE':
      return 'Your current company benefit is inactive or outside its valid dates.';
    case 'BENEFIT_ENROLLMENT_EXHAUSTED':
      return 'Your company benefit has no sessions remaining.';
    case 'VALIDATION_ERROR':
      return fallback;
    default:
      return fallback;
  }
}