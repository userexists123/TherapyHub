// src/middleware/authRateLimits.ts
import type { Request } from 'express';
import { rateLimit } from './rateLimit';

const ipKey = (req: Request) => req.ip ?? 'unknown';

// Email-based key (normalize!)
const emailKey = (req: Request): string => {
  const email =
    typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : 'unknown';

  return email;
};

/**
 * Broad flood protection for /auth routes.
 * This runs even if CSRF fails, so it blocks spammy invalid requests too.
 */
export const authFloodLimiter = rateLimit({
  prefix: 'auth_flood_ip',
  windowSec: 60,
  max: 120,
  key: ipKey,
  message: 'Too many auth requests. Slow down.',
});

/**
 * Registration email checks call DNS and user lookup, so keep them bounded.
 */
export const emailCheckIpLimiter = rateLimit({
  prefix: 'email_check_ip',
  windowSec: 10 * 60,
  max: 60,
  key: ipKey,
  message: 'Too many email checks. Try again later.',
});

/**
 * Login: limit by IP (prevents brute force from one IP).
 */
export const loginIpLimiter = rateLimit({
  prefix: 'login_ip',
  windowSec: 15 * 60,
  max: 20,
  key: ipKey,
  message: 'Too many login attempts from this IP. Try again later.',
});

/**
 * Login: limit by email (prevents distributed attacks across many IPs).
 */
export const loginEmailLimiter = rateLimit({
  prefix: 'login_email',
  windowSec: 15 * 60,
  max: 10,
  key: emailKey,
  message: 'Too many login attempts for this account. Try again later.',
});

/**
 * Register: limit by IP (prevents signup abuse).
 */
export const registerIpLimiter = rateLimit({
  prefix: 'register_ip',
  windowSec: 60 * 60,
  max: 5,
  key: ipKey,
  message: 'Too many registrations from this IP. Try again later.',
});

/**
 * Email verification token submission.
 * May 20 attaches this to /auth/verify-email.
 */
export const verifyEmailIpLimiter = rateLimit({
  prefix: 'verify_email_ip',
  windowSec: 15 * 60,
  max: 30,
  key: ipKey,
  message: 'Too many verification attempts. Try again later.',
});

/**
 * Verification resend endpoint-level protection.
 * The emailVerification.service also enforces per-token cooldown/window limits.
 */
export const resendVerificationIpLimiter = rateLimit({
  prefix: 'resend_verification_ip',
  windowSec: 60 * 60,
  max: 10,
  key: ipKey,
  message: 'Too many verification resend requests. Try again later.',
});

/**
 * Logout: not as sensitive, but still limit spam.
 */
export const logoutIpLimiter = rateLimit({
  prefix: 'logout_ip',
  windowSec: 5 * 60,
  max: 30,
  key: ipKey,
  message: 'Too many logout requests. Try again later.',
});