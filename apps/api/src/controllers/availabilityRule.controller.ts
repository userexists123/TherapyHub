import type { Request, Response } from 'express';
import { isSessionMode, type SessionMode } from '../types/booking';
import { badRequest, forbidden, internalServerError, notFound } from '../utils/authResponses';
import { getActiveOrgContext } from '../utils/orgContext';
import { getTherapistByMembershipId } from '../models/therapist.model';
import {
  createRecurringAvailabilityRule,
  deleteRecurringAvailabilityRule,
  listRecurringAvailabilityRules,
  updateRecurringAvailabilityRule,
  upsertRecurringAvailabilityException,
  type AvailabilityRuleExceptionInput,
  type AvailabilityRuleInput,
} from '../services/availabilityRule.service';

function parseDateValue(value: unknown, code: string) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(code);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(code);
  }

  return date;
}

function parseDateOnly(value: unknown, code: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(code);
  }

  return value;
}

function parseOptionalDateOnly(value: unknown, code: string) {
  if (value == null || value === '') {
    return null;
  }

  return parseDateOnly(value, code);
}

function parseWeekdays(value: unknown) {
  if (!Array.isArray(value)) {
    throw new Error('WEEKDAYS_INVALID');
  }

  const weekdays = value.map((day) => Number(day));

  if (
    weekdays.length === 0 ||
    weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
  ) {
    throw new Error('WEEKDAYS_INVALID');
  }

  return weekdays;
}

function parseSessionMode(value: unknown): SessionMode {
  if (!isSessionMode(value)) {
    throw new Error('SESSION_MODE_INVALID');
  }

  return value;
}

function parseRuleInput(body: unknown): AvailabilityRuleInput {
  const payload = (body ?? {}) as Record<string, unknown>;

  if (typeof payload.startTime !== 'string' || !payload.startTime.trim()) {
    throw new Error('START_TIME_INVALID');
  }

  if (typeof payload.endTime !== 'string' || !payload.endTime.trim()) {
    throw new Error('END_TIME_INVALID');
  }

  if (typeof payload.timezone !== 'string' || !payload.timezone.trim()) {
    throw new Error('TIMEZONE_INVALID');
  }

  return {
    weekdays: parseWeekdays(payload.weekdays),
    startTime: payload.startTime.trim(),
    endTime: payload.endTime.trim(),
    timezone: payload.timezone.trim(),
    validFrom: parseDateOnly(payload.validFrom, 'VALID_FROM_INVALID'),
    validUntil: parseOptionalDateOnly(payload.validUntil, 'VALID_UNTIL_INVALID'),
    sessionMode: parseSessionMode(payload.sessionMode),
    isActive: typeof payload.isActive === 'boolean' ? payload.isActive : true,
  };
}

function parseExceptionInput(body: unknown): AvailabilityRuleExceptionInput {
  const payload = (body ?? {}) as Record<string, unknown>;
  const occurrenceDate = parseDateOnly(payload.occurrenceDate, 'OCCURRENCE_DATE_INVALID');

  if (payload.exceptionType !== 'cancelled' && payload.exceptionType !== 'edited') {
    throw new Error('EXCEPTION_TYPE_INVALID');
  }

  if (payload.exceptionType === 'cancelled') {
    return {
      occurrenceDate,
      exceptionType: 'cancelled',
    };
  }

  return {
    occurrenceDate,
    exceptionType: 'edited',
    replacementStartsAt: parseDateValue(payload.replacementStartsAt, 'REPLACEMENT_STARTS_AT_INVALID'),
    replacementEndsAt: parseDateValue(payload.replacementEndsAt, 'REPLACEMENT_ENDS_AT_INVALID'),
    replacementSessionMode: parseSessionMode(payload.replacementSessionMode),
  };
}

async function getCurrentTherapistOrThrow(orgId: string, membershipId: string) {
  const therapist = await getTherapistByMembershipId(orgId, membershipId);

  if (!therapist) {
    throw new Error('THERAPIST_PROFILE_NOT_FOUND');
  }

  return therapist;
}

function toValidationResponse(res: Response, error: Error) {
  switch (error.message) {
    case 'WEEKDAYS_INVALID':
      return badRequest(res, 'weekdays must include one or more values from 0 to 6.', 'VALIDATION_ERROR');
    case 'START_TIME_INVALID':
      return badRequest(res, 'startTime must be HH:mm in 24-hour local time.', 'VALIDATION_ERROR');
    case 'END_TIME_INVALID':
      return badRequest(res, 'endTime must be HH:mm in 24-hour local time.', 'VALIDATION_ERROR');
    case 'TIMEZONE_INVALID':
      return badRequest(res, 'timezone must be a valid IANA timezone name.', 'VALIDATION_ERROR');
    case 'VALID_FROM_INVALID':
      return badRequest(res, 'validFrom must be a YYYY-MM-DD date.', 'VALIDATION_ERROR');
    case 'VALID_UNTIL_INVALID':
      return badRequest(res, 'validUntil must be a YYYY-MM-DD date.', 'VALIDATION_ERROR');
    case 'OCCURRENCE_DATE_INVALID':
      return badRequest(res, 'occurrenceDate must be a YYYY-MM-DD date.', 'VALIDATION_ERROR');
    case 'SESSION_MODE_INVALID':
      return badRequest(res, 'sessionMode must be one of in_person, virtual, or hybrid.', 'VALIDATION_ERROR');
    case 'INVALID_TIME_RANGE':
      return badRequest(res, 'The end time must be later than the start time.', 'VALIDATION_ERROR');
    case 'INVALID_VALIDITY_RANGE':
      return badRequest(res, 'validUntil must be on or after validFrom.', 'VALIDATION_ERROR');
    case 'EXCEPTION_TYPE_INVALID':
      return badRequest(res, 'exceptionType must be cancelled or edited.', 'VALIDATION_ERROR');
    case 'REPLACEMENT_SLOT_REQUIRED':
      return badRequest(res, 'Edited exceptions require replacement start, end, and session mode.', 'VALIDATION_ERROR');
    case 'REPLACEMENT_STARTS_AT_INVALID':
      return badRequest(res, 'replacementStartsAt must be a valid ISO date string.', 'VALIDATION_ERROR');
    case 'REPLACEMENT_ENDS_AT_INVALID':
      return badRequest(res, 'replacementEndsAt must be a valid ISO date string.', 'VALIDATION_ERROR');
    default:
      return null;
  }
}

function toAvailabilityConflictResponse(res: Response, error: Error) {
  switch (error.message) {
    case 'AVAILABILITY_RULE_OVERLAP':
      return badRequest(res, 'This recurring rule overlaps an existing recurring availability rule.', 'AVAILABILITY_RULE_OVERLAP');
    case 'AVAILABILITY_SLOT_OVERLAP':
      return badRequest(res, 'This availability overlaps an existing one-off slot.', 'AVAILABILITY_SLOT_OVERLAP');
    case 'AVAILABILITY_APPOINTMENT_OVERLAP':
      return badRequest(res, 'This availability overlaps an existing appointment.', 'AVAILABILITY_APPOINTMENT_OVERLAP');
    case 'AVAILABILITY_RULE_OCCURRENCE_NOT_FOUND':
      return badRequest(res, 'That date is not an occurrence of this recurring rule.', 'AVAILABILITY_RULE_OCCURRENCE_NOT_FOUND');
    default:
      return null;
  }
}

function logDetailedError(label: string, err: unknown) {
  if (err && typeof err === 'object') {
    const error = err as { message?: string; code?: string; detail?: string; constraint?: string };
    console.error(label, error);
    return;
  }

  console.error(label, err);
}

export async function listCurrentTherapistAvailabilityRulesHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const therapist = await getCurrentTherapistOrThrow(ctx.orgId, ctx.membershipId);
    const rules = await listRecurringAvailabilityRules(ctx.orgId, therapist.id);

    return res.json({ ok: true, rules });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(res, [], 'No active organization context.', 'ORG_CONTEXT_REQUIRED');
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(res, 'Create your therapist profile before managing availability rules.', 'THERAPIST_PROFILE_NOT_FOUND');
      }
    }

    logDetailedError('LIST CURRENT THERAPIST AVAILABILITY RULES ERROR:', err);
    return internalServerError(res);
  }
}

export async function createCurrentTherapistAvailabilityRuleHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const therapist = await getCurrentTherapistOrThrow(ctx.orgId, ctx.membershipId);
    const input = parseRuleInput(req.body);
    const rule = await createRecurringAvailabilityRule(ctx.orgId, therapist.id, ctx.membershipId, input);

    return res.status(201).json({ ok: true, rule });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse = toValidationResponse(res, err) ?? toAvailabilityConflictResponse(res, err);
      if (validationResponse) return validationResponse;

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(res, [], 'No active organization context.', 'ORG_CONTEXT_REQUIRED');
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(res, 'Create your therapist profile before managing availability rules.', 'THERAPIST_PROFILE_NOT_FOUND');
      }
    }

    logDetailedError('CREATE CURRENT THERAPIST AVAILABILITY RULE ERROR:', err);
    return internalServerError(res);
  }
}

export async function updateCurrentTherapistAvailabilityRuleHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const therapist = await getCurrentTherapistOrThrow(ctx.orgId, ctx.membershipId);
    const input = parseRuleInput(req.body);
    const ruleId = req.params.ruleId;

    if (!ruleId) {
      return badRequest(res, 'ruleId is required.', 'VALIDATION_ERROR');
    }

    const rule = await updateRecurringAvailabilityRule(ctx.orgId, therapist.id, ctx.membershipId, ruleId, input);

    return res.json({ ok: true, rule });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse = toValidationResponse(res, err) ?? toAvailabilityConflictResponse(res, err);
      if (validationResponse) return validationResponse;

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(res, [], 'No active organization context.', 'ORG_CONTEXT_REQUIRED');
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(res, 'Create your therapist profile before managing availability rules.', 'THERAPIST_PROFILE_NOT_FOUND');
      }

      if (err.message === 'AVAILABILITY_RULE_NOT_FOUND') {
        return notFound(res, 'Availability rule not found.', 'AVAILABILITY_RULE_NOT_FOUND');
      }
    }

    logDetailedError('UPDATE CURRENT THERAPIST AVAILABILITY RULE ERROR:', err);
    return internalServerError(res);
  }
}

export async function deleteCurrentTherapistAvailabilityRuleHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const therapist = await getCurrentTherapistOrThrow(ctx.orgId, ctx.membershipId);
    const ruleId = req.params.ruleId;

    if (!ruleId) {
      return badRequest(res, 'ruleId is required.', 'VALIDATION_ERROR');
    }

    await deleteRecurringAvailabilityRule(ctx.orgId, therapist.id, ctx.membershipId, ruleId);

    return res.json({ ok: true });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(res, [], 'No active organization context.', 'ORG_CONTEXT_REQUIRED');
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(res, 'Create your therapist profile before managing availability rules.', 'THERAPIST_PROFILE_NOT_FOUND');
      }

      if (err.message === 'AVAILABILITY_RULE_NOT_FOUND') {
        return notFound(res, 'Availability rule not found.', 'AVAILABILITY_RULE_NOT_FOUND');
      }
    }

    logDetailedError('DELETE CURRENT THERAPIST AVAILABILITY RULE ERROR:', err);
    return internalServerError(res);
  }
}

export async function upsertCurrentTherapistAvailabilityRuleExceptionHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const therapist = await getCurrentTherapistOrThrow(ctx.orgId, ctx.membershipId);
    const ruleId = req.params.ruleId;

    if (!ruleId) {
      return badRequest(res, 'ruleId is required.', 'VALIDATION_ERROR');
    }

    const input = parseExceptionInput(req.body);
    const exception = await upsertRecurringAvailabilityException(ctx.orgId, therapist.id, ctx.membershipId, ruleId, input);

    return res.json({ ok: true, exception });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse = toValidationResponse(res, err) ?? toAvailabilityConflictResponse(res, err);
      if (validationResponse) return validationResponse;

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(res, [], 'No active organization context.', 'ORG_CONTEXT_REQUIRED');
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(res, 'Create your therapist profile before managing availability rules.', 'THERAPIST_PROFILE_NOT_FOUND');
      }

      if (err.message === 'AVAILABILITY_RULE_NOT_FOUND') {
        return notFound(res, 'Availability rule not found.', 'AVAILABILITY_RULE_NOT_FOUND');
      }
    }

    logDetailedError('UPSERT CURRENT THERAPIST AVAILABILITY RULE EXCEPTION ERROR:', err);
    return internalServerError(res);
  }
}