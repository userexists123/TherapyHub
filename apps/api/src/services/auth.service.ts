import { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import { findUserByEmail, createUser } from '../models/user.model';
import {
  resolveDefaultActiveContextForUser,
  type SessionActiveContext,
} from '../models/membership.model';
import { hashPassword, verifyPassword } from '../utils/password';
import type { User } from '../types/user';
import {
  bootstrapOrganizationForUser,
  bootstrapPersonalConsumerForUser,
  bootstrapSoloProviderForUser,
} from './onboarding.service';
import type { OrganizationType } from '../models/organization.model';

export type AuthenticatedUser = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  activeContext: SessionActiveContext | null;
};

export type RegisterOrganizationInput =
  | {
      type: 'solo';
      name?: string;
    }
  | {
      type: Exclude<OrganizationType, 'solo'>;
      name: string;
      providerFounderIsTherapist?: boolean;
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
  let activeContext: SessionActiveContext | null = null;

  await db.transaction(async (trx) => {
    await createUser(user, trx);

    const result =
      organization?.type === 'solo'
        ? await bootstrapSoloProviderForUser(
            {
              userId: user.id,
              email: user.email,
              fullName: user.fullName,
            },
            trx
          )
        : organization
          ? await bootstrapOrganizationForUser(
              {
                userId: user.id,
                organizationName: organization.name,
                organizationType: organization.type,
                providerFounderIsTherapist:
                  organization.providerFounderIsTherapist,
              },
              trx
            )
          : await bootstrapPersonalConsumerForUser(
              {
                userId: user.id,
                email: user.email,
                fullName: user.fullName,
              },
              trx
            );

    activeContext = {
      orgId: result.orgId,
      membershipId: result.membershipId,
      kind: result.kind,
      category: result.category,
      roles: result.roles,
    };
  });

  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    activeContext,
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

  const activeContext = await resolveDefaultActiveContextForUser(user.id);

  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    activeContext,
  };
}