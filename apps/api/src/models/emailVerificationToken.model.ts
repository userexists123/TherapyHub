import { getDb } from '../db/knex';
import type { Knex } from 'knex';

const useMock = process.env.USE_MOCK_DB === 'true';

export type EmailVerificationToken = {
  id: string;
  userId: string;
  email: string;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  resendCount: number;
  lastSentAt: Date;
  lastResentAt: Date | null;
  nextResendAllowedAt: Date;
  resendWindowStartedAt: Date;
  resendWindowCount: number;
  createdAt: Date;
  updatedAt: Date;
};

type FindTokenOptions = {
  lockForUpdate?: boolean;
};

const mockTokens: EmailVerificationToken[] = [];

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function isActiveTokenForUser(
  token: EmailVerificationToken,
  userId: string,
  now: Date
): boolean {
  return (
    token.userId === userId &&
    token.consumedAt === null &&
    token.expiresAt.getTime() > now.getTime()
  );
}

// -------- MOCK IMPLEMENTATION --------
async function createEmailVerificationTokenMock(
  token: EmailVerificationToken
): Promise<EmailVerificationToken> {
  mockTokens.push(token);
  return token;
}

async function findEmailVerificationTokenByHashMock(
  tokenHash: string
): Promise<EmailVerificationToken | null> {
  return mockTokens.find((token) => token.tokenHash === tokenHash) ?? null;
}

async function findActiveEmailVerificationTokenByUserIdMock(
  userId: string,
  now: Date
): Promise<EmailVerificationToken | null> {
  return (
    mockTokens
      .filter((token) => isActiveTokenForUser(token, userId, now))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null
  );
}

async function consumeActiveEmailVerificationTokensForUserMock(
  userId: string,
  consumedAt: Date
): Promise<void> {
  for (const token of mockTokens) {
    if (token.userId === userId && token.consumedAt === null) {
      token.consumedAt = consumedAt;
      token.updatedAt = consumedAt;
    }
  }
}

async function markEmailVerificationTokenConsumedMock(
  id: string,
  consumedAt: Date
): Promise<boolean> {
  const token = mockTokens.find((item) => item.id === id);

  if (!token || token.consumedAt !== null) {
    return false;
  }

  token.consumedAt = consumedAt;
  token.updatedAt = consumedAt;
  return true;
}

// -------- DB IMPLEMENTATION --------
async function createEmailVerificationTokenDb(
  token: EmailVerificationToken,
  trx?: Knex.Transaction
): Promise<EmailVerificationToken> {
  const db = getExecutor(trx);
  await db<EmailVerificationToken>('EmailVerificationToken').insert(token);
  return token;
}

async function findEmailVerificationTokenByHashDb(
  tokenHash: string,
  trx?: Knex.Transaction,
  options: FindTokenOptions = {}
): Promise<EmailVerificationToken | null> {
  const db = getExecutor(trx);

  const query = db<EmailVerificationToken>('EmailVerificationToken')
    .where({ tokenHash })
    .first();

  if (options.lockForUpdate && trx) {
    query.forUpdate();
  }

  return (await query) ?? null;
}

async function findActiveEmailVerificationTokenByUserIdDb(
  userId: string,
  now: Date,
  trx?: Knex.Transaction,
  options: FindTokenOptions = {}
): Promise<EmailVerificationToken | null> {
  const db = getExecutor(trx);

  const query = db<EmailVerificationToken>('EmailVerificationToken')
    .where({ userId })
    .whereNull('consumedAt')
    .where('expiresAt', '>', now)
    .orderBy('createdAt', 'desc')
    .first();

  if (options.lockForUpdate && trx) {
    query.forUpdate();
  }

  return (await query) ?? null;
}

async function consumeActiveEmailVerificationTokensForUserDb(
  userId: string,
  consumedAt: Date,
  trx?: Knex.Transaction
): Promise<void> {
  const db = getExecutor(trx);

  await db<EmailVerificationToken>('EmailVerificationToken')
    .where({ userId })
    .whereNull('consumedAt')
    .update({
      consumedAt,
      updatedAt: consumedAt,
    });
}

async function markEmailVerificationTokenConsumedDb(
  id: string,
  consumedAt: Date,
  trx?: Knex.Transaction
): Promise<boolean> {
  const db = getExecutor(trx);

  const updated = await db<EmailVerificationToken>('EmailVerificationToken')
    .where({ id })
    .whereNull('consumedAt')
    .update({
      consumedAt,
      updatedAt: consumedAt,
    });

  return updated > 0;
}

// -------- PUBLIC MODEL API --------
export async function createEmailVerificationToken(
  token: EmailVerificationToken,
  trx?: Knex.Transaction
): Promise<EmailVerificationToken> {
  return useMock
    ? createEmailVerificationTokenMock(token)
    : createEmailVerificationTokenDb(token, trx);
}

export async function findEmailVerificationTokenByHash(
  tokenHash: string,
  trx?: Knex.Transaction,
  options?: FindTokenOptions
): Promise<EmailVerificationToken | null> {
  return useMock
    ? findEmailVerificationTokenByHashMock(tokenHash)
    : findEmailVerificationTokenByHashDb(tokenHash, trx, options);
}

export async function findActiveEmailVerificationTokenByUserId(
  userId: string,
  now: Date,
  trx?: Knex.Transaction,
  options?: FindTokenOptions
): Promise<EmailVerificationToken | null> {
  return useMock
    ? findActiveEmailVerificationTokenByUserIdMock(userId, now)
    : findActiveEmailVerificationTokenByUserIdDb(userId, now, trx, options);
}

export async function consumeActiveEmailVerificationTokensForUser(
  userId: string,
  consumedAt: Date,
  trx?: Knex.Transaction
): Promise<void> {
  return useMock
    ? consumeActiveEmailVerificationTokensForUserMock(userId, consumedAt)
    : consumeActiveEmailVerificationTokensForUserDb(userId, consumedAt, trx);
}

export async function markEmailVerificationTokenConsumed(
  id: string,
  consumedAt: Date,
  trx?: Knex.Transaction
): Promise<boolean> {
  return useMock
    ? markEmailVerificationTokenConsumedMock(id, consumedAt)
    : markEmailVerificationTokenConsumedDb(id, consumedAt, trx);
}

export function clearMockEmailVerificationTokensForTests(): void {
  mockTokens.length = 0;
}