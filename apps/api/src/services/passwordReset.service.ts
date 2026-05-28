import crypto, { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import { findUserByEmail, updateUserPasswordHash } from '../models/user.model';
import {
  consumeActivePasswordResetTokensForUser,
  createPasswordResetToken,
  findPasswordResetTokenByHash,
  markPasswordResetTokenConsumed,
} from '../models/passwordResetToken.model';
import { hashPassword } from '../utils/password';
import { validatePasswordStrength } from './emailValidation.service';
import { getMailService } from './mail';

const TOKEN_BYTES = 32;
const TOKEN_EXPIRY_MINUTES = 30;

export type RequestPasswordResetResult = {
  ok: true;
};

export type CompletePasswordResetResult = {
  ok: true;
  userId: string;
  email: string;
};

export class PasswordResetError extends Error {
  constructor(
    readonly code:
      | 'PASSWORD_RESET_TOKEN_INVALID'
      | 'PASSWORD_RESET_TOKEN_EXPIRED'
      | 'PASSWORD_RESET_TOKEN_USED'
      | 'PASSWORD_WEAK',
    message: string
  ) {
    super(message);
    this.name = 'PasswordResetError';
  }
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateRawToken(): string {
  return crypto.randomBytes(TOKEN_BYTES).toString('base64url');
}

function buildPasswordResetUrl(rawToken: string): string {
  const baseUrl = process.env.APP_BASE_URL ?? process.env.WEB_ORIGIN;

  if (!baseUrl) {
    throw new Error('APP_BASE_URL is required to build password reset links.');
  }

  const url = new URL('/reset-password', baseUrl);
  url.searchParams.set('token', rawToken);

  return url.toString();
}

export async function requestPasswordReset(input: {
  email: string;
}): Promise<RequestPasswordResetResult> {
  const normalizedEmail = input.email.trim().toLowerCase();

  if (!normalizedEmail) {
    return { ok: true };
  }

  const user = await findUserByEmail(normalizedEmail);

  if (!user) {
    return { ok: true };
  }

  const now = new Date();
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(now.getTime() + TOKEN_EXPIRY_MINUTES * 60 * 1000);

  await getDb().transaction(async (trx) => {
    await consumeActivePasswordResetTokensForUser(user.id, now, trx);

    await createPasswordResetToken(
      {
        id: randomUUID(),
        userId: user.id,
        email: user.email,
        tokenHash,
        expiresAt,
        consumedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      trx
    );
  });

  await getMailService().sendPasswordResetEmail({
    to: { email: user.email, name: user.fullName ?? undefined },
    url: buildPasswordResetUrl(rawToken),
    expiresInMinutes: TOKEN_EXPIRY_MINUTES,
    metadata: {
      userId: user.id,
      email: user.email,
    },
  });

  return { ok: true };
}

export async function completePasswordReset(input: {
  rawToken: string;
  newPassword: string;
}): Promise<CompletePasswordResetResult> {
  const passwordValidation = validatePasswordStrength(input.newPassword);

  if (!passwordValidation.valid) {
    throw new PasswordResetError(
      'PASSWORD_WEAK',
      passwordValidation.message ?? 'Password must be stronger.'
    );
  }

  const tokenHash = hashToken(input.rawToken.trim());

  return getDb().transaction(async (trx) => {
    const token = await findPasswordResetTokenByHash(tokenHash, trx, {
      lockForUpdate: true,
    });

    if (!token) {
      throw new PasswordResetError(
        'PASSWORD_RESET_TOKEN_INVALID',
        'This password reset link is invalid.'
      );
    }

    if (token.consumedAt) {
      throw new PasswordResetError(
        'PASSWORD_RESET_TOKEN_USED',
        'This password reset link has already been used.'
      );
    }

    const now = new Date();

    if (token.expiresAt.getTime() <= now.getTime()) {
      await markPasswordResetTokenConsumed(token.id, now, trx);

      throw new PasswordResetError(
        'PASSWORD_RESET_TOKEN_EXPIRED',
        'This password reset link has expired.'
      );
    }

    const passwordHash = await hashPassword(input.newPassword);

    await updateUserPasswordHash(token.userId, passwordHash, now, trx);
    await markPasswordResetTokenConsumed(token.id, now, trx);

    return {
      ok: true,
      userId: token.userId,
      email: token.email,
    };
  });
}