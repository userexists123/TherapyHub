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
    case 'VALIDATION_ERROR':
      return fallback;
    default:
      return fallback;
  }
}