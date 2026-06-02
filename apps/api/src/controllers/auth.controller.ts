import type { Request, Response } from 'express';
import { randomBytes } from 'crypto';
import { generateCsrfToken } from '../lib/csrf';
import { loginUser, registerUser } from '../services/auth.service';
import {
  listContextsForUser,
  resolveActiveContextForUser,
  resolveCurrentOrDefaultActiveContextForUser,
} from '../models/membership.model';
import {
  isOrganizationType,
  type OrganizationType,
} from '../models/organization.model';
import { findUserById } from '../models/user.model';
import {
  validateEmailForRegistration,
  validateRegistrationFields,
} from '../services/emailValidation.service';
import {
  consumeEmailVerificationToken,
  EmailVerificationError,
  resendEmailVerificationToken,
} from '../services/emailVerification.service';
import {
  completePasswordReset,
  PasswordResetError,
  requestPasswordReset,
} from '../services/passwordReset.service';
import { getMailService } from '../services/mail';
import {
  GOOGLE_OAUTH_STATE_TTL_MS,
  GoogleOAuthError,
  buildGoogleAuthorizationUrl,
  getGoogleProfileFromCode,
  loginOrCreateUserFromGoogleProfile,
} from '../services/googleOAuth.service';
import { completeOnboardingForUser } from '../services/onboarding.service';
import {
  badRequest,
  conflict,
  forbidden,
  internalServerError,
  unauthorized,
} from '../utils/authResponses';
import {
  getSessionResponse,
  setActiveContext,
  setAuthenticatedSession,
  setSessionEmailVerified,
} from '../utils/sessionAuth';

type RegisterOrgSetupInput =
  | {
      type: 'solo';
      name?: string;
    }
  | {
      type: Exclude<OrganizationType, 'solo'>;
      name: string;
      providerFounderIsTherapist?: boolean;
    };

function parseRegisterOrgSetup(
  body: Request['body']
): RegisterOrgSetupInput | undefined {
  const rawOrgSetup =
    body?.orgSetup ??
    (body?.organizationName || body?.organizationType
      ? {
          name: body.organizationName,
          type: body.organizationType,
          providerFounderIsTherapist: body.providerFounderIsTherapist,
        }
      : undefined);

  if (rawOrgSetup == null) return undefined;

  if (typeof rawOrgSetup !== 'object') {
    throw new Error('INVALID_ORG_TYPE');
  }

  if (!isOrganizationType(rawOrgSetup.type)) {
    throw new Error('INVALID_ORG_TYPE');
  }

  if (rawOrgSetup.type === 'solo') {
    return { type: 'solo' };
  }

  if (typeof rawOrgSetup.name !== 'string' || !rawOrgSetup.name.trim()) {
    throw new Error('ORG_NAME_REQUIRED');
  }

  return {
    name: rawOrgSetup.name.trim(),
    type: rawOrgSetup.type,
    providerFounderIsTherapist:
      rawOrgSetup.type === 'clinic' &&
      rawOrgSetup.providerFounderIsTherapist === true,
  };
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

function getAppBaseUrl(): string {
  return (
    process.env.APP_BASE_URL?.trim() ||
    process.env.WEB_ORIGIN?.trim() ||
    'http://localhost:3000'
  ).replace(/\/$/, '');
}

function sanitizeReturnTo(value: unknown): string {
  if (typeof value !== 'string') return '/dashboard';

  const trimmed = value.trim();

  if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/dashboard';
  }

  try {
    const parsed = new URL(trimmed, 'http://therapyhub.local');

    if (parsed.origin !== 'http://therapyhub.local') {
      return '/dashboard';
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/dashboard';
  }
}

function sanitizeOAuthIntent(value: unknown): 'login' | 'signup' {
  return value === 'signup' ? 'signup' : 'login';
}

function buildFrontendRedirect(
  path: string,
  params?: Record<string, string | undefined>
): string {
  const url = new URL(path, getAppBaseUrl());

  for (const [key, value] of Object.entries(params ?? {})) {
    if (value) {
      url.searchParams.set(key, value);
    }
  }

  return url.toString();
}

function buildOAuthFailureRedirect(input: {
  intent: 'login' | 'signup';
  code?: string;
}): string {
  return buildFrontendRedirect(input.intent === 'signup' ? '/register' : '/login', {
    error: input.code ?? 'OAUTH_FAILED',
  });
}

function getSessionCookieOptions() {
  const sameSite =
    process.env.COOKIE_SAME_SITE === 'none'
      ? 'none'
      : process.env.COOKIE_SAME_SITE === 'strict'
        ? 'strict'
        : 'lax';

  return {
    httpOnly: true,
    secure:
      process.env.COOKIE_SECURE == null
        ? process.env.NODE_ENV === 'production'
        : process.env.COOKIE_SECURE === 'true',
    sameSite,
    domain: process.env.COOKIE_DOMAIN || undefined,
    path: '/',
  } as const;
}

function sendEmailVerificationError(res: Response, err: EmailVerificationError) {
  const details =
    typeof err.retryAfterSeconds === 'number'
      ? { retryAfterSeconds: err.retryAfterSeconds }
      : undefined;

  if (err.code === 'EMAIL_VERIFICATION_RESEND_TOO_SOON') {
    return badRequest(res, err.message, err.code, details);
  }

  if (err.code === 'EMAIL_VERIFICATION_RESEND_RATE_LIMITED') {
    return res.status(429).json({
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        ...(details ? { details } : {}),
      },
    });
  }

  if (
    err.code === 'EMAIL_VERIFICATION_TOKEN_INVALID' ||
    err.code === 'EMAIL_VERIFICATION_TOKEN_EXPIRED' ||
    err.code === 'EMAIL_VERIFICATION_TOKEN_USED' ||
    err.code === 'EMAIL_VERIFICATION_TOKEN_NOT_FOUND'
  ) {
    return badRequest(res, err.message, err.code, details);
  }

  return internalServerError(res);
}

function sendPasswordResetError(res: Response, err: PasswordResetError) {
  if (
    err.code === 'PASSWORD_RESET_TOKEN_INVALID' ||
    err.code === 'PASSWORD_RESET_TOKEN_EXPIRED' ||
    err.code === 'PASSWORD_RESET_TOKEN_USED' ||
    err.code === 'PASSWORD_WEAK'
  ) {
    return badRequest(res, err.message, err.code);
  }

  return internalServerError(res);
}

function sendOrgSetupParseError(res: Response, err: unknown) {
  if (err instanceof Error && err.message === 'ORG_NAME_REQUIRED') {
    return badRequest(
      res,
      'Organization name is required when creating a clinic or consumer organization.',
      'ORG_NAME_REQUIRED'
    );
  }

  if (err instanceof Error && err.message === 'INVALID_ORG_TYPE') {
    return badRequest(
      res,
      'Organization type must be solo, clinic, or company.',
      'INVALID_ORG_TYPE'
    );
  }

  return badRequest(res, 'Invalid onboarding payload.', 'VALIDATION_ERROR');
}

export async function checkEmail(req: Request, res: Response) {
  const result = await validateEmailForRegistration(req.body?.email);

  if (!result.valid) {
    return badRequest(
      res,
      result.message ?? 'Enter a valid email address.',
      result.code ?? 'EMAIL_INVALID',
      {
        email: {
          valid: false,
          normalizedEmail: result.normalizedEmail,
        },
      }
    );
  }

  return res.json({
    ok: true,
    email: {
      valid: true,
      normalizedEmail: result.normalizedEmail,
    },
  });
}

export async function register(req: Request, res: Response) {
  const { email, password, fullName } = req.body ?? {};

  const fieldValidation = await validateRegistrationFields({
    fullName,
    email,
    password,
  });

  if (!fieldValidation.valid) {
    const firstInvalid = [
      fieldValidation.fullName,
      fieldValidation.email,
      fieldValidation.password,
    ].find((field) => !field.valid);

    return badRequest(
      res,
      firstInvalid?.message ??
        'Please check the registration form and try again.',
      firstInvalid?.code ?? 'VALIDATION_ERROR',
      {
        fullName: fieldValidation.fullName,
        email: fieldValidation.email,
        password: fieldValidation.password,
      }
    );
  }

  let orgSetup: RegisterOrgSetupInput | undefined;

  try {
    orgSetup = parseRegisterOrgSetup(req.body);
  } catch (err) {
    return sendOrgSetupParseError(res, err);
  }

  try {
    const user = await registerUser(
      fieldValidation.normalizedEmail ?? email,
      password,
      fullName,
      orgSetup
    );

    req.session.regenerate((err) => {
      if (err) {
        return internalServerError(
          res,
          'Failed to initialize session.',
          'SESSION_ERROR'
        );
      }

      setAuthenticatedSession(req, user);

      return res.status(201).json({
        ok: true,
        ...getSessionResponse(req),
        verification: user.verification,
      });
    });
  } catch (err) {
    console.error('REGISTER ERROR:', err);

    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      return conflict(
        res,
        'An account with this email already exists.',
        'EMAIL_EXISTS'
      );
    }

    return internalServerError(res);
  }
}

export async function completeOnboarding(req: Request, res: Response) {
  if (!req.session.user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  let orgSetup: RegisterOrgSetupInput | undefined;

  try {
    orgSetup = parseRegisterOrgSetup(req.body ?? {});
  } catch (err) {
    return sendOrgSetupParseError(res, err);
  }

  try {
    const activeContext = await completeOnboardingForUser({
      userId: req.session.user.id,
      orgSetup,
    });

    setActiveContext(req, activeContext);

    return res.status(201).json({
      ok: true,
      ...getSessionResponse(req),
    });
  } catch (err) {
    console.error('COMPLETE ONBOARDING ERROR:', err);

    if (err instanceof Error && err.message === 'USER_NOT_FOUND') {
      return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
    }

    if (err instanceof Error && err.message === 'ONBOARDING_ALREADY_COMPLETED') {
      return conflict(
        res,
        'This account has already completed onboarding.',
        'ONBOARDING_ALREADY_COMPLETED'
      );
    }

    return internalServerError(res, 'Onboarding could not be completed.', 'ONBOARDING_FAILED');
  }
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body ?? {};

  if (!email || !password) {
    return badRequest(res, 'Email and password are required.', 'VALIDATION_ERROR');
  }

  try {
    const user = await loginUser(email, password);

    req.session.regenerate((err) => {
      if (err) {
        return internalServerError(
          res,
          'Failed to initialize session.',
          'SESSION_ERROR'
        );
      }

      setAuthenticatedSession(req, user);

      return res.json({
        ok: true,
        ...getSessionResponse(req),
      });
    });
  } catch (err) {
    console.error('LOGIN ERROR:', err);

    if (err instanceof Error && err.message === 'INVALID_CREDENTIALS') {
      return unauthorized(
        res,
        'Invalid email or password.',
        'INVALID_CREDENTIALS'
      );
    }

    return internalServerError(res);
  }
}

export function logout(req: Request, res: Response) {
  req.session.destroy((err) => {
    if (err) {
      return internalServerError(res, 'Logout failed.', 'LOGOUT_FAILED');
    }

    res.clearCookie('sid', getSessionCookieOptions());

    return res.json({ ok: true });
  });
}

export function getcsrf(req: Request, res: Response) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = generateCsrfToken();
    req.session.csrfIssuedAt = Date.now();
  }

  return res.json({
    ok: true,
    csrfToken: req.session.csrfToken,
  });
}

export function googleOAuthStart(req: Request, res: Response) {
  const intent = sanitizeOAuthIntent(req.query.intent);
  const returnTo = sanitizeReturnTo(req.query.returnTo);
  const state = randomBytes(32).toString('base64url');

  try {
    const authorizationUrl = buildGoogleAuthorizationUrl({ state });

    req.session.googleOAuth = {
      state,
      createdAt: Date.now(),
      returnTo,
      intent,
    };

    req.session.save((err) => {
      if (err) {
        console.error('GOOGLE OAUTH STATE SAVE ERROR:', err);
        return res.redirect(
          buildOAuthFailureRedirect({
            intent,
            code: 'OAUTH_FAILED',
          })
        );
      }

      return res.redirect(authorizationUrl);
    });
  } catch (err) {
    console.error('GOOGLE OAUTH START ERROR:', err);

    return res.redirect(
      buildOAuthFailureRedirect({
        intent,
        code:
          err instanceof GoogleOAuthError
            ? err.code
            : 'OAUTH_PROVIDER_UNAVAILABLE',
      })
    );
  }
}

export async function googleOAuthCallback(req: Request, res: Response) {
  const sessionState = req.session.googleOAuth;
  const intent = sessionState?.intent ?? 'login';

  const error = req.query.error;
  if (typeof error === 'string' && error) {
    delete req.session.googleOAuth;
    return res.redirect(
      buildOAuthFailureRedirect({
        intent,
        code: error === 'access_denied' ? 'OAUTH_CANCELLED' : 'OAUTH_FAILED',
      })
    );
  }

  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const code = typeof req.query.code === 'string' ? req.query.code : '';

  if (
    !sessionState ||
    !state ||
    !code ||
    sessionState.state !== state ||
    Date.now() - sessionState.createdAt > GOOGLE_OAUTH_STATE_TTL_MS
  ) {
    delete req.session.googleOAuth;

    return res.redirect(
      buildOAuthFailureRedirect({
        intent,
        code: 'OAUTH_STATE_INVALID',
      })
    );
  }

  const returnTo = sanitizeReturnTo(sessionState.returnTo);
  delete req.session.googleOAuth;

  try {
    const profile = await getGoogleProfileFromCode({ code });
    const user = await loginOrCreateUserFromGoogleProfile(profile);

    req.session.regenerate((err) => {
      if (err) {
        console.error('GOOGLE OAUTH SESSION REGENERATE ERROR:', err);

        return res.redirect(
          buildOAuthFailureRedirect({
            intent,
            code: 'SESSION_ERROR',
          })
        );
      }

      setAuthenticatedSession(req, user);

      req.session.save((saveErr) => {
        if (saveErr) {
          console.error('GOOGLE OAUTH SESSION SAVE ERROR:', saveErr);

          return res.redirect(
            buildOAuthFailureRedirect({
              intent,
              code: 'SESSION_ERROR',
            })
          );
        }

        const destination = user.activeContext
          ? returnTo
          : '/onboarding/choose-path';

        return res.redirect(buildFrontendRedirect(destination));
      });
    });
  } catch (err) {
    console.error('GOOGLE OAUTH CALLBACK ERROR:', err);

    const codeToShow =
      err instanceof GoogleOAuthError &&
      err.code === 'OAUTH_EMAIL_UNVERIFIED'
        ? 'OAUTH_EMAIL_UNVERIFIED'
        : 'OAUTH_FAILED';

    return res.redirect(
      buildOAuthFailureRedirect({
        intent,
        code: codeToShow,
      })
    );
  }
}

export async function verifyEmail(req: Request, res: Response) {
  const rawToken = req.body?.token;

  if (typeof rawToken !== 'string' || !rawToken.trim()) {
    return badRequest(
      res,
      'Verification token is required.',
      'EMAIL_VERIFICATION_TOKEN_INVALID'
    );
  }

  try {
    const result = await consumeEmailVerificationToken({
      rawToken: rawToken.trim(),
    });

    if (req.session.user?.id === result.userId) {
      setSessionEmailVerified(req, result.verifiedAt);
    }

    return res.json({
      ok: true,
      userId: result.userId,
      email: result.email,
      verifiedAt: result.verifiedAt.toISOString(),
    });
  } catch (err) {
    console.error('VERIFY EMAIL ERROR:', err);

    if (err instanceof EmailVerificationError) {
      return sendEmailVerificationError(res, err);
    }

    return internalServerError(res);
  }
}

export async function resendVerification(req: Request, res: Response) {
  if (!req.session.user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  try {
    const user = await findUserById(req.session.user.id);

    if (!user) {
      return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
    }

    if (user.emailVerifiedAt) {
      return conflict(
        res,
        'Your email is already verified.',
        'EMAIL_ALREADY_VERIFIED'
      );
    }

    const issued = await resendEmailVerificationToken({
      userId: user.id,
    });

    await getMailService().sendVerificationEmail({
      to: { email: user.email },
      url: buildVerificationUrl(issued.rawToken),
      expiresInMinutes: 24 * 60,
      metadata: {
        userId: user.id,
        email: user.email,
        tokenId: issued.record.id,
        resend: true,
      },
    });

    return res.json({
      ok: true,
      emailSent: true,
      nextResendAllowedAt: issued.nextResendAllowedAt.toISOString(),
    });
  } catch (err) {
    console.error('RESEND VERIFICATION ERROR:', err);

    if (err instanceof EmailVerificationError) {
      return sendEmailVerificationError(res, err);
    }

    if (err instanceof Error && err.message.startsWith('MAIL_PROVIDER_SEND_FAILED')) {
      return internalServerError(
        res,
        'We could not send the verification email. Please try again later.',
        'EMAIL_VERIFICATION_SEND_FAILED'
      );
    }

    return internalServerError(res);
  }
}

export async function forgotPassword(req: Request, res: Response) {
  const email = typeof req.body?.email === 'string' ? req.body.email : '';

  try {
    await requestPasswordReset({ email });

    return res.json({
      ok: true,
      message:
        'If an account exists for that email, a password reset link has been sent.',
    });
  } catch (err) {
    console.error('FORGOT PASSWORD ERROR:', err);

    return res.json({
      ok: true,
      message:
        'If an account exists for that email, a password reset link has been sent.',
    });
  }
}

export async function resetPassword(req: Request, res: Response) {
  const rawToken = req.body?.token;
  const newPassword = req.body?.password;

  if (typeof rawToken !== 'string' || !rawToken.trim()) {
    return badRequest(
      res,
      'Password reset token is required.',
      'PASSWORD_RESET_TOKEN_INVALID'
    );
  }

  if (typeof newPassword !== 'string') {
    return badRequest(res, 'Password is required.', 'PASSWORD_REQUIRED');
  }

  try {
    await completePasswordReset({
      rawToken: rawToken.trim(),
      newPassword,
    });

    return res.json({
      ok: true,
    });
  } catch (err) {
    console.error('RESET PASSWORD ERROR:', err);

    if (err instanceof PasswordResetError) {
      return sendPasswordResetError(res, err);
    }

    return internalServerError(res);
  }
}

export async function me(req: Request, res: Response) {
  if (!req.session.user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  try {
    const user = await findUserById(req.session.user.id);

    if (!user) {
      return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
    }

    req.session.user.emailVerifiedAt = user.emailVerifiedAt
      ? new Date(user.emailVerifiedAt).toISOString()
      : null;

    req.session.activeContext = await resolveCurrentOrDefaultActiveContextForUser(
      req.session.user.id,
      req.session.activeContext ?? null
    );
    req.session.lastSeenAt = Date.now();

    return res.json({
      ok: true,
      ...getSessionResponse(req),
    });
  } catch (err) {
    console.error('ME ERROR:', err);
    return internalServerError(res);
  }
}

export async function getContexts(req: Request, res: Response) {
  if (!req.session.user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  try {
    const contexts = await listContextsForUser(req.session.user.id);
    const activeMembershipId = req.session.activeContext?.membershipId ?? null;

    return res.json({
      ok: true,
      contexts: contexts.map((context) => ({
        ...context,
        isActive: context.membershipId === activeMembershipId,
      })),
    });
  } catch (err) {
    console.error('GET CONTEXTS ERROR:', err);
    return internalServerError(res);
  }
}

export async function switchContext(req: Request, res: Response) {
  if (!req.session.user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  const rawMembershipId = req.body?.membershipId ?? req.body?.contextId;

  if (typeof rawMembershipId !== 'string' || !rawMembershipId.trim()) {
    return badRequest(
      res,
      'Membership id is required.',
      'MEMBERSHIP_ID_REQUIRED'
    );
  }

  try {
    const activeContext = await resolveActiveContextForUser(
      req.session.user.id,
      rawMembershipId.trim()
    );

    if (!activeContext) {
      return forbidden(
        res,
        [],
        'You do not have access to that context.',
        'CONTEXT_ACCESS_DENIED'
      );
    }

    setActiveContext(req, activeContext);

    return res.json({
      ok: true,
      ...getSessionResponse(req),
    });
  } catch (err) {
    console.error('SWITCH CONTEXT ERROR:', err);
    return internalServerError(res);
  }
}