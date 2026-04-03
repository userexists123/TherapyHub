import type { Response } from 'express';
import type { OrgRole } from '../auth/roles';

type ErrorBody = {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown
) {
  const body: ErrorBody = {
    ok: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };

  return res.status(status).json(body);
}

export function unauthorized(
  res: Response,
  message = 'Authentication required.',
  code = 'UNAUTHORIZED'
) {
  return sendError(res, 401, code, message);
}

export function forbidden(
  res: Response,
  requiredRoles: readonly OrgRole[] = [],
  message = 'You do not have permission to access this resource.',
  code = 'FORBIDDEN'
) {
  return sendError(res, 403, code, message, requiredRoles.length ? { requiredRoles } : undefined);
}

export function badRequest(
  res: Response,
  message: string,
  code = 'BAD_REQUEST',
  details?: unknown
) {
  return sendError(res, 400, code, message, details);
}

export function conflict(
  res: Response,
  message: string,
  code = 'CONFLICT',
  details?: unknown
) {
  return sendError(res, 409, code, message, details);
}

export function gone(
  res: Response,
  message: string,
  code = 'GONE',
  details?: unknown
) {
  return sendError(res, 410, code, message, details);
}

export function notFound(
  res: Response,
  message = 'Resource not found.',
  code = 'NOT_FOUND'
) {
  return sendError(res, 404, code, message);
}

export function internalServerError(
  res: Response,
  message = 'Internal server error.',
  code = 'INTERNAL_SERVER_ERROR'
) {
  return sendError(res, 500, code, message);
}