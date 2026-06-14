import type { Request, Response } from 'express';
import { isSessionMode, type SessionMode } from '../types/booking';
import {
  badRequest,
  forbidden,
  internalServerError,
  notFound,
} from '../utils/authResponses';
import {
  createCurrentTherapistAvailabilitySlot,
  deleteCurrentTherapistAvailabilitySlot,
  listCurrentTherapistAvailabilitySlots,
  updateCurrentTherapistAvailabilitySlot,
  type AvailabilitySlotInput,
  type AvailabilitySlotRangeInput,
} from '../services/therapist.service';
import { getActiveOrgContext } from '../utils/orgContext';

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

function parseOptionalDateValue(value: unknown, code: string) {
  if (value == null || value === '') {
    return undefined;
  }

  return parseDateValue(value, code);
}

function validateSessionModeValue(value: unknown, required: boolean) {
  if (value == null) {
    if (required) {
      throw new Error('SESSION_MODE_REQUIRED');
    }

    return undefined;
  }

  if (!isSessionMode(value)) {
    throw new Error('SESSION_MODE_INVALID');
  }

  return value as SessionMode;
}

function parseCreateInput(body: unknown): AvailabilitySlotInput {
  const payload = (body ?? {}) as Record<string, unknown>;
  const startsAt = parseDateValue(payload.startsAt, 'STARTS_AT_INVALID');
  const endsAt = parseDateValue(payload.endsAt, 'ENDS_AT_INVALID');
  const sessionMode = validateSessionModeValue(payload.sessionMode, true)!;

  if (endsAt <= startsAt) {
    throw new Error('INVALID_TIME_RANGE');
  }

  return {
    startsAt,
    endsAt,
    sessionMode,
  };
}

function parseUpdateInput(body: unknown): AvailabilitySlotInput {
  return parseCreateInput(body);
}

function parseRangeInput(query: Request['query']): AvailabilitySlotRangeInput {
  const startsAt = parseOptionalDateValue(query.start, 'RANGE_START_INVALID');
  const endsAt = parseOptionalDateValue(query.end, 'RANGE_END_INVALID');

  if (startsAt && endsAt && endsAt <= startsAt) {
    throw new Error('INVALID_RANGE_FILTER');
  }

  return {
    startsAt,
    endsAt,
  };
}

function toValidationResponse(res: Response, error: Error) {
  switch (error.message) {
    case 'STARTS_AT_INVALID':
      return badRequest(res, 'startsAt must be a valid ISO date string.', 'VALIDATION_ERROR');
    case 'ENDS_AT_INVALID':
      return badRequest(res, 'endsAt must be a valid ISO date string.', 'VALIDATION_ERROR');
    case 'RANGE_START_INVALID':
      return badRequest(res, 'start must be a valid ISO date string.', 'VALIDATION_ERROR');
    case 'RANGE_END_INVALID':
      return badRequest(res, 'end must be a valid ISO date string.', 'VALIDATION_ERROR');
    case 'INVALID_TIME_RANGE':
      return badRequest(
        res,
        'endsAt must be later than startsAt.',
        'VALIDATION_ERROR',
      );
    case 'INVALID_RANGE_FILTER':
      return badRequest(
        res,
        'The end filter must be later than the start filter.',
        'VALIDATION_ERROR',
      );
    case 'SESSION_MODE_REQUIRED':
      return badRequest(res, 'Session mode is required.', 'VALIDATION_ERROR');
    case 'SESSION_MODE_INVALID':
      return badRequest(
        res,
        'Session mode must be one of in_person, virtual, or hybrid.',
        'VALIDATION_ERROR',
      );
    default:
      return null;
  }
}

function toAvailabilityConflictResponse(res: Response, error: Error) {
  switch (error.message) {
    case 'AVAILABILITY_SLOT_OVERLAP':
      return badRequest(
        res,
        'This slot overlaps an existing one-off availability slot.',
        'AVAILABILITY_SLOT_OVERLAP',
      );
    case 'AVAILABILITY_RULE_OVERLAP':
      return badRequest(
        res,
        'This slot overlaps a recurring availability occurrence.',
        'AVAILABILITY_RULE_OVERLAP',
      );
    case 'AVAILABILITY_APPOINTMENT_OVERLAP':
      return badRequest(
        res,
        'This slot overlaps an existing appointment.',
        'AVAILABILITY_APPOINTMENT_OVERLAP',
      );
    default:
      return null;
  }
}

function logDetailedError(label: string, err: unknown) {
  if (err && typeof err === 'object') {
    const error = err as {
      message?: string;
      code?: string;
      detail?: string;
      constraint?: string;
      table?: string;
      column?: string;
      routine?: string;
    };

    console.error(label, {
      message: error.message,
      code: error.code,
      detail: error.detail,
      constraint: error.constraint,
      table: error.table,
      column: error.column,
      routine: error.routine,
      raw: err,
    });
    return;
  }

  console.error(label, err);
}

export async function listCurrentTherapistAvailabilityHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const range = parseRangeInput(req.query);

    const slots = await listCurrentTherapistAvailabilitySlots(
      ctx.orgId,
      ctx.membershipId,
      range,
    );

    return res.json({
      ok: true,
      slots,
    });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse = toValidationResponse(res, err);

      if (validationResponse) {
        return validationResponse;
      }

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(
          res,
          [],
          'No active organization context.',
          'ORG_CONTEXT_REQUIRED',
        );
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(
          res,
          'Therapist profile not found for this account.',
          'THERAPIST_PROFILE_NOT_FOUND',
        );
      }
    }

    logDetailedError('LIST CURRENT THERAPIST AVAILABILITY ERROR:', err);
    return internalServerError(res);
  }
}

export async function createCurrentTherapistAvailabilityHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const input = parseCreateInput(req.body);

    const slot = await createCurrentTherapistAvailabilitySlot(
      ctx.orgId,
      ctx.membershipId,
      input,
    );

    return res.status(201).json({
      ok: true,
      slot,
    });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse =
        toValidationResponse(res, err) ?? toAvailabilityConflictResponse(res, err);

      if (validationResponse) {
        return validationResponse;
      }

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(
          res,
          [],
          'No active organization context.',
          'ORG_CONTEXT_REQUIRED',
        );
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(
          res,
          'Create your therapist profile before managing availability.',
          'THERAPIST_PROFILE_NOT_FOUND',
        );
      }
    }

    logDetailedError('CREATE CURRENT THERAPIST AVAILABILITY ERROR:', err);
    return internalServerError(res);
  }
}

export async function updateCurrentTherapistAvailabilityHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const input = parseUpdateInput(req.body);
    const slotId = req.params.slotId;

    if (!slotId) {
      return badRequest(res, 'slotId is required.', 'VALIDATION_ERROR');
    }

    const slot = await updateCurrentTherapistAvailabilitySlot(
      ctx.orgId,
      ctx.membershipId,
      slotId,
      input,
    );

    return res.json({
      ok: true,
      slot,
    });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse =
        toValidationResponse(res, err) ?? toAvailabilityConflictResponse(res, err);

      if (validationResponse) {
        return validationResponse;
      }

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(
          res,
          [],
          'No active organization context.',
          'ORG_CONTEXT_REQUIRED',
        );
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(
          res,
          'Create your therapist profile before managing availability.',
          'THERAPIST_PROFILE_NOT_FOUND',
        );
      }

      if (err.message === 'AVAILABILITY_SLOT_NOT_FOUND') {
        return notFound(
          res,
          'Availability slot not found.',
          'AVAILABILITY_SLOT_NOT_FOUND',
        );
      }
    }

    logDetailedError('UPDATE CURRENT THERAPIST AVAILABILITY ERROR:', err);
    return internalServerError(res);
  }
}

export async function deleteCurrentTherapistAvailabilityHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const slotId = req.params.slotId;

    if (!slotId) {
      return badRequest(res, 'slotId is required.', 'VALIDATION_ERROR');
    }

    await deleteCurrentTherapistAvailabilitySlot(ctx.orgId, ctx.membershipId, slotId);

    return res.json({
      ok: true,
    });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(
          res,
          [],
          'No active organization context.',
          'ORG_CONTEXT_REQUIRED',
        );
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(
          res,
          'Create your therapist profile before managing availability.',
          'THERAPIST_PROFILE_NOT_FOUND',
        );
      }

      if (err.message === 'AVAILABILITY_SLOT_NOT_FOUND') {
        return notFound(
          res,
          'Availability slot not found.',
          'AVAILABILITY_SLOT_NOT_FOUND',
        );
      }
    }

    logDetailedError('DELETE CURRENT THERAPIST AVAILABILITY ERROR:', err);
    return internalServerError(res);
  }
}