import type { Request, Response } from 'express';
import {
  acceptInvite,
  acceptInviteForExistingUser,
  createInvite,
  getInvitePreviewByToken,
  listInvites,
  resendInvite,
  revokeInvite,
} from '../services/orgInvite.service';
import type { OrgInviteStatus } from '../models/orgInvite.model';
import {
  badRequest,
  conflict,
  forbidden,
  gone,
  internalServerError,
  notFound,
  unauthorized,
} from '../utils/authResponses';
import { getSessionResponse, setAuthenticatedSession } from '../utils/sessionAuth';

const LIST_STATUSES = new Set(['pending', 'accepted', 'expired', 'revoked']);

function getInviteUrl(token?: string) {
  if (!token) return undefined;

  const baseUrl = process.env.WEB_ORIGIN || process.env.APP_BASE_URL;
  return baseUrl ? `${baseUrl}/invite/${token}` : undefined;
}

function parsePositiveInt(value: unknown, fallback: number, max: number) {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(parsed, max);
}

function getInviteAcceptanceErrorResponse(res: Response, err: unknown) {
  if (!(err instanceof Error)) {
    return internalServerError(res);
  }

  if (err.message === 'INVITE_INVALID') {
    return notFound(res, 'Invite is invalid.', 'INVITE_INVALID');
  }

  if (err.message === 'INVITE_USED') {
    return conflict(res, 'Invite has already been used.', 'INVITE_ALREADY_USED');
  }

  if (err.message === 'INVITE_REVOKED') {
    return conflict(res, 'Invite has been revoked.', 'INVITE_REVOKED');
  }

  if (err.message === 'INVITE_EXPIRED') {
    return gone(res, 'Invite has expired.', 'INVITE_EXPIRED');
  }

  if (err.message === 'INVITE_EMAIL_ALREADY_REGISTERED') {
    return conflict(
      res,
      'An account with this invite email already exists. Please log in instead.',
      'INVITE_EMAIL_ALREADY_REGISTERED'
    );
  }

  if (err.message === 'INVITE_EMAIL_MISMATCH') {
    return forbidden(
      res,
      [],
      'You are logged in with a different email than the one this invite was sent to.',
      'INVITE_EMAIL_MISMATCH'
    );
  }

  if (err.message === 'AUTHENTICATED_USER_NOT_FOUND') {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  if (err.message === 'ORG_NOT_FOUND') {
    return notFound(res, 'Organization not found.', 'ORG_NOT_FOUND');
  }

  return internalServerError(res);
}

function getInviteLifecycleErrorResponse(res: Response, err: unknown) {
  if (!(err instanceof Error)) {
    return internalServerError(res);
  }

  if (err.message === 'INVALID_ROLES') {
    return badRequest(res, 'Invalid invite roles.', 'INVALID_ROLES');
  }

  if (err.message === 'INVALID_INVITE_ROLE_COMBINATION') {
    return badRequest(
      res,
      'This invite role combination is not allowed for the active organization context.',
      'INVALID_INVITE_ROLE_COMBINATION'
    );
  }

  if (err.message === 'INVITES_DISABLED_FOR_CONTEXT') {
    return badRequest(
      res,
      'Invites are disabled for this context.',
      'INVITES_DISABLED_FOR_CONTEXT'
    );
  }

  if (err.message === 'INVITE_ALREADY_EXISTS') {
    return conflict(
      res,
      'An active invite already exists for this email in this organization.',
      'INVITE_ALREADY_EXISTS'
    );
  }

  if (err.message === 'INVITE_NOT_FOUND') {
    return notFound(res, 'Invite not found.', 'INVITE_NOT_FOUND');
  }

  if (err.message === 'INVITE_ALREADY_ACCEPTED') {
    return conflict(
      res,
      'Invite has already been accepted.',
      'INVITE_ALREADY_ACCEPTED'
    );
  }

  if (err.message === 'INVITE_REVOKED') {
    return conflict(res, 'Invite has been revoked.', 'INVITE_REVOKED');
  }

  if (err.message === 'INVITE_EXPIRED') {
    return gone(res, 'Invite has expired.', 'INVITE_EXPIRED');
  }

  if (err.message === 'ORG_NOT_FOUND') {
    return notFound(res, 'Organization not found.', 'ORG_NOT_FOUND');
  }

  return internalServerError(res);
}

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

    return res.status(201).json({
      ok: true,
      invite: {
        id: result.inviteId,
        email: result.email,
        roles: result.roles,
        status: result.status,
        expiresAt: result.expiresAt,
        inviteUrl: getInviteUrl(result.inviteToken),
        emailSent: result.emailSent,
      },
    });
  } catch (err) {
    console.error('CREATE INVITE ERROR:', err);
    return getInviteLifecycleErrorResponse(res, err);
  }
}

export async function listOrgInvitesHandler(req: Request, res: Response) {
  const activeContext = req.session.activeContext;

  if (!activeContext?.orgId) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  const rawStatus = typeof req.query.status === 'string' ? req.query.status : undefined;
  const status = rawStatus && LIST_STATUSES.has(rawStatus) ? rawStatus : undefined;

  if (rawStatus && !status) {
    return badRequest(res, 'Invalid invite status filter.', 'INVALID_INVITE_STATUS');
  }

  try {
    const result = await listInvites({
      orgId: activeContext.orgId,
      filters: {
        status: status as OrgInviteStatus | 'expired' | undefined,
        page: parsePositiveInt(req.query.page, 1, 100000),
        pageSize: parsePositiveInt(req.query.pageSize, 20, 50),
      },
    });

    const totalPages = Math.ceil(result.total / result.pageSize);

    return res.json({
      ok: true,
      invites: result.invites,
      pagination: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages,
        hasNextPage: result.page < totalPages,
        hasPreviousPage: result.page > 1,
      },
    });
  } catch (err) {
    console.error('LIST INVITES ERROR:', err);
    return getInviteLifecycleErrorResponse(res, err);
  }
}

export async function resendOrgInviteHandler(req: Request, res: Response) {
  const sessionUser = req.session.user;
  const activeContext = req.session.activeContext;
  const inviteId = req.params.inviteId;

  if (!sessionUser?.id || !activeContext?.orgId) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  if (!inviteId) {
    return badRequest(res, 'Invite id is required.', 'VALIDATION_ERROR');
  }

  try {
    const result = await resendInvite({
      orgId: activeContext.orgId,
      inviteId,
      actorUserId: sessionUser.id,
      actorMembershipId: activeContext.membershipId,
    });

    return res.json({
      ok: true,
      invite: {
        id: result.inviteId,
        email: result.email,
        roles: result.roles,
        status: result.status,
        expiresAt: result.expiresAt,
        inviteUrl: getInviteUrl(result.inviteToken),
        emailSent: result.emailSent,
      },
    });
  } catch (err) {
    console.error('RESEND INVITE ERROR:', err);
    return getInviteLifecycleErrorResponse(res, err);
  }
}

export async function revokeOrgInviteHandler(req: Request, res: Response) {
  const sessionUser = req.session.user;
  const activeContext = req.session.activeContext;
  const inviteId = req.params.inviteId;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;

  if (!sessionUser?.id || !activeContext?.orgId) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  if (!inviteId) {
    return badRequest(res, 'Invite id is required.', 'VALIDATION_ERROR');
  }

  try {
    const result = await revokeInvite({
      orgId: activeContext.orgId,
      inviteId,
      actorUserId: sessionUser.id,
      actorMembershipId: activeContext.membershipId,
      reason,
    });

    return res.json({
      ok: true,
      invite: {
        id: result.inviteId,
        email: result.email,
        roles: result.roles,
        status: result.status,
        expiresAt: result.expiresAt,
      },
    });
  } catch (err) {
    console.error('REVOKE INVITE ERROR:', err);
    return getInviteLifecycleErrorResponse(res, err);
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

    req.session.regenerate((err: Error | null) => {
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
        invite: {
          acceptanceMode: user.acceptanceMode ?? 'new_account',
        },
      });
    });
  } catch (err) {
    console.error('ACCEPT INVITE ERROR:', err);
    return getInviteAcceptanceErrorResponse(res, err);
  }
}

export async function acceptExistingAccountInviteHandler(req: Request, res: Response) {
  const { token } = req.body ?? {};
  const sessionUser = req.session.user;

  if (!sessionUser?.id) {
    return unauthorized(res, 'Authentication required.', 'UNAUTHORIZED');
  }

  if (!token) {
    return badRequest(res, 'Invite token is required.', 'VALIDATION_ERROR');
  }

  try {
    const user = await acceptInviteForExistingUser({
      token,
      userId: sessionUser.id,
    });

    setAuthenticatedSession(req, user);

    req.session.save((err: Error | null) => {
      if (err) {
        return internalServerError(
          res,
          'Failed to update session.',
          'SESSION_ERROR'
        );
      }

      return res.status(200).json({
        ok: true,
        ...getSessionResponse(req),
        invite: {
          acceptanceMode: user.acceptanceMode ?? 'existing_account',
        },
      });
    });
  } catch (err) {
    console.error('ACCEPT EXISTING ACCOUNT INVITE ERROR:', err);
    return getInviteAcceptanceErrorResponse(res, err);
  }
}