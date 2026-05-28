import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { User } from '../types/user';

const useMock = process.env.USE_MOCK_DB === 'true';

const mockUsers: User[] = [];

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

async function findUserByEmailMock(email: string): Promise<User | null> {
  return mockUsers.find((u) => u.email === email) ?? null;
}

async function findUserByIdMock(id: string): Promise<User | null> {
  return mockUsers.find((u) => u.id === id) ?? null;
}

async function createUserMock(user: User): Promise<User> {
  mockUsers.push(user);
  return user;
}

async function markUserEmailVerifiedMock(
  userId: string,
  verifiedAt: Date
): Promise<void> {
  const user = mockUsers.find((u) => u.id === userId);

  if (!user) return;

  user.emailVerifiedAt = verifiedAt;
  user.updatedAt = verifiedAt;
}

async function updateUserPasswordHashMock(
  userId: string,
  passwordHash: string,
  updatedAt: Date
): Promise<void> {
  const user = mockUsers.find((u) => u.id === userId);

  if (!user) return;

  user.passwordHash = passwordHash;
  user.updatedAt = updatedAt;
}

async function findUserByEmailDb(
  email: string,
  trx?: Knex.Transaction
): Promise<User | null> {
  const db = getExecutor(trx);
  return (await db<User>('User').where({ email }).first()) ?? null;
}

async function findUserByIdDb(
  id: string,
  trx?: Knex.Transaction
): Promise<User | null> {
  const db = getExecutor(trx);
  return (await db<User>('User').where({ id }).first()) ?? null;
}

async function createUserDb(user: User, trx?: Knex.Transaction): Promise<User> {
  const db = getExecutor(trx);
  await db<User>('User').insert(user);
  return user;
}

async function markUserEmailVerifiedDb(
  userId: string,
  verifiedAt: Date,
  trx?: Knex.Transaction
): Promise<void> {
  const db = getExecutor(trx);

  await db<User>('User')
    .where({ id: userId })
    .whereNull('emailVerifiedAt')
    .update({
      emailVerifiedAt: verifiedAt,
      updatedAt: verifiedAt,
    });
}

async function updateUserPasswordHashDb(
  userId: string,
  passwordHash: string,
  updatedAt: Date,
  trx?: Knex.Transaction
): Promise<void> {
  const db = getExecutor(trx);

  await db<User>('User').where({ id: userId }).update({
    passwordHash,
    updatedAt,
  });
}

export async function findUserByEmail(
  email: string,
  trx?: Knex.Transaction
): Promise<User | null> {
  return useMock ? findUserByEmailMock(email) : findUserByEmailDb(email, trx);
}

export async function findUserById(
  id: string,
  trx?: Knex.Transaction
): Promise<User | null> {
  return useMock ? findUserByIdMock(id) : findUserByIdDb(id, trx);
}

export async function createUser(
  user: User,
  trx?: Knex.Transaction
): Promise<User> {
  return useMock ? createUserMock(user) : createUserDb(user, trx);
}

export async function markUserEmailVerified(
  userId: string,
  verifiedAt: Date,
  trx?: Knex.Transaction
): Promise<void> {
  return useMock
    ? markUserEmailVerifiedMock(userId, verifiedAt)
    : markUserEmailVerifiedDb(userId, verifiedAt, trx);
}

export async function updateUserPasswordHash(
  userId: string,
  passwordHash: string,
  updatedAt: Date,
  trx?: Knex.Transaction
): Promise<void> {
  return useMock
    ? updateUserPasswordHashMock(userId, passwordHash, updatedAt)
    : updateUserPasswordHashDb(userId, passwordHash, updatedAt, trx);
}