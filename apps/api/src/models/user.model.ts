import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { User } from '../types/user';

const useMock = process.env.USE_MOCK_DB === 'true';

const mockUsers: User[] = [];

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

// -------- MOCK IMPLEMENTATION --------
async function findUserByEmailMock(email: string): Promise<User | null> {
  return mockUsers.find((u) => u.email === email) ?? null;
}

async function createUserMock(user: User): Promise<User> {
  mockUsers.push(user);
  return user;
}

// -------- DB IMPLEMENTATION --------
async function findUserByEmailDb(email: string, trx?: Knex.Transaction): Promise<User | null> {
  const db = getExecutor(trx);
  return (await db<User>('User').where({ email }).first()) ?? null;
}

async function createUserDb(user: User, trx?: Knex.Transaction): Promise<User> {
  const db = getExecutor(trx);
  await db<User>('User').insert(user);
  return user;
}

// -------- PUBLIC MODEL API --------
export async function findUserByEmail(
  email: string,
  trx?: Knex.Transaction
): Promise<User | null> {
  return useMock ? findUserByEmailMock(email) : findUserByEmailDb(email, trx);
}

export async function createUser(
  user: User,
  trx?: Knex.Transaction
): Promise<User> {
  return useMock ? createUserMock(user) : createUserDb(user, trx);
}