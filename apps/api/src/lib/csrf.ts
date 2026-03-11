import crypto from "crypto";

/**
 * Generates a cryptographically strong CSRF token.
 */
export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("base64url"); // URL-safe
}

/**
 * Constant-time comparison to reduce timing side-channels.
 */
export function safeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}