import crypto, { randomUUID } from "crypto";
import type { Knex } from "knex";
import { getDb } from "../db/knex";
import { redisClient } from "../lib/redis";
import {
  findUserByEmail,
  updateUserPasswordHash,
} from "../models/user.model";
import {
  consumeActivePasswordResetTokensForUser,
  createPasswordResetToken,
  findPasswordResetTokenByHash,
  markPasswordResetTokenConsumed,
} from "../models/passwordResetToken.model";
import { hashPassword } from "../utils/password";
import { validatePasswordStrength } from "./emailValidation.service";
import { getMailService } from "./mail";
import { markUserSessionsInvalidated } from "./sessionInvalidation.service";

const useMock = process.env.USE_MOCK_DB === "true";

const TOKEN_BYTES = 32;
const TOKEN_EXPIRY_MINUTES = 30;
const REQUEST_COOLDOWN_MS = 60 * 1000;
const REQUEST_WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 3;
const REQUEST_LIMIT_TTL_SECONDS = 60 * 60;

export type RequestPasswordResetResult = {
  ok: true;
  emailSent: boolean;
  limited: boolean;
};

export type CompletePasswordResetResult = {
  ok: true;
  userId: string;
  email: string;
};

export class PasswordResetError extends Error {
  constructor(
    readonly code:
      | "PASSWORD_RESET_TOKEN_INVALID"
      | "PASSWORD_RESET_TOKEN_EXPIRED"
      | "PASSWORD_RESET_TOKEN_USED"
      | "PASSWORD_WEAK",
    message: string
  ) {
    super(message);
    this.name = "PasswordResetError";
  }
}

type PasswordResetRequestLimitState = {
  windowStartedAt: number;
  count: number;
  nextAllowedAt: number;
};

const mockRequestLimitByEmailHash = new Map<
  string,
  PasswordResetRequestLimitState
>();

export function hashPasswordResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function hashEmailForRateLimit(email: string): string {
  return crypto.createHash("sha256").update(email).digest("hex");
}

function generateRawToken(): string {
  return crypto.randomBytes(TOKEN_BYTES).toString("base64url");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function buildPasswordResetUrl(rawToken: string): string {
  const baseUrl = process.env.APP_BASE_URL ?? process.env.WEB_ORIGIN;

  if (!baseUrl) {
    throw new Error(
      "APP_BASE_URL is required to build password reset links."
    );
  }

  const url = new URL("/reset-password", baseUrl);
  url.searchParams.set("token", rawToken);

  return url.toString();
}

async function runInPasswordResetTransaction<T>(
  callback: (trx?: Knex.Transaction) => Promise<T>
): Promise<T> {
  if (useMock) {
    return callback();
  }

  return getDb().transaction(async (trx) => callback(trx));
}

async function checkMockPasswordResetRequestLimit(
  normalizedEmail: string,
  now: Date
): Promise<boolean> {
  const emailHash = hashEmailForRateLimit(normalizedEmail);
  const nowMs = now.getTime();
  const current = mockRequestLimitByEmailHash.get(emailHash);

  if (
    !current ||
    nowMs - current.windowStartedAt >= REQUEST_WINDOW_MS
  ) {
    mockRequestLimitByEmailHash.set(emailHash, {
      windowStartedAt: nowMs,
      count: 1,
      nextAllowedAt: nowMs + REQUEST_COOLDOWN_MS,
    });

    return true;
  }

  if (
    current.nextAllowedAt > nowMs ||
    current.count >= MAX_REQUESTS_PER_WINDOW
  ) {
    return false;
  }

  current.count += 1;
  current.nextAllowedAt = nowMs + REQUEST_COOLDOWN_MS;

  return true;
}

async function checkRedisPasswordResetRequestLimit(
  normalizedEmail: string,
  now: Date
): Promise<boolean> {
  if (!redisClient.isOpen) {
    throw new Error("PASSWORD_RESET_RATE_LIMIT_UNAVAILABLE");
  }

  const emailHash = hashEmailForRateLimit(normalizedEmail);
  const key = `auth:password-reset-request:${emailHash}`;
  const nowMs = now.getTime();

  // The Lua script makes the read, decision, and update atomic.
  // Returns -1 for corrupt state, 0 when limited, and 1 when allowed.
  let result: number;

  try {
    result = Number(
      await redisClient.eval(
        `
          local raw = redis.call('GET', KEYS[1])
          local state = nil

          if raw then
            local ok, decoded = pcall(cjson.decode, raw)

            if not ok or type(decoded) ~= 'table' or
               type(decoded.windowStartedAt) ~= 'number' or
               type(decoded.count) ~= 'number' or
               type(decoded.nextAllowedAt) ~= 'number' then
              return -1
            end

            state = decoded
          end

          local nowMs = tonumber(ARGV[1])
          local windowMs = tonumber(ARGV[2])
          local cooldownMs = tonumber(ARGV[3])
          local maxRequests = tonumber(ARGV[4])
          local ttlSeconds = tonumber(ARGV[5])

          if not state or nowMs - state.windowStartedAt >= windowMs then
            local fresh = {
              windowStartedAt = nowMs,
              count = 1,
              nextAllowedAt = nowMs + cooldownMs
            }

            redis.call('SET', KEYS[1], cjson.encode(fresh), 'EX', ttlSeconds)
            return 1
          end

          if state.nextAllowedAt > nowMs or state.count >= maxRequests then
            return 0
          end

          local updated = {
            windowStartedAt = state.windowStartedAt,
            count = state.count + 1,
            nextAllowedAt = nowMs + cooldownMs
          }

          redis.call('SET', KEYS[1], cjson.encode(updated), 'EX', ttlSeconds)
          return 1
        `,
        {
          keys: [key],
          arguments: [
            String(nowMs),
            String(REQUEST_WINDOW_MS),
            String(REQUEST_COOLDOWN_MS),
            String(MAX_REQUESTS_PER_WINDOW),
            String(REQUEST_LIMIT_TTL_SECONDS),
          ],
        }
      )
    );
  } catch {
    throw new Error("PASSWORD_RESET_RATE_LIMIT_UNAVAILABLE");
  }

  if (result === -1) {
    throw new Error("PASSWORD_RESET_RATE_LIMIT_UNAVAILABLE");
  }

  return result === 1;
}

async function checkPasswordResetRequestLimit(
  normalizedEmail: string,
  now: Date
): Promise<boolean> {
  if (!normalizedEmail) {
    return false;
  }

  return useMock
    ? checkMockPasswordResetRequestLimit(normalizedEmail, now)
    : checkRedisPasswordResetRequestLimit(normalizedEmail, now);
}

export async function requestPasswordReset(input: {
  email: string;
  now?: Date;
}): Promise<RequestPasswordResetResult> {
  const normalizedEmail = normalizeEmail(input.email);

  if (!normalizedEmail) {
    return { ok: true, emailSent: false, limited: false };
  }

  const now = input.now ?? new Date();

  const allowed = await checkPasswordResetRequestLimit(
    normalizedEmail,
    now
  );

  if (!allowed) {
    return { ok: true, emailSent: false, limited: true };
  }

  const user = await findUserByEmail(normalizedEmail);

  if (!user) {
    return { ok: true, emailSent: false, limited: false };
  }

  const rawToken = generateRawToken();
  const tokenHash = hashPasswordResetToken(rawToken);

  const expiresAt = new Date(
    now.getTime() + TOKEN_EXPIRY_MINUTES * 60 * 1000
  );

  await runInPasswordResetTransaction(async (trx) => {
    await consumeActivePasswordResetTokensForUser(
      user.id,
      now,
      trx
    );

    await createPasswordResetToken(
      {
        id: randomUUID(),
        userId: user.id,
        email: user.email,
        tokenHash,
        expiresAt,
        consumedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      trx
    );
  });

  await getMailService().sendPasswordResetEmail({
    to: {
      email: user.email,
      name: user.fullName ?? undefined,
    },
    url: buildPasswordResetUrl(rawToken),
    expiresInMinutes: TOKEN_EXPIRY_MINUTES,
    metadata: {
      userId: user.id,
      email: user.email,
    },
  });

  return { ok: true, emailSent: true, limited: false };
}

export async function completePasswordReset(input: {
  rawToken: string;
  newPassword: string;
  now?: Date;
}): Promise<CompletePasswordResetResult> {
  const passwordValidation = validatePasswordStrength(
    input.newPassword
  );

  if (!passwordValidation.valid) {
    throw new PasswordResetError(
      "PASSWORD_WEAK",
      passwordValidation.message ?? "Password must be stronger."
    );
  }

  const tokenHash = hashPasswordResetToken(input.rawToken.trim());
  const now = input.now ?? new Date();

  const result = await runInPasswordResetTransaction(async (trx) => {
    const token = await findPasswordResetTokenByHash(
      tokenHash,
      trx,
      { lockForUpdate: true }
    );

    if (!token) {
      throw new PasswordResetError(
        "PASSWORD_RESET_TOKEN_INVALID",
        "This password reset link is invalid."
      );
    }

    if (token.consumedAt) {
      throw new PasswordResetError(
        "PASSWORD_RESET_TOKEN_USED",
        "This password reset link has already been used."
      );
    }

    if (token.expiresAt.getTime() <= now.getTime()) {
      await markPasswordResetTokenConsumed(token.id, now, trx);

      throw new PasswordResetError(
        "PASSWORD_RESET_TOKEN_EXPIRED",
        "This password reset link has expired."
      );
    }

    const passwordHash = await hashPassword(input.newPassword);

    await updateUserPasswordHash(
      token.userId,
      passwordHash,
      now,
      trx
    );

    await markPasswordResetTokenConsumed(token.id, now, trx);

    // If session invalidation fails, the database transaction rolls back.
    // This avoids changing the password while leaving old sessions valid.
    await markUserSessionsInvalidated({
      userId: token.userId,
      now,
    });

    return {
      ok: true as const,
      userId: token.userId,
      email: token.email,
    };
  });

  return result;
}

export function clearMockPasswordResetRateLimitsForTests(): void {
  mockRequestLimitByEmailHash.clear();
}