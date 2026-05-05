import { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import { findUserByEmail, createUser } from '../models/user.model';
import { resolveDefaultOrgContextForUser } from '../models/membership.model';
import { hashPassword, verifyPassword } from '../utils/password';
import type { User } from '../types/user';
import { bootstrapOrganizationForUser } from './onboarding.service';
import type { OrgRole } from '../auth/roles';
import { getPrimaryRole } from '../auth/roles';
import type { OrganizationType } from '../models/organization.model';

export type AuthenticatedUser = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  orgId: string | null;
  roles: OrgRole[];
  role: OrgRole | null;
  membershipId: string | null;
};

export type RegisterOrganizationInput = {
  name: string;
  type: OrganizationType;
};

export async function registerUser(
  email: string,
  password: string,
  fullName?: string,
  organization?: RegisterOrganizationInput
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
  let roles: OrgRole[] = [];
  let membershipId: string | null = null;

  await db.transaction(async (trx) => {
    await createUser(user, trx);

    if (organization) {
      const result = await bootstrapOrganizationForUser(
        {
          userId: user.id,
          organizationName: organization.name,
          organizationType: organization.type,
        },
        trx
      );

      orgId = result.orgId;
      roles = result.roles;
      membershipId = result.membershipId;
    }
  });

  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId,
    roles,
    role: getPrimaryRole(roles),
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
    roles: orgContext.roles,
    role: orgContext.role,
    membershipId: orgContext.membershipId,
  };
}