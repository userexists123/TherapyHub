export const ERROR_MESSAGE_MAP = {
  INVALID_CREDENTIALS: 'Invalid email or password.',
  EMAIL_EXISTS: 'An account with this email already exists.',
  EMAIL_ALREADY_EXISTS: 'An account already exists with this email.',
  CSRF_INVALID: 'Your session security token is invalid. Please refresh and try again.',
  CSRF_TOKEN_INVALID: 'Your session security token expired. Refresh the page and try again.',
  SESSION_EXPIRED: 'Your session expired. Please sign in again.',
  SESSION_ERROR: 'We could not start your session. Please try again.',
  UNAUTHORIZED: 'Please sign in to continue.',
  AUTHENTICATION_REQUIRED: 'Please sign in to continue.',
  FORBIDDEN: 'You do not have access to this page.',
  NOT_FOUND: 'We could not find what you were looking for.',
  RATE_LIMITED: 'Too many attempts. Please wait and try again.',
  ORG_CONTEXT_REQUIRED: 'Your account does not have an active organization context.',
  CONSUMER_ORG_REQUIRED: 'This action requires a consumer organization context.',
  PROVIDER_ORG_REQUIRED: 'This action requires a provider organization context.',
  SERVICE_RECIPIENT_REQUIRED: 'This action is available only to service recipient contexts.',
  SERVICE_RECIPIENT_CONTEXT_REQUIRED: 'A service recipient context is required for this action.',
  CONSUMER_ADMIN_CONTEXT_REQUIRED: 'A consumer organization admin context is required for this action.',
  PROVIDER_ADMIN_CONTEXT_REQUIRED: 'A provider organization admin context is required for this action.',
  PROVIDER_THERAPIST_CONTEXT_REQUIRED: 'A provider therapist context is required for this action.',
  MANAGED_ORG_ADMIN_CONTEXT_REQUIRED: 'An organization admin context is required for this action.',
  INVITE_ADMIN_CONTEXT_REQUIRED: 'A consumer or provider organization admin context is required to manage invites.',

  ONBOARDING_ALREADY_COMPLETED: 'This account has already completed setup.',
  ONBOARDING_FAILED: 'We could not complete setup. Please try again.',

  FULL_NAME_REQUIRED: 'Full name is required.',
  FULL_NAME_TOO_SHORT: 'Full name must be at least 2 characters.',
  FULL_NAME_TOO_LONG: 'Full name must be 120 characters or less.',
  FULL_NAME_INVALID: 'Full name must include at least one letter.',
  EMAIL_INVALID: 'Enter a valid email address.',
  EMAIL_DOMAIN_INVALID: 'Email domain is invalid.',
  EMAIL_DOMAIN_CANNOT_RECEIVE_MAIL: 'Email domain cannot receive mail.',
  PASSWORD_REQUIRED: 'Password is required.',
  PASSWORD_TOO_SHORT: 'Password must be at least 8 characters.',
  PASSWORD_TOO_LONG: 'Password must be 128 characters or less.',
  PASSWORD_WEAK: 'Password must include at least one letter and one number.',

  EMAIL_NOT_VERIFIED: 'Please verify your email before continuing.',
  EMAIL_VERIFICATION_REQUIRED: 'Please verify your email before continuing.',
  EMAIL_ALREADY_VERIFIED: 'Your email is already verified.',
  EMAIL_VERIFICATION_SEND_FAILED: 'We could not send the verification email. Please try again later.',
  EMAIL_VERIFICATION_TOKEN_INVALID: 'This verification link is invalid.',
  EMAIL_VERIFICATION_TOKEN_EXPIRED: 'This verification link has expired. Please request a new one.',
  EMAIL_VERIFICATION_TOKEN_USED: 'This verification link has already been used.',
  EMAIL_VERIFICATION_TOKEN_NOT_FOUND: 'No active verification link exists. Please request a new one.',
  EMAIL_VERIFICATION_RESEND_TOO_SOON: 'Please wait before requesting another verification email.',
  EMAIL_VERIFICATION_RESEND_RATE_LIMITED: 'Too many verification email requests. Please try again later.',
  EMAIL_VERIFICATION_RESEND_LIMITED: 'Please wait before requesting another verification email.',
  EMAIL_VERIFICATION_RATE_LIMITED: 'Too many verification attempts. Please wait before trying again.',
  VERIFICATION_CODE_INVALID: 'The verification code is invalid.',
  VERIFICATION_CODE_EXPIRED: 'The verification code has expired. Please request a new one.',

  PASSWORD_RESET_TOKEN_INVALID: 'This password reset link is invalid.',
  PASSWORD_RESET_TOKEN_EXPIRED: 'This password reset link has expired. Please request a new one.',
  PASSWORD_RESET_TOKEN_USED: 'This password reset link has already been used.',
  PASSWORD_RESET_RATE_LIMITED: 'Please wait before requesting another password reset email.',

  OAUTH_FAILED: 'Google sign-in could not be completed. Please try again.',
  OAUTH_CANCELLED: 'Google sign-in was cancelled.',
  OAUTH_STATE_INVALID: 'Google sign-in expired. Please try again.',
  OAUTH_PROVIDER_UNAVAILABLE: 'Google sign-in is temporarily unavailable.',
  OAUTH_EMAIL_UNVERIFIED: 'Please verify your email with Google before continuing.',
  OAUTH_ACCOUNT_NOT_LINKED: 'Please verify your existing TherapyHub account before using Google sign-in.',
  OAUTH_ACCOUNT_CONFLICT: 'An account already exists with this email. Please sign in with your original method.',

  OTP_INVALID: 'The one-time code is invalid.',
  OTP_EXPIRED: 'The one-time code has expired. Please request a new one.',
  OTP_ATTEMPTS_EXCEEDED: 'Too many incorrect attempts. Please request a new code.',
  OTP_RATE_LIMITED: 'Please wait before requesting another one-time code.',

  INVITE_INVALID: 'This invite is invalid.',
  INVITE_EXPIRED: 'This invite has expired.',
  INVITE_ALREADY_USED: 'This invite has already been used.',
  INVITE_REVOKED: 'This invite has been revoked.',
  INVITE_ALREADY_EXISTS: 'An active invite already exists for this email in this organization.',
  INVITE_EMAIL_ALREADY_REGISTERED: 'An account with this invite email already exists. Please log in instead.',
  INVITE_EMAIL_MISMATCH: 'Sign in with the email address this invite was sent to.',
  INVITE_ROLE_INVALID: 'This invite role is not valid for the current organization context.',
  INVITE_NOT_FOUND: 'Invite not found.',
  INVITE_ALREADY_ACCEPTED: 'Invite has already been accepted.',
  INVALID_INVITE_STATUS: 'Choose a valid invite status filter.',
  INVALID_ROLES: 'Select at least one valid invite role.',
  INVALID_INVITE_ROLE_COMBINATION: 'This invite role combination is not allowed for the active organization context.',
  INVITES_DISABLED_FOR_CONTEXT: 'Invites are disabled for this context.',

  THERAPIST_PROFILE_NOT_FOUND: 'No therapist profile exists yet for this account.',
  THERAPIST_PROFILE_ALREADY_EXISTS: 'A therapist profile already exists for this account.',
  THERAPIST_PROFILE_INACTIVE: 'This therapist is not currently accepting bookings.',
  AVAILABILITY_SLOT_NOT_FOUND: 'That availability slot could not be found.',
  AVAILABILITY_SLOT_OVERLAP: 'This time range overlaps an existing availability slot.',

  APPOINTMENT_SLOT_NOT_FOUND: 'That appointment slot could not be found.',
  APPOINTMENT_SLOT_NOT_BOOKABLE: 'This slot is no longer bookable.',
  APPOINTMENT_SLOT_ALREADY_RESERVED: 'That slot was already reserved. Please choose another one.',
  APPOINTMENT_NOT_FOUND: 'That appointment could not be found.',
  APPOINTMENT_STATUS_INVALID: 'This appointment cannot be updated from its current status.',
  APPOINTMENT_RESCHEDULE_INVALID: 'This appointment cannot be rescheduled from its current state.',
  APPOINTMENT_NOT_COMPLETED: 'Notes and outcomes can be added only after the appointment is completed.',
  APPOINTMENT_NOTE_CONTENT_REQUIRED: 'Add note content before saving.',
  APPOINTMENT_NOTE_CONTENT_TOO_LONG: 'Note content is too long.',
  APPOINTMENT_NOTE_VISIBILITY_INVALID: 'Choose a valid note visibility.',
  APPOINTMENT_OUTCOME_SUMMARY_REQUIRED: 'Add an outcome summary before saving.',
  APPOINTMENT_OUTCOME_SUMMARY_TOO_LONG: 'Outcome summary is too long.',
  APPOINTMENT_OUTCOME_RECOMMENDATION_INVALID: 'Outcome recommendation must be valid text.',
  APPOINTMENT_OUTCOME_RECOMMENDATION_TOO_LONG: 'Outcome recommendation is too long.',
  APPOINTMENT_OUTCOME_VISIBILITY_INVALID: 'Choose a valid outcome visibility.',

  RESCHEDULE_REQUEST_ALREADY_OPEN: 'This appointment already has an open reschedule request.',
  RESCHEDULE_REQUEST_STATUS_INVALID: 'This reschedule request is no longer open.',
  RESCHEDULE_SLOT_UNCHANGED: 'Choose a different availability slot for rescheduling.',
  RESCHEDULE_SLOT_PROVIDER_MISMATCH: 'The requested slot must belong to the same provider.',
  RESCHEDULE_SLOT_THERAPIST_MISMATCH: 'The requested slot must belong to the same therapist.',
  RESCHEDULE_REQUEST_SELF_RESPONSE_FORBIDDEN: 'The requester cannot accept or decline their own reschedule request.',

  BENEFIT_ENROLLMENT_REQUIRED: 'Organization benefit funding is unavailable. Choose personal/self-pay or contact your organization admin.',
  BENEFIT_ENROLLMENT_INACTIVE: 'Your organization benefit is inactive or outside its valid dates. Choose personal/self-pay to continue.',
  BENEFIT_ENROLLMENT_EXHAUSTED: 'Your organization benefit has no sessions remaining. Choose personal/self-pay to continue.',
  BENEFIT_ENROLLMENT_NOT_FOUND: 'That benefit enrollment could not be found.',
  BENEFIT_ENROLLMENT_HAS_USAGE: 'This enrollment already has usage history. Deactivate it instead of deleting it.',
  BENEFIT_ENROLLMENT_SELECTED_INVALID: 'Selected must be true or false.',
  BENEFIT_PROGRAM_NOT_FOUND: 'That benefit program could not be found.',
  BENEFIT_PROGRAM_INACTIVE: 'That benefit program is not active.',
  BENEFIT_PROGRAM_PRIORITY_INVALID: 'Benefit priority must be zero or a positive whole number.',
  BENEFIT_PROGRAM_NAME_REQUIRED: 'Benefit program name is required.',
  BENEFIT_PROGRAM_SESSIONS_ALLOWED_INVALID: 'Sessions allowed must be a positive whole number.',
  BENEFIT_PROGRAM_VALID_FROM_INVALID: 'Enter a valid benefit start date.',
  BENEFIT_PROGRAM_VALID_UNTIL_INVALID: 'Enter a valid benefit end date.',
  BENEFIT_PROGRAM_DATE_RANGE_INVALID: 'Benefit end date must be after the start date.',
  BENEFIT_PROGRAM_IS_ACTIVE_INVALID: 'Benefit active state must be true or false.',
  BENEFIT_PROGRAM_ID_REQUIRED: 'Choose a benefit program.',
  BENEFIT_ENROLLMENT_ID_REQUIRED: 'Choose a benefit enrollment.',
  BENEFIT_USAGE_LEDGER_NOT_FOUND: 'Benefit usage history could not be found.',
  MEMBER_MEMBERSHIP_ID_REQUIRED: 'Choose a member.',

  PAYMENT_REQUIRED: 'Please complete payment to confirm this booking.',
  PAYMENT_NOT_FOUND: 'That payment could not be found.',
  PAYMENT_FAILED: 'Payment failed. Please try another payment method.',
  PAYMENT_CANCELLED: 'Payment was cancelled before the booking was confirmed.',
  PAYMENT_ALREADY_PROCESSED: 'This payment has already been processed.',
  PAYMENT_WEBHOOK_INVALID: 'Payment confirmation could not be verified.',

  BOOKING_FUNDING_TYPE_INVALID: 'Choose either organization benefit or personal booking funding.',
  BENEFIT_FUNDING_UNAVAILABLE: 'Organization benefit funding is not available for this booking.',
  MEMBER_MEMBERSHIP_NOT_FOUND: 'We could not find your member profile for this context.',
  MEMBER_MEMBERSHIP_ROLE_INVALID: 'The selected membership does not belong to a member.',

  AUDIT_LIMIT_INVALID: 'Audit log limit must be between 1 and 100.',
  AUDIT_ACTION_INVALID: 'Choose a valid audit action filter.',

  VALIDATION_ERROR: 'Please check the form and try again.',
} as const satisfies Record<string, string>;

export type ErrorMessageCode = keyof typeof ERROR_MESSAGE_MAP;

export function isKnownErrorCode(code?: string): code is ErrorMessageCode {
  return Boolean(code && code in ERROR_MESSAGE_MAP);
}

export function getErrorMessage(code?: string, fallback = 'Something went wrong.') {
  if (!code) {
    return fallback;
  }

  if (code === 'VALIDATION_ERROR') {
    return fallback;
  }

  return isKnownErrorCode(code) ? ERROR_MESSAGE_MAP[code] : fallback;
}