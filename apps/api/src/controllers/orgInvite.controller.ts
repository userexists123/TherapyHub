import type { Request, Response } from 'express';
import { generateCsrfToken } from '../lib/csrf';
import {
  acceptInvite,
  createInvite,
  getInvitePreviewByToken,
} from '../services/orgInvite.service';
import type { OrgRole } from '../auth/roles';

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

export async function createOrgInviteHandler(req: Request, res: Response) {
  const { email, role } = req.body ?? {};
  const sessionUser = req.session.user;

  if (!sessionUser?.id || !sessionUser.orgId) {
    return res.status(401).json({
      ok: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Unauthorized.',
      },
    });
  }

  if (!email || !role) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Email and role are required.',
      },
    });
  }

  try {
    const result = await createInvite({
      orgId: sessionUser.orgId,
      invitedByUserId: sessionUser.id,
      email,
      role,
    });

    const baseUrl = process.env.WEB_ORIGIN;
    const inviteUrl = `${baseUrl}/invite/${result.inviteToken}`;

    return res.status(201).json({
      ok: true,
      invite: {
        id: result.inviteId,
        email: result.email,
        role: result.role,
        expiresAt: result.expiresAt,
        inviteUrl,
      },
    });
  } catch (err) {
    console.error('CREATE INVITE ERROR:', err);

    if (err instanceof Error && err.message === 'INVALID_ROLE') {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_ROLE',
          message: 'Invalid invite role.',
        },
      });
    }

    if (err instanceof Error && err.message === 'INVITE_ALREADY_EXISTS') {
      return res.status(409).json({
        ok: false,
        error: {
          code: 'INVITE_ALREADY_EXISTS',
          message: 'An active invite already exists for this email in this organization.',
        },
      });
    }

    if (err instanceof Error && err.message === 'ORG_NOT_FOUND') {
      return res.status(404).json({
        ok: false,
        error: {
          code: 'ORG_NOT_FOUND',
          message: 'Organization not found.',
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

export async function getInvitePreviewHandler(req: Request, res: Response) {
  const token = req.params.token;

  if (!token) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Invite token is required.',
      },
    });
  }

  try {
    const preview = await getInvitePreviewByToken(token);

    return res.json({
      ok: true,
      invite: preview,
    });
  } catch (err) {
    console.error('GET INVITE PREVIEW ERROR:', err);

    return res.status(500).json({
      ok: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
      },
    });
  }
}

export async function acceptInviteHandler(req: Request, res: Response) {
  const { token, password, fullName } = req.body ?? {};

  if (!token || !password) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Token and password are required.',
      },
    });
  }

  try {
    const user = await acceptInvite({
      token,
      password,
      fullName,
    });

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
        user: {
          id: req.session.user!.id,
          email: req.session.user!.email,
          isPlatformAdmin: req.session.user!.isPlatformAdmin,
        },
        orgContext: {
          orgId: req.session.user!.orgId,
          role: req.session.user!.role,
          membershipId: req.session.user!.membershipId,
        },
      });
    });
  } catch (err) {
    console.error('ACCEPT INVITE ERROR:', err);

    if (err instanceof Error && err.message === 'INVITE_INVALID') {
      return res.status(404).json({
        ok: false,
        error: {
          code: 'INVITE_INVALID',
          message: 'Invite is invalid.',
        },
      });
    }

    if (err instanceof Error && err.message === 'INVITE_USED') {
      return res.status(409).json({
        ok: false,
        error: {
          code: 'INVITE_USED',
          message: 'Invite has already been used.',
        },
      });
    }

    if (err instanceof Error && err.message === 'INVITE_REVOKED') {
      return res.status(409).json({
        ok: false,
        error: {
          code: 'INVITE_REVOKED',
          message: 'Invite has been revoked.',
        },
      });
    }

    if (err instanceof Error && err.message === 'INVITE_EXPIRED') {
      return res.status(410).json({
        ok: false,
        error: {
          code: 'INVITE_EXPIRED',
          message: 'Invite has expired.',
        },
      });
    }

    if (
      err instanceof Error &&
      err.message === 'INVITE_EMAIL_ALREADY_REGISTERED'
    ) {
      return res.status(409).json({
        ok: false,
        error: {
          code: 'INVITE_EMAIL_ALREADY_REGISTERED',
          message: 'An account with this invite email already exists. Please log in instead.',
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