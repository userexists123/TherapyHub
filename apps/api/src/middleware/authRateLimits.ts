
import type { Request } from "express";
import crypto from "crypto";
import { rateLimit } from "./rateLimit";

const ipKey = (req: Request) => req.ip ?? "unknown";

const normalizeEmail = (email: unknown): string =>
  typeof email === "string"
    ? email.trim().toLowerCase()
    : "unknown";

/**
 * Hash email addresses before including them in Redis keys.
 * This avoids storing raw email addresses in rate-limit key names.
 */
const emailKey = (req: Request): string =>
  safeEmailHashKey(req);

const safeEmailHashKey = (req: Request): string =>
  crypto
    .createHash("sha256")
    .update(normalizeEmail(req.body?.email))
    .digest("hex");

/**
 * Hash the complete reset token instead of using a token prefix.
 */
const tokenPrefixKey = (req: Request): string => {
  const token =
    typeof req.body?.token === "string"
      ? req.body.token.trim()
      : "";

  if (!token) {
    return "unknown";
  }

  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};

export const authFloodLimiter = rateLimit({
  prefix: "auth_flood_ip",
  windowSec: 60,
  max: 120,
  key: ipKey,
  message: "Too many auth requests. Slow down.",
});

export const emailCheckIpLimiter = rateLimit({
  prefix: "email_check_ip",
  windowSec: 10 * 60,
  max: 60,
  key: ipKey,
  message: "Too many email checks. Try again later.",
});

export const loginIpLimiter = rateLimit({
  prefix: "login_ip",
  windowSec: 15 * 60,
  max: 20,
  key: ipKey,
  message: "Too many login attempts from this IP. Try again later.",
});

export const loginEmailLimiter = rateLimit({
  prefix: "login_email",
  windowSec: 15 * 60,
  max: 10,
  key: emailKey,
  message: "Too many login attempts for this account. Try again later.",
});

export const registerIpLimiter = rateLimit({
  prefix: "register_ip",
  windowSec: 60 * 60,
  max: 5,
  key: ipKey,
  message: "Too many registrations from this IP. Try again later.",
});

export const forgotPasswordIpLimiter = rateLimit({
  prefix: "forgot_password_ip",
  windowSec: 60 * 60,
  max: 10,
  key: ipKey,
  message: "Too many password reset requests. Try again later.",
});

export const forgotPasswordEmailLimiter = rateLimit({
  prefix: "forgot_password_email",
  windowSec: 60 * 60,
  max: 5,
  key: safeEmailHashKey,
  message: "Too many password reset requests. Try again later.",
});

export const resetPasswordIpLimiter = rateLimit({
  prefix: "reset_password_ip",
  windowSec: 15 * 60,
  max: 20,
  key: ipKey,
  message: "Too many password reset attempts. Try again later.",
});

export const resetPasswordTokenLimiter = rateLimit({
  prefix: "reset_password_token",
  windowSec: 15 * 60,
  max: 8,
  key: tokenPrefixKey,
  message: "Too many password reset attempts. Try again later.",
});

export const verifyEmailIpLimiter = rateLimit({
  prefix: "verify_email_ip",
  windowSec: 15 * 60,
  max: 30,
  key: ipKey,
  message: "Too many verification attempts. Try again later.",
});

export const resendVerificationIpLimiter = rateLimit({
  prefix: "resend_verification_ip",
  windowSec: 60 * 60,
  max: 10,
  key: ipKey,
  message: "Too many verification resend requests. Try again later.",
});

export const googleOAuthStartIpLimiter = rateLimit({
  prefix: "google_oauth_start_ip",
  windowSec: 10 * 60,
  max: 30,
  key: ipKey,
  message: "Too many Google sign-in attempts. Try again later.",
});

export const googleOAuthCallbackIpLimiter = rateLimit({
  prefix: "google_oauth_callback_ip",
  windowSec: 10 * 60,
  max: 60,
  key: ipKey,
  message: "Too many Google sign-in attempts. Try again later.",
});

export const logoutIpLimiter = rateLimit({
  prefix: "logout_ip",
  windowSec: 5 * 60,
  max: 30,
  key: ipKey,
  message: "Too many logout requests. Try again later.",
});
