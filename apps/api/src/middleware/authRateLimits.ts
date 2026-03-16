// src/middleware/authRateLimits.ts
import type { Request } from 'express';
import { rateLimit } from './rateLimit';

const ipKey = (req: Request) => req.ip ?? 'unknown';

// Email-based key (normalize!)
const emailKey = (req: Request): string => {
  const email =
    typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : 'unknown';

  return email;
};

/**
 * Broad flood protection for /auth routes.
 * This runs even if CSRF fails, so it blocks spammy invalid requests too.
 */
export const authFloodLimiter = rateLimit({
  prefix: 'auth_flood_ip',
  windowSec: 60, // 1 minute
  max: 120, // 120 requests/min per IP
  key: ipKey,
  message: 'Too many auth requests. Slow down.',
});

/**
 * Login: limit by IP (prevents brute force from one IP).
 */
export const loginIpLimiter = rateLimit({
  prefix: 'login_ip',
  windowSec: 15 * 60, // 15 minutes
  max: 20, // 20 attempts / 15 min / IP
  key: ipKey,
  message: 'Too many login attempts from this IP. Try again later.',
});

/**
 * Login: limit by email (prevents distributed attacks across many IPs).
 */
export const loginEmailLimiter = rateLimit({
  prefix: 'login_email',
  windowSec: 15 * 60, // 15 minutes
  max: 10, // 10 attempts / 15 min / email
  key: emailKey,
  message: 'Too many login attempts for this account. Try again later.',
});

/**
 * Register: limit by IP (prevents signup abuse).
 */
export const registerIpLimiter = rateLimit({
  prefix: 'register_ip',
  windowSec: 60 * 60, // 1 hour
  max: 5, // 5 registrations / hour / IP
  key: ipKey,
  message: 'Too many registrations from this IP. Try again later.',
});

/**
 * Logout: not as sensitive, but still limit spam.
 */
export const logoutIpLimiter = rateLimit({
  prefix: 'logout_ip',
  windowSec: 5 * 60, // 5 minutes
  max: 30, // 30 / 5 min / IP
  key: ipKey,
  message: 'Too many logout requests. Try again later.',
});
