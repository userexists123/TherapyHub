import crypto, { randomUUID } from 'crypto';
import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import {
  consumeActiveEmailVerificationTokensForUser,
  createEmailVerificationToken,
  findActiveEmailVerificationTokenByUserId,
  findEmailVerificationTokenByHash,
  markEmailVerificationTokenConsumed,
  type EmailVerificationToken,
} from '../models/emailVerificationToken.model';
import { findUserById, markUserEmailVerified } from '../models/user.model';

const useMock = process.env.USE_MOCK_DB === 'true';

const TOKEN_BYTES = 32;
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const RESEND_WINDOW_MS = 60 * 60 * 1000;
const MAX_RESENDS_PER_WINDOW = 3;

export type IssuedEmailVerificationToken = {
  record: EmailVerificationToken;
  rawToken: string;
  expiresAt: Date;
  nextResendAllowedAt: Date;
};

export type EmailVerificationConsumeResult = {
  userId: string;
  email: string;
  verifiedAt: Date;
};

export class EmailVerificationError extends Error {
  readonly code: string;
  readonly retryAfterSeconds?: number;

  constructor(code: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'EmailVerificationError';
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function runInVerificationTransaction<T>(
  callback: (trx?: Knex.Transaction) => Promise<T>
): Promise<T> {
  if (useMock) {
    return callback();
  }

  return getDb().transaction(async (trx) => callback(trx));
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function generateRawToken(): string {
  return crypto.randomBytes(TOKEN_BYTES).toString('base64url');
}

export function hashEmailVerificationToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function secondsUntil(target: Date, now: Date): number {
  return Math.max(1, Math.ceil((target.getTime() - now.getTime()) / 1000));
}

function buildTokenRecord(input: {
  userId: string;
  email: string;
  tokenHash: string;
  now: Date;
  resendCount?: number;
  lastResentAt?: Date | null;
  resendWindowStartedAt?: Date;
  resendWindowCount?: number;
}): EmailVerificationToken {
  const expiresAt = new Date(input.now.getTime() + TOKEN_TTL_MS);
  const nextResendAllowedAt = new Date(
    input.now.getTime() + RESEND_COOLDOWN_MS
  );

  return {
    id: randomUUID(),
    userId: input.userId,
    email: normalizeEmail(input.email),
    tokenHash: input.tokenHash,
    expiresAt,
    consumedAt: null,
    resendCount: input.resendCount ?? 0,
    lastSentAt: input.now,
    lastResentAt: input.lastResentAt ?? null,
    nextResendAllowedAt,
    resendWindowStartedAt: input.resendWindowStartedAt ?? input.now,
    resendWindowCount: input.resendWindowCount ?? 0,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

function issueFreshRecord(input: {
  userId: string;
  email: string;
  now: Date;
  resendCount?: number;
  lastResentAt?: Date | null;
  resendWindowStartedAt?: Date;
  resendWindowCount?: number;
}): {
  rawToken: string;
  record: EmailVerificationToken;
} {
  const rawToken = generateRawToken();
  const tokenHash = hashEmailVerificationToken(rawToken);

  const record = buildTokenRecord({
    userId: input.userId,
    email: input.email,
    tokenHash,
    now: input.now,
    resendCount: input.resendCount,
    lastResentAt: input.lastResentAt,
    resendWindowStartedAt: input.resendWindowStartedAt,
    resendWindowCount: input.resendWindowCount,
  });

  return {
    rawToken,
    record,
  };
}

export async function issueEmailVerificationToken(input: {
  userId: string;
  email: string;
  now?: Date;
}): Promise<IssuedEmailVerificationToken> {
  const now = input.now ?? new Date();

  const { rawToken, record } = issueFreshRecord({
    userId: input.userId,
    email: input.email,
    now,
  });

  await runInVerificationTransaction(async (trx) => {
    await consumeActiveEmailVerificationTokensForUser(input.userId, now, trx);
    await createEmailVerificationToken(record, trx);
  });

  return {
    record,
    rawToken,
    expiresAt: record.expiresAt,
    nextResendAllowedAt: record.nextResendAllowedAt,
  };
}

export async function resendEmailVerificationToken(input: {
  userId: string;
  now?: Date;
}): Promise<IssuedEmailVerificationToken> {
  const now = input.now ?? new Date();

  return runInVerificationTransaction(async (trx) => {
    const currentToken = await findActiveEmailVerificationTokenByUserId(
      input.userId,
      now,
      trx,
      { lockForUpdate: true }
    );

    if (!currentToken) {
      const user = await findUserById(input.userId, trx);

      if (!user) {
        throw new EmailVerificationError(
          'EMAIL_VERIFICATION_TOKEN_NOT_FOUND',
          'No active email verification token exists for this user.'
        );
      }

      if (user.emailVerifiedAt) {
        throw new EmailVerificationError(
          'EMAIL_ALREADY_VERIFIED',
          'Your email is already verified.'
        );
      }

      const { rawToken, record } = issueFreshRecord({
        userId: user.id,
        email: user.email,
        now,
        resendCount: 1,
        lastResentAt: now,
        resendWindowStartedAt: now,
        resendWindowCount: 1,
      });

      await createEmailVerificationToken(record, trx);

      return {
        record,
        rawToken,
        expiresAt: record.expiresAt,
        nextResendAllowedAt: record.nextResendAllowedAt,
      };
    }

    if (currentToken.nextResendAllowedAt.getTime() > now.getTime()) {
      throw new EmailVerificationError(
        'EMAIL_VERIFICATION_RESEND_TOO_SOON',
        'Please wait before requesting another verification email.',
        secondsUntil(currentToken.nextResendAllowedAt, now)
      );
    }

    const isSameWindow =
      now.getTime() - currentToken.resendWindowStartedAt.getTime() <
      RESEND_WINDOW_MS;

    const resendWindowStartedAt = isSameWindow
      ? currentToken.resendWindowStartedAt
      : now;

    const resendWindowCount = isSameWindow
      ? currentToken.resendWindowCount + 1
      : 1;

    if (resendWindowCount > MAX_RESENDS_PER_WINDOW) {
      const resetAt = new Date(
        resendWindowStartedAt.getTime() + RESEND_WINDOW_MS
      );

      throw new EmailVerificationError(
        'EMAIL_VERIFICATION_RESEND_RATE_LIMITED',
        'Too many verification email resend requests. Try again later.',
        secondsUntil(resetAt, now)
      );
    }

    const { rawToken, record: nextToken } = issueFreshRecord({
      userId: currentToken.userId,
      email: currentToken.email,
      now,
      resendCount: currentToken.resendCount + 1,
      lastResentAt: now,
      resendWindowStartedAt,
      resendWindowCount,
    });

    const consumed = await markEmailVerificationTokenConsumed(
      currentToken.id,
      now,
      trx
    );

    if (!consumed) {
      throw new EmailVerificationError(
        'EMAIL_VERIFICATION_TOKEN_USED',
        'Verification token has already been used.'
      );
    }

    await createEmailVerificationToken(nextToken, trx);

    return {
      record: nextToken,
      rawToken,
      expiresAt: nextToken.expiresAt,
      nextResendAllowedAt: nextToken.nextResendAllowedAt,
    };
  });
}

export async function consumeEmailVerificationToken(input: {
  rawToken: string;
  now?: Date;
}): Promise<EmailVerificationConsumeResult> {
  const now = input.now ?? new Date();
  const tokenHash = hashEmailVerificationToken(input.rawToken);

  return runInVerificationTransaction(async (trx) => {
    const token = await findEmailVerificationTokenByHash(tokenHash, trx, {
      lockForUpdate: true,
    });

    if (!token) {
      throw new EmailVerificationError(
        'EMAIL_VERIFICATION_TOKEN_INVALID',
        'Verification token is invalid.'
      );
    }

    if (token.consumedAt) {
      throw new EmailVerificationError(
        'EMAIL_VERIFICATION_TOKEN_USED',
        'Verification token has already been used.'
      );
    }

    if (token.expiresAt.getTime() <= now.getTime()) {
      throw new EmailVerificationError(
        'EMAIL_VERIFICATION_TOKEN_EXPIRED',
        'Verification token has expired.'
      );
    }

    const consumed = await markEmailVerificationTokenConsumed(
      token.id,
      now,
      trx
    );

    if (!consumed) {
      throw new EmailVerificationError(
        'EMAIL_VERIFICATION_TOKEN_USED',
        'Verification token has already been used.'
      );
    }

    await markUserEmailVerified(token.userId, now, trx);

    return {
      userId: token.userId,
      email: token.email,
      verifiedAt: now,
    };
  });
}