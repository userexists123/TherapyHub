import type { Request, Response } from 'express';
import { generateCsrfToken } from '../lib/csrf';
import { loginUser, registerUser } from '../services/auth.service';
import {
  listContextsForUser,
  resolveActiveContextForUser,
  resolveCurrentOrDefaultActiveContextForUser,
} from '../models/membership.model';
import { isOrganizationType, type OrganizationType } from '../models/organization.model';
import {
  badRequest,
  conflict,
  forbidden,
  internalServerError,
  unauthorized,
} from '../utils/authResponses';
import { getSessionResponse, setAuthenticatedSession } from '../utils/sessionAuth';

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

  if (rawOrgSetup == null) {
    return undefined;
  }

  if (typeof rawOrgSetup !== 'object') {
    throw new Error('INVALID_ORG_TYPE');
  }

  if (!isOrganizationType(rawOrgSetup.type)) {
    throw new Error('INVALID_ORG_TYPE');
  }

  if (rawOrgSetup.type === 'solo') {
    return {
      type: 'solo',
    };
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

export async function register(req: Request, res: Response) {
  const { email, password, fullName } = req.body ?? {};

  if (!email || !password) {
    return badRequest(res, 'Email and password are required.', 'VALIDATION_ERROR');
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
    const user = await registerUser(email, password, fullName, orgSetup);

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

export async function me(req: Request, res: Response) {
  if (!req.session.user?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  try {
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

    req.session.activeContext = activeContext;
    req.session.lastSeenAt = Date.now();

    return res.json({
      ok: true,
      ...getSessionResponse(req),
    });
  } catch (err) {
    console.error('SWITCH CONTEXT ERROR:', err);
    return internalServerError(res);
  }
}