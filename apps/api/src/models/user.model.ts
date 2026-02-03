import { User } from '../types/user';
import { getDb } from '../db/knex';

const useMock = process.env.USE_MOCK_DB === 'true';

const mockUsers: User[] = [];

// -------- MOCK IMPLEMENTATION --------
async function findUserByEmailMock(email: string): Promise<User | null> {
  return mockUsers.find((u) => u.email === email) ?? null;
}

async function createUserMock(user: User): Promise<User> {
  mockUsers.push(user);
  return user;
}

// -------- DB IMPLEMENTATION --------
async function findUserByEmailDb(email: string): Promise<User | null> {
  const db = getDb();
  return (await db<User>('"User"').where({ email }).first()) ?? null;
}

async function createUserDb(user: User): Promise<User> {
  try {
    const db = getDb();
    await db<User>('"User"').insert(user);
    return user;
  } catch (error) {
    console.error('Error inserting user into database:', error);
    throw error;
  }
}

// -------- PUBLIC MODEL API --------
export async function findUserByEmail(email: string): Promise<User | null> {
  return useMock ? findUserByEmailMock(email) : findUserByEmailDb(email);
}

export async function createUser(user: User): Promise<User> {
  return useMock ? createUserMock(user) : createUserDb(user);
}
