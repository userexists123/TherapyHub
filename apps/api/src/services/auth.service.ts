import { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import { findUserByEmail, createUser } from '../models/user.model';
import {
  findMembershipByUserAndOrg,
  resolveDefaultOrgContextForUser,
} from '../models/membership.model';
import { hashPassword, verifyPassword } from '../utils/password';
import type { User } from '../types/user';
import { bootstrapOrgForUser } from './onboarding.service';
import type { OrgRole } from '../auth/roles';

export type AuthenticatedUser = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  orgId: string | null;
  role: OrgRole | null;
  membershipId: string | null;
};

export async function registerUser(
  email: string,
  password: string,
  fullName?: string
): Promise<AuthenticatedUser> {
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

  let orgId: string | null = null;
  let role: OrgRole | null = null;
  let membershipId: string | null = null;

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

    const membership = await findMembershipByUserAndOrg(user.id, result.orgId, trx);
    membershipId = membership?.id ?? null;
  });

  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId,
    role,
    membershipId,
  };
}

export async function loginUser(
  email: string,
  password: string
): Promise<AuthenticatedUser> {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await findUserByEmail(normalizedEmail);
  if (!user) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const orgContext = await resolveDefaultOrgContextForUser(user.id);

  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: orgContext.orgId,
    role: orgContext.role,
    membershipId: orgContext.membershipId,
  };
}