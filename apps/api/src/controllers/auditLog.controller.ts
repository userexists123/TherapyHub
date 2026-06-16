import type { Request, Response, NextFunction } from 'express';
import { getAuditLogsForOrg } from '../services/auditLog.service';
import type { AuditAction } from '../models/auditLog.model';

const VALID_ACTIONS = new Set<AuditAction>([
  'invite.created',
  'invite.accepted',
  'invite.resent',
  'invite.revoked',
  'invite.email_sent',
  'invite.email_failed',
  'therapist.created',
  'therapist.updated',
  'availability.created',
  'availability.updated',
  'availability.deleted',
  'availability_rule.created',
  'availability_rule.updated',
  'availability_rule.deleted',
  'availability_rule_exception.upserted',
  'appointment.created',
  'appointment.confirmed',
  'appointment.declined',
  'appointment.cancelled',
  'appointment_reschedule.requested',
  'appointment_reschedule.accepted',
  'appointment_reschedule.declined',
  'appointment_reschedule.cancelled',
  'benefit_program.created',
  'benefit_program.updated',
  'benefit_enrollment.assigned',
  'benefit_enrollment.selected',
  'benefit_enrollment.unassigned',
  'benefit_usage.consume',
  'benefit_usage.release',
  'benefit_usage.adjust',
  'benefit_usage.reset',
]);

function parseLimit(raw: unknown) {
  if (raw == null || raw === '') {
    return 50;
  }

  if (Array.isArray(raw)) {
    throw new Error('AUDIT_LIMIT_INVALID');
  }

  const limit = Number(raw);

  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error('AUDIT_LIMIT_INVALID');
  }

  return limit;
}

function parseAction(raw: unknown): AuditAction | undefined {
  if (raw == null || raw === '') {
    return undefined;
  }

  if (
    Array.isArray(raw) ||
    typeof raw !== 'string' ||
    !VALID_ACTIONS.has(raw as AuditAction)
  ) {
    throw new Error('AUDIT_ACTION_INVALID');
  }

  return raw as AuditAction;
}

export async function listAuditLogsController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const orgId = req.session.activeContext?.orgId;

    if (!orgId) {
      return res.status(403).json({
        ok: false,
        error: {
          code: 'ORG_CONTEXT_REQUIRED',
          message: 'Organization context is required.',
        },
      });
    }

    const logs = await getAuditLogsForOrg(orgId, {
      limit: parseLimit(req.query.limit),
      action: parseAction(req.query.action),
    });

    return res.json({ ok: true, logs });
  } catch (err) {
    if (err instanceof Error && err.message === 'AUDIT_LIMIT_INVALID') {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'AUDIT_LIMIT_INVALID',
          message: 'Audit log limit must be an integer between 1 and 100.',
        },
      });
    }

    if (err instanceof Error && err.message === 'AUDIT_ACTION_INVALID') {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'AUDIT_ACTION_INVALID',
          message: 'Audit action filter is invalid.',
        },
      });
    }

    return next(err);
  }
}