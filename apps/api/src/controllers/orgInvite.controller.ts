import type { Request, Response } from 'express';
import {
  acceptInvite,
  createInvite,
  getInvitePreviewByToken,
} from '../services/orgInvite.service';
import {
  badRequest,
  conflict,
  gone,
  internalServerError,
  notFound,
  unauthorized,
} from '../utils/authResponses';
import { getSessionResponse, setAuthenticatedSession } from '../utils/sessionAuth';

export async function createOrgInviteHandler(req: Request, res: Response) {
  const { email, roles, role } = req.body ?? {};
  const sessionUser = req.session.user;
  const activeContext = req.session.activeContext;

  if (!sessionUser?.id || !activeContext?.orgId) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  if (!email || (!Array.isArray(roles) && !role)) {
    return badRequest(
      res,
      'Email and at least one role are required.',
      'VALIDATION_ERROR'
    );
  }

  try {
    const result = await createInvite({
      orgId: activeContext.orgId,
      invitedByUserId: sessionUser.id,
      invitedByMembershipId: activeContext.membershipId,
      email,
      roles,
      role,
    });

    const baseUrl = process.env.WEB_ORIGIN;
    const inviteUrl = `${baseUrl}/invite/${result.inviteToken}`;

    return res.status(201).json({
      ok: true,
      invite: {
        id: result.inviteId,
        email: result.email,
        roles: result.roles,
        expiresAt: result.expiresAt,
        inviteUrl,
      },
    });
  } catch (err) {
    console.error('CREATE INVITE ERROR:', err);

    if (err instanceof Error && err.message === 'INVALID_ROLES') {
      return badRequest(res, 'Invalid invite roles.', 'INVALID_ROLES');
    }

    if (err instanceof Error && err.message === 'INVITE_ALREADY_EXISTS') {
      return conflict(
        res,
        'An active invite already exists for this email in this organization.',
        'INVITE_ALREADY_EXISTS'
      );
    }

    if (err instanceof Error && err.message === 'ORG_NOT_FOUND') {
      return notFound(res, 'Organization not found.', 'ORG_NOT_FOUND');
    }

    return internalServerError(res);
  }
}

export async function getInvitePreviewHandler(req: Request, res: Response) {
  const token = req.params.token;

  if (!token) {
    return badRequest(res, 'Invite token is required.', 'VALIDATION_ERROR');
  }

  try {
    const preview = await getInvitePreviewByToken(token);

    return res.json({
      ok: true,
      invite: preview,
    });
  } catch (err) {
    console.error('GET INVITE PREVIEW ERROR:', err);
    return internalServerError(res);
  }
}

export async function acceptInviteHandler(req: Request, res: Response) {
  const { token, password, fullName } = req.body ?? {};

  if (!token || !password) {
    return badRequest(
      res,
      'Token and password are required.',
      'VALIDATION_ERROR'
    );
  }

  try {
    const user = await acceptInvite({
      token,
      password,
      fullName,
    });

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
    console.error('ACCEPT INVITE ERROR:', err);

    if (err instanceof Error && err.message === 'INVITE_INVALID') {
      return notFound(res, 'Invite is invalid.', 'INVITE_INVALID');
    }

    if (err instanceof Error && err.message === 'INVITE_USED') {
      return conflict(res, 'Invite has already been used.', 'INVITE_ALREADY_USED');
    }

    if (err instanceof Error && err.message === 'INVITE_REVOKED') {
      return conflict(res, 'Invite has been revoked.', 'INVITE_REVOKED');
    }

    if (err instanceof Error && err.message === 'INVITE_EXPIRED') {
      return gone(res, 'Invite has expired.', 'INVITE_EXPIRED');
    }

    if (
      err instanceof Error &&
      err.message === 'INVITE_EMAIL_ALREADY_REGISTERED'
    ) {
      return conflict(
        res,
        'An account with this invite email already exists. Please log in instead.',
        'INVITE_EMAIL_ALREADY_REGISTERED'
      );
    }

    if (err instanceof Error && err.message === 'ORG_NOT_FOUND') {
      return notFound(res, 'Organization not found.', 'ORG_NOT_FOUND');
    }

    return internalServerError(res);
  }
}