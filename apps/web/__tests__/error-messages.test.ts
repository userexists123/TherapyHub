import {
  ERROR_MESSAGE_MAP,
  getErrorMessage,
  isKnownErrorCode,
} from '@/lib/error-messages';

describe('error messages', () => {
  it('maps common auth and session error codes', () => {
    expect(getErrorMessage('INVALID_CREDENTIALS')).toBe('Invalid email or password.');
    expect(getErrorMessage('EMAIL_EXISTS')).toBe('An account with this email already exists.');
    expect(getErrorMessage('SESSION_EXPIRED')).toBe('Your session expired. Please sign in again.');
    expect(getErrorMessage('UNAUTHORIZED')).toBe('Please sign in to continue.');
    expect(getErrorMessage('FORBIDDEN')).toBe('You do not have access to this page.');
  });

  it('maps verification, password reset, OAuth, and OTP error codes', () => {
    expect(getErrorMessage('EMAIL_VERIFICATION_REQUIRED')).toBe(
      'Please verify your email before continuing.'
    );
    expect(getErrorMessage('EMAIL_VERIFICATION_TOKEN_EXPIRED')).toBe(
      'This verification link has expired. Please request a new one.'
    );
    expect(getErrorMessage('PASSWORD_RESET_TOKEN_EXPIRED')).toBe(
      'This password reset link has expired. Please request a new one.'
    );
    expect(getErrorMessage('OAUTH_ACCOUNT_CONFLICT')).toBe(
      'An account already exists with this email. Please sign in with your original method.'
    );
    expect(getErrorMessage('OTP_ATTEMPTS_EXCEEDED')).toBe(
      'Too many incorrect attempts. Please request a new code.'
    );
  });

  it('maps invite error codes', () => {
    expect(getErrorMessage('INVITE_INVALID')).toBe('This invite is invalid.');
    expect(getErrorMessage('INVITE_EXPIRED')).toBe('This invite has expired.');
    expect(getErrorMessage('INVITE_ALREADY_USED')).toBe('This invite has already been used.');
    expect(getErrorMessage('INVITE_REVOKED')).toBe('This invite has been revoked.');
    expect(getErrorMessage('INVITE_EMAIL_MISMATCH')).toBe(
      'Sign in with the email address this invite was sent to.'
    );
  });

  it('maps booking, benefit, and payment error codes', () => {
    expect(getErrorMessage('APPOINTMENT_SLOT_ALREADY_RESERVED')).toBe(
      'That slot was already reserved. Please choose another one.'
    );
    expect(getErrorMessage('APPOINTMENT_STATUS_INVALID')).toBe(
      'This appointment cannot be updated from its current status.'
    );
    expect(getErrorMessage('BENEFIT_ENROLLMENT_EXHAUSTED')).toBe(
      'Your organization benefit has no sessions remaining. Choose personal/self-pay to continue.'
    );
    expect(getErrorMessage('BENEFIT_ENROLLMENT_INACTIVE')).toBe(
      'Your organization benefit is inactive or outside its valid dates. Choose personal/self-pay to continue.'
    );
    expect(getErrorMessage('BENEFIT_ENROLLMENT_REQUIRED')).toBe(
      'Organization benefit funding is unavailable. Choose personal/self-pay or contact your organization admin.'
    );
    expect(getErrorMessage('BOOKING_FUNDING_TYPE_INVALID')).toBe(
      'Choose either organization benefit or personal booking funding.'
    );
    expect(getErrorMessage('PAYMENT_REQUIRED')).toBe(
      'Please complete payment to confirm this booking.'
    );
    expect(getErrorMessage('PAYMENT_FAILED')).toBe(
      'Payment failed. Please try another payment method.'
    );
  });

  it('uses fallback text for validation, missing, and unknown codes', () => {
    expect(getErrorMessage(undefined, 'Local fallback.')).toBe('Local fallback.');
    expect(getErrorMessage('UNKNOWN_CODE', 'Local fallback.')).toBe('Local fallback.');
    expect(getErrorMessage('VALIDATION_ERROR', 'Email is required.')).toBe('Email is required.');
  });

  it('exposes a typed map and known-code guard for future screens', () => {
    expect(ERROR_MESSAGE_MAP.EMAIL_VERIFICATION_REQUIRED).toBe(
      'Please verify your email before continuing.'
    );
    expect(ERROR_MESSAGE_MAP.PAYMENT_REQUIRED).toBe(
      'Please complete payment to confirm this booking.'
    );
    expect(ERROR_MESSAGE_MAP.BENEFIT_ENROLLMENT_EXHAUSTED).toBe(
      'Your organization benefit has no sessions remaining. Choose personal/self-pay to continue.'
    );
    expect(isKnownErrorCode('PAYMENT_REQUIRED')).toBe(true);
    expect(isKnownErrorCode('BENEFIT_ENROLLMENT_EXHAUSTED')).toBe(true);
    expect(isKnownErrorCode('UNKNOWN_CODE')).toBe(false);
  });
});