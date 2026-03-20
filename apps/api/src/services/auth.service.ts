import { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import { findUserByEmail, createUser } from '../models/user.model';
import { findMembershipByUserId } from '../models/membership.model';
import { hashPassword, verifyPassword } from '../utils/password';
import type { User } from '../types/user';
import { bootstrapOrgForUser } from './onboarding.service';

export async function registerUser(
  email: string,
  password: string,
  fullName?: string
) {
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    throw new Error('EMAIL_EXISTS');
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  const user: User = {
    id: randomUUID(),
    email: normalizedEmail,
    passwordHash,
    fullName: fullName?.trim() || null,
    isPlatformAdmin: false,
    createdAt: now,
    updatedAt: now,
  };

  const db = getDb();

  let orgId: string;
  let role: import('../auth/roles').OrgRole;

  await db.transaction(async (trx) => {
    await createUser(user, trx);

    const result = await bootstrapOrgForUser(
      {
        userId: user.id,
        fullName: user.fullName,
      },
      trx
    );

    orgId = result.orgId;
    role = result.role;
  });

  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: orgId!,
    role: role!,
  };
}

export async function loginUser(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await findUserByEmail(normalizedEmail);
  if (!user) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const membership = await findMembershipByUserId(user.id);

  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: membership?.orgId ?? null,
    role: membership?.role ?? null,
  };
}