import { Request, Response } from 'express';
import { generateCsrfToken } from '../lib/csrf';
import { loginUser, registerUser } from '../services/auth.service';
import type { OrgRole } from '../auth/roles';
import { resolveDefaultOrgContextForUser } from '../models/membership.model';

function setAuthenticatedSession(
  req: Request,
  user: {
    id: string;
    email: string;
    isPlatformAdmin: boolean;
    orgId: string | null;
    role: OrgRole | null;
    membershipId: string | null;
  }
) {
  req.session.user = {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: user.orgId,
    role: user.role,
    membershipId: user.membershipId,
  };

  req.session.createdAt = Date.now();
  req.session.lastSeenAt = Date.now();
  req.session.csrfToken = generateCsrfToken();
  req.session.csrfIssuedAt = Date.now();
}

function getSessionResponse(req: Request) {
  return {
    user: req.session.user
      ? {
          id: req.session.user.id,
          email: req.session.user.email,
          isPlatformAdmin: req.session.user.isPlatformAdmin,
        }
      : null,
    orgContext: req.session.user
      ? {
          orgId: req.session.user.orgId,
          role: req.session.user.role,
          membershipId: req.session.user.membershipId,
        }
      : {
          orgId: null,
          role: null,
          membershipId: null,
        },
  };
}

export async function register(req: Request, res: Response) {
  const { email, password, fullName } = req.body ?? {};

  if (!email || !password) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Email and password required.',
      },
    });
  }

  try {
    const user = await registerUser(email, password, fullName);

    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({
          ok: false,
          error: {
            code: 'SESSION_ERROR',
            message: 'Failed to initialize session.',
          },
        });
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
      return res.status(409).json({
        ok: false,
        error: {
          code: 'EMAIL_EXISTS',
          message: 'An account with this email already exists.',
        },
      });
    }

    return res.status(500).json({
      ok: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
      },
    });
  }
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body ?? {};

  if (!email || !password) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Email and password required.',
      },
    });
  }

  try {
    const user = await loginUser(email, password);

    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({
          ok: false,
          error: {
            code: 'SESSION_ERROR',
            message: 'Failed to initialize session.',
          },
        });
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
      return res.status(401).json({
        ok: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.',
        },
      });
    }

    return res.status(500).json({
      ok: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
      },
    });
  }
}

export function logout(req: Request, res: Response) {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({
        ok: false,
        error: {
          code: 'LOGOUT_FAILED',
          message: 'Logout failed.',
        },
      });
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

  return res.json({ csrfToken: req.session.csrfToken });
}

export async function me(req: Request, res: Response) {
  if (!req.session.user) {
    return res.status(401).json({
      ok: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Unauthorized.',
      },
    });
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

    return res.status(500).json({
      ok: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
      },
    });
  }
}