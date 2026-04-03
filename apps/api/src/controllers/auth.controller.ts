import type { Request, Response } from 'express';
import { generateCsrfToken } from '../lib/csrf';
import { loginUser, registerUser } from '../services/auth.service';
import { resolveDefaultOrgContextForUser } from '../models/membership.model';
import {
  badRequest,
  conflict,
  internalServerError,
  unauthorized,
} from '../utils/authResponses';
import { getSessionResponse, setAuthenticatedSession } from '../utils/sessionAuth';

export async function register(req: Request, res: Response) {
  const { email, password, fullName } = req.body ?? {};

  if (!email || !password) {
    return badRequest(res, 'Email and password are required.', 'VALIDATION_ERROR');
  }

  try {
    const user = await registerUser(email, password, fullName);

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
    const orgContext = await resolveDefaultOrgContextForUser(req.session.user.id);

    req.session.user = {
      ...req.session.user,
      orgId: orgContext.orgId,
      role: orgContext.role,
      membershipId: orgContext.membershipId,
    };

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