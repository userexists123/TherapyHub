import type { Response } from 'express';
import type { OrgRole } from '../auth/roles';

export function unauthorized(res: Response, message = 'Authentication required.') {
  return res.status(401).json({
    ok: false,
    error: {
      code: 'UNAUTHORIZED',
      message,
    },
  });
}

export function forbidden(
  res: Response,
  requiredRoles: readonly OrgRole[] = [],
  message = 'You do not have permission to access this resource.'
) {
  return res.status(403).json({
    ok: false,
    error: {
      code: 'FORBIDDEN',
      message,
      requiredRoles,
    },
  });
}

export function badRequest(res: Response, message: string) {
  return res.status(400).json({
    ok: false,
    error: {
      code: 'BAD_REQUEST',
      message,
    },
  });
}

export function notFound(res: Response, message = 'Resource not found.') {
  return res.status(404).json({
    ok: false,
    error: {
      code: 'NOT_FOUND',
      message,
    },
  });
}

export function internalServerError(res: Response, message = 'Internal server error.') {
  return res.status(500).json({
    ok: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message,
    },
  });
}