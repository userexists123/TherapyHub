import { getDb } from '../db/knex';
import type { Knex } from 'knex';

const useMock = process.env.USE_MOCK_DB === 'true';

export type PasswordResetToken = {
  id: string;
  userId: string;
  email: string;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type FindTokenOptions = {
  lockForUpdate?: boolean;
};

const mockTokens: PasswordResetToken[] = [];

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

async function createPasswordResetTokenMock(
  token: PasswordResetToken
): Promise<PasswordResetToken> {
  mockTokens.push(token);
  return token;
}

async function findPasswordResetTokenByHashMock(
  tokenHash: string
): Promise<PasswordResetToken | null> {
  return mockTokens.find((token) => token.tokenHash === tokenHash) ?? null;
}

async function consumeActivePasswordResetTokensForUserMock(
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

async function markPasswordResetTokenConsumedMock(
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

async function createPasswordResetTokenDb(
  token: PasswordResetToken,
  trx?: Knex.Transaction
): Promise<PasswordResetToken> {
  const db = getExecutor(trx);
  await db<PasswordResetToken>('PasswordResetToken').insert(token);
  return token;
}

async function findPasswordResetTokenByHashDb(
  tokenHash: string,
  trx?: Knex.Transaction,
  options: FindTokenOptions = {}
): Promise<PasswordResetToken | null> {
  const db = getExecutor(trx);

  const query = db<PasswordResetToken>('PasswordResetToken')
    .where({ tokenHash })
    .first();

  if (options.lockForUpdate && trx) {
    query.forUpdate();
  }

  return (await query) ?? null;
}

async function consumeActivePasswordResetTokensForUserDb(
  userId: string,
  consumedAt: Date,
  trx?: Knex.Transaction
): Promise<void> {
  const db = getExecutor(trx);

  await db<PasswordResetToken>('PasswordResetToken')
    .where({ userId })
    .whereNull('consumedAt')
    .update({
      consumedAt,
      updatedAt: consumedAt,
    });
}

async function markPasswordResetTokenConsumedDb(
  id: string,
  consumedAt: Date,
  trx?: Knex.Transaction
): Promise<boolean> {
  const db = getExecutor(trx);

  const updated = await db<PasswordResetToken>('PasswordResetToken')
    .where({ id })
    .whereNull('consumedAt')
    .update({
      consumedAt,
      updatedAt: consumedAt,
    });

  return updated > 0;
}

export async function createPasswordResetToken(
  token: PasswordResetToken,
  trx?: Knex.Transaction
): Promise<PasswordResetToken> {
  return useMock
    ? createPasswordResetTokenMock(token)
    : createPasswordResetTokenDb(token, trx);
}

export async function findPasswordResetTokenByHash(
  tokenHash: string,
  trx?: Knex.Transaction,
  options?: FindTokenOptions
): Promise<PasswordResetToken | null> {
  return useMock
    ? findPasswordResetTokenByHashMock(tokenHash)
    : findPasswordResetTokenByHashDb(tokenHash, trx, options);
}

export async function consumeActivePasswordResetTokensForUser(
  userId: string,
  consumedAt: Date,
  trx?: Knex.Transaction
): Promise<void> {
  return useMock
    ? consumeActivePasswordResetTokensForUserMock(userId, consumedAt)
    : consumeActivePasswordResetTokensForUserDb(userId, consumedAt, trx);
}

export async function markPasswordResetTokenConsumed(
  id: string,
  consumedAt: Date,
  trx?: Knex.Transaction
): Promise<boolean> {
  return useMock
    ? markPasswordResetTokenConsumedMock(id, consumedAt)
    : markPasswordResetTokenConsumedDb(id, consumedAt, trx);
}

export function clearMockPasswordResetTokensForTests(): void {
  mockTokens.length = 0;
}