import { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import { createUser, findUserByEmail, findUserById } from '../models/user.model';
import {
  createProviderAccount,
  findProviderAccount,
  findProviderAccountByUser,
  touchProviderAccountLogin,
} from '../models/providerAccount.model';
import {
  resolveDefaultActiveContextForUser,
  type SessionActiveContext,
} from '../models/membership.model';
import { bootstrapPersonalConsumerForUser } from './onboarding.service';
import type { AuthenticatedUser } from './auth.service';
import type { User } from '../types/user';

const GOOGLE_AUTHORIZATION_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/userinfo';

export const GOOGLE_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export type GoogleOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type GoogleProfile = {
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
  avatarUrl: string | null;
};

type GoogleTokenResponse = {
  access_token?: string;
  error?: string;
  error_description?: string;
};

type GoogleUserInfoResponse = {
  sub?: string;
  email?: string;
  email_verified?: boolean | 'true' | 'false';
  name?: string;
  picture?: string;
};

export class GoogleOAuthError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'GoogleOAuthError';
    this.code = code;
  }
}

function getRequiredEnv(key: string): string {
  const value = process.env[key]?.trim();

  if (!value) {
    throw new GoogleOAuthError(
      'OAUTH_PROVIDER_UNAVAILABLE',
      `${key} is not configured.`
    );
  }

  return value;
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const apiBaseUrl =
    process.env.API_BASE_URL?.trim() || `http://localhost:${process.env.PORT || 4000}`;

  return {
    clientId: getRequiredEnv('GOOGLE_OAUTH_CLIENT_ID'),
    clientSecret: getRequiredEnv('GOOGLE_OAUTH_CLIENT_SECRET'),
    redirectUri:
      process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() ||
      `${apiBaseUrl.replace(/\/$/, '')}/auth/google/callback`,
  };
}

export function buildGoogleAuthorizationUrl(input: {
  state: string;
  config?: GoogleOAuthConfig;
}): string {
  const config = input.config ?? getGoogleOAuthConfig();
  const url = new URL(GOOGLE_AUTHORIZATION_ENDPOINT);

  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', input.state);
  url.searchParams.set('access_type', 'online');
  url.searchParams.set('include_granted_scopes', 'true');
  url.searchParams.set('prompt', 'select_account');

  return url.toString();
}

async function exchangeCodeForTokens(input: {
  code: string;
  config?: GoogleOAuthConfig;
}): Promise<GoogleTokenResponse> {
  const config = input.config ?? getGoogleOAuthConfig();

  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      code: input.code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const data = (await response.json().catch(() => ({}))) as GoogleTokenResponse;

  if (!response.ok || !data.access_token) {
    throw new GoogleOAuthError(
      'OAUTH_TOKEN_EXCHANGE_FAILED',
      data.error_description || 'Could not complete Google sign-in.'
    );
  }

  return data;
}

async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfoResponse> {
  const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = (await response.json().catch(() => ({}))) as GoogleUserInfoResponse;

  if (!response.ok) {
    throw new GoogleOAuthError(
      'OAUTH_PROFILE_FETCH_FAILED',
      'Could not read your Google profile.'
    );
  }

  return data;
}

export async function getGoogleProfileFromCode(input: {
  code: string;
  config?: GoogleOAuthConfig;
}): Promise<GoogleProfile> {
  const tokens = await exchangeCodeForTokens(input);
  const profile = await fetchGoogleUserInfo(tokens.access_token as string);

  const providerAccountId = typeof profile.sub === 'string' ? profile.sub.trim() : '';
  const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
  const emailVerified = profile.email_verified === true || profile.email_verified === 'true';

  if (!providerAccountId || !email) {
    throw new GoogleOAuthError(
      'OAUTH_PROFILE_INVALID',
      'Google did not return a usable profile.'
    );
  }

  if (!emailVerified) {
    throw new GoogleOAuthError(
      'OAUTH_EMAIL_UNVERIFIED',
      'Please verify your email with Google before continuing.'
    );
  }

  return {
    providerAccountId,
    email,
    emailVerified,
    displayName:
      typeof profile.name === 'string' && profile.name.trim()
        ? profile.name.trim()
        : null,
    avatarUrl:
      typeof profile.picture === 'string' && profile.picture.trim()
        ? profile.picture.trim()
        : null,
  };
}

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return new Date(value).toISOString();
}

function toAuthenticatedUser(
  user: User,
  activeContext: SessionActiveContext | null
): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    emailVerifiedAt: toIsoOrNull(user.emailVerifiedAt),
    activeContext,
  };
}

export async function loginOrCreateUserFromGoogleProfile(
  profile: GoogleProfile
): Promise<AuthenticatedUser> {
  const db = getDb();
  const now = new Date();
  let result: AuthenticatedUser | null = null;

  await db.transaction(async (trx) => {
    const linkedAccount = await findProviderAccount(
      'google',
      profile.providerAccountId,
      trx
    );

    if (linkedAccount) {
      const user = await findUserById(linkedAccount.userId, trx);

      if (!user) {
        throw new GoogleOAuthError(
          'OAUTH_ACCOUNT_NOT_FOUND',
          'Could not complete Google sign-in.'
        );
      }

      await touchProviderAccountLogin(linkedAccount.id, now, trx);
      result = toAuthenticatedUser(
        user,
        await resolveDefaultActiveContextForUser(user.id, trx)
      );
      return;
    }

    const existingUser = await findUserByEmail(profile.email, trx);

    if (existingUser) {
      if (!existingUser.emailVerifiedAt) {
        throw new GoogleOAuthError(
          'OAUTH_ACCOUNT_NOT_LINKED',
          'Could not complete Google sign-in. Please verify your existing account first.'
        );
      }

      const providerForUser = await findProviderAccountByUser(
        'google',
        existingUser.id,
        trx
      );

      if (!providerForUser) {
        await createProviderAccount(
          {
            id: randomUUID(),
            userId: existingUser.id,
            provider: 'google',
            providerAccountId: profile.providerAccountId,
            email: profile.email,
            emailVerified: true,
            displayName: profile.displayName,
            avatarUrl: profile.avatarUrl,
            createdAt: now,
            updatedAt: now,
            lastLoginAt: now,
          },
          trx
        );
      }

      result = toAuthenticatedUser(
        existingUser,
        await resolveDefaultActiveContextForUser(existingUser.id, trx)
      );
      return;
    }

    const user: User = {
      id: randomUUID(),
      email: profile.email,
      passwordHash: null,
      fullName: profile.displayName,
      isPlatformAdmin: false,
      emailVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    await createUser(user, trx);

    const context = await bootstrapPersonalConsumerForUser(
      {
        userId: user.id,
        email: user.email,
        fullName: user.fullName,
      },
      trx
    );

    await createProviderAccount(
      {
        id: randomUUID(),
        userId: user.id,
        provider: 'google',
        providerAccountId: profile.providerAccountId,
        email: profile.email,
        emailVerified: true,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      },
      trx
    );

    result = toAuthenticatedUser(user, {
      orgId: context.orgId,
      membershipId: context.membershipId,
      kind: context.kind,
      category: context.category,
      roles: context.roles,
    });
  });

  if (!result) {
    throw new GoogleOAuthError(
      'OAUTH_LOGIN_FAILED',
      'Could not complete Google sign-in.'
    );
  }

  return result;
}