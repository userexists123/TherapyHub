import { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import { createUser, findUserByEmail } from '../models/user.model';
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
import { issueEmailVerificationToken } from './emailVerification.service';
import { getMailService } from './mail';

export type AuthenticatedUser = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  emailVerifiedAt: string | null;
  activeContext: SessionActiveContext | null;
};

export type VerificationEmailDelivery = {
  required: boolean;
  emailSent: boolean;
  nextResendAllowedAt: string | null;
};

export type RegisteredUserResult = AuthenticatedUser & {
  verification: VerificationEmailDelivery;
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

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;

  if (value instanceof Date) {
    return value.toISOString();
  }

  return new Date(value).toISOString();
}

function buildVerificationUrl(rawToken: string): string {
  const baseUrl = process.env.APP_BASE_URL ?? process.env.WEB_ORIGIN;

  if (!baseUrl) {
    throw new Error('APP_BASE_URL is required to build verification links.');
  }

  const url = new URL('/verify-email', baseUrl);
  url.searchParams.set('token', rawToken);

  return url.toString();
}

async function issueAndSendVerificationEmail(input: {
  userId: string;
  email: string;
}): Promise<VerificationEmailDelivery> {
  const issued = await issueEmailVerificationToken({
    userId: input.userId,
    email: input.email,
  });

  try {
    await getMailService().sendVerificationEmail({
      to: { email: input.email },
      url: buildVerificationUrl(issued.rawToken),
      expiresInMinutes: 24 * 60,
      metadata: {
        userId: input.userId,
        email: input.email,
        tokenId: issued.record.id,
      },
    });

    return {
      required: true,
      emailSent: true,
      nextResendAllowedAt: issued.nextResendAllowedAt.toISOString(),
    };
  } catch (err) {
    console.error('EMAIL_VERIFICATION_SEND_FAILED:', err);

    return {
      required: true,
      emailSent: false,
      nextResendAllowedAt: issued.nextResendAllowedAt.toISOString(),
    };
  }
}

export async function registerUser(
  email: string,
  password: string,
  fullName?: string,
  organization?: RegisterOrganizationInput
): Promise<RegisteredUserResult> {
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
    emailVerifiedAt: null,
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

  const verification = await issueAndSendVerificationEmail({
    userId: user.id,
    email: user.email,
  });

  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    emailVerifiedAt: null,
    activeContext,
    verification,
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

  if (!user.passwordHash) {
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
    emailVerifiedAt: toIsoOrNull(user.emailVerifiedAt),
    activeContext,
  };
}