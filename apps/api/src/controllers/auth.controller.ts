import type { Request, Response } from 'express';
import { generateCsrfToken } from '../lib/csrf';
import { loginUser, registerUser } from '../services/auth.service';
import {
  listContextsForUser,
  resolveActiveContextForUser,
  resolveCurrentOrDefaultActiveContextForUser,
} from '../models/membership.model';
import { isOrganizationType, type OrganizationType } from '../models/organization.model';
import { findUserById } from '../models/user.model';
import { validateEmailForRegistration, validateRegistrationFields } from '../services/emailValidation.service';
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

function parseRegisterOrgSetup(body: Request['body']): RegisterOrgSetupInput | undefined {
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
      firstInvalid?.message ?? 'Please check the registration form and try again.',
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

    return badRequest(res, 'Invalid registration payload.', 'VALIDATION_ERROR');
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

    res.clearCookie('sid', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });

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