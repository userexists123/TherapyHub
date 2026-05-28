import type { Knex } from 'knex';
import { getDb } from '../db/knex';

export type AuthProvider = 'google';

export type ProviderAccount = {
  id: string;
  userId: string;
  provider: AuthProvider;
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
};

const useMock = process.env.USE_MOCK_DB === 'true';
const mockProviderAccounts: ProviderAccount[] = [];

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function findProviderAccount(
  provider: AuthProvider,
  providerAccountId: string,
  trx?: Knex.Transaction
): Promise<ProviderAccount | null> {
  if (useMock) {
    return (
      mockProviderAccounts.find(
        (account) =>
          account.provider === provider &&
          account.providerAccountId === providerAccountId
      ) ?? null
    );
  }

  const db = getExecutor(trx);

  return (
    (await db<ProviderAccount>('ProviderAccount')
      .where({ provider, providerAccountId })
      .first()) ?? null
  );
}

export async function findProviderAccountByUser(
  provider: AuthProvider,
  userId: string,
  trx?: Knex.Transaction
): Promise<ProviderAccount | null> {
  if (useMock) {
    return (
      mockProviderAccounts.find(
        (account) => account.provider === provider && account.userId === userId
      ) ?? null
    );
  }

  const db = getExecutor(trx);

  return (
    (await db<ProviderAccount>('ProviderAccount')
      .where({ provider, userId })
      .first()) ?? null
  );
}

export async function createProviderAccount(
  account: ProviderAccount,
  trx?: Knex.Transaction
): Promise<ProviderAccount> {
  if (useMock) {
    mockProviderAccounts.push(account);
    return account;
  }

  const db = getExecutor(trx);
  await db<ProviderAccount>('ProviderAccount').insert(account);
  return account;
}

export async function touchProviderAccountLogin(
  accountId: string,
  loginAt: Date,
  trx?: Knex.Transaction
): Promise<void> {
  if (useMock) {
    const account = mockProviderAccounts.find((item) => item.id === accountId);

    if (account) {
      account.lastLoginAt = loginAt;
      account.updatedAt = loginAt;
    }

    return;
  }

  const db = getExecutor(trx);

  await db<ProviderAccount>('ProviderAccount').where({ id: accountId }).update({
    lastLoginAt: loginAt,
    updatedAt: loginAt,
  });
}

export function clearMockProviderAccountsForTests(): void {
  mockProviderAccounts.splice(0, mockProviderAccounts.length);
}