import type { Request, Response } from 'express';
import {
  badRequest,
  conflict,
  forbidden,
  internalServerError,
  notFound,
} from '../utils/authResponses';
import { getActiveOrgContext } from '../utils/orgContext';
import {
  assignBenefitEnrollmentForOrg,
  createBenefitProgramForOrg,
  getConsumerOrgPrivacySafeAnalytics,
  getCurrentMemberBenefitSummary,
  listBenefitEnrollmentsForOrg,
  listBenefitProgramsForOrg,
  listBenefitUsageLedgerForEnrollment,
  listConsumerOrgMembers,
  selectBenefitEnrollmentForOrg,
  unassignBenefitEnrollmentForOrg,
  updateBenefitProgramForOrg,
} from '../services/benefit.service';
import type {
  BenefitQuotaPeriodUnit,
  BenefitRolloverPolicy,
} from '../types/benefits';

function parseDateValue(value: unknown, code: string): Date {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(code);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(code);
  }

  return date;
}

function parsePositiveInteger(value: unknown, code: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(code);
  }

  return value;
}

function parseNonNegativeInteger(value: unknown, code: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(code);
  }

  return value;
}

function parseOptionalAnchorMonth(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 12) {
    throw new Error('BENEFIT_QUOTA_ANCHOR_MONTH_INVALID');
  }

  return value;
}

function parseOptionalAnchorDay(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 31) {
    throw new Error('BENEFIT_QUOTA_ANCHOR_DAY_INVALID');
  }

  return value;
}

function parseQuotaPeriodUnit(value: unknown): BenefitQuotaPeriodUnit {
  if (value === undefined || value === null || value === '') {
    return 'ANNUAL';
  }

  if (value !== 'ANNUAL' && value !== 'MONTHLY' && value !== 'QUARTERLY') {
    throw new Error('BENEFIT_QUOTA_PERIOD_UNIT_INVALID');
  }

  return value;
}

function parseOptionalQuotaPeriodUnit(
  value: unknown
): BenefitQuotaPeriodUnit | undefined {
  if (value === undefined) {
    return undefined;
  }

  return parseQuotaPeriodUnit(value);
}

function parseRolloverPolicy(value: unknown): BenefitRolloverPolicy {
  if (value === undefined || value === null || value === '') {
    return 'NO_ROLLOVER';
  }

  if (value !== 'NO_ROLLOVER') {
    throw new Error('BENEFIT_ROLLOVER_POLICY_UNSUPPORTED');
  }

  return value;
}

function parseOptionalRolloverPolicy(
  value: unknown
): BenefitRolloverPolicy | undefined {
  if (value === undefined) {
    return undefined;
  }

  return parseRolloverPolicy(value);
}

function parseCreateBenefitProgramInput(body: Request['body']) {
  const payload = (body ?? {}) as Record<string, unknown>;

  const name =
    typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : null;

  if (!name) {
    throw new Error('BENEFIT_PROGRAM_NAME_REQUIRED');
  }

  const sessionsAllowed = parsePositiveInteger(
    payload.sessionsAllowed,
    'BENEFIT_PROGRAM_SESSIONS_ALLOWED_INVALID'
  );

  const validFrom = parseDateValue(
    payload.validFrom,
    'BENEFIT_PROGRAM_VALID_FROM_INVALID'
  );
  const validUntil = parseDateValue(
    payload.validUntil,
    'BENEFIT_PROGRAM_VALID_UNTIL_INVALID'
  );

  if (validUntil <= validFrom) {
    throw new Error('BENEFIT_PROGRAM_DATE_RANGE_INVALID');
  }

  return {
    name,
    description:
      typeof payload.description === 'string' && payload.description.trim()
        ? payload.description.trim()
        : null,
    sessionsAllowed,
    priority:
      'priority' in payload
        ? parseNonNegativeInteger(
            payload.priority,
            'BENEFIT_PROGRAM_PRIORITY_INVALID'
          )
        : 0,
    validFrom,
    validUntil,
    quotaPeriodUnit: parseQuotaPeriodUnit(payload.quotaPeriodUnit),
    quotaPeriodAnchorMonth: parseOptionalAnchorMonth(
      payload.quotaPeriodAnchorMonth
    ),
    quotaPeriodAnchorDay: parseOptionalAnchorDay(payload.quotaPeriodAnchorDay),
    rolloverPolicy: parseRolloverPolicy(payload.rolloverPolicy),
    isActive: payload.isActive === false ? false : true,
  };
}

function parseUpdateBenefitProgramInput(body: Request['body']) {
  const payload = (body ?? {}) as Record<string, unknown>;
  const patch: {
    name?: string;
    description?: string | null;
    sessionsAllowed?: number;
    priority?: number;
    validFrom?: Date;
    validUntil?: Date;
    quotaPeriodUnit?: BenefitQuotaPeriodUnit;
    quotaPeriodAnchorMonth?: number | null;
    quotaPeriodAnchorDay?: number | null;
    rolloverPolicy?: BenefitRolloverPolicy;
    isActive?: boolean;
  } = {};

  if ('name' in payload) {
    if (typeof payload.name !== 'string' || !payload.name.trim()) {
      throw new Error('BENEFIT_PROGRAM_NAME_REQUIRED');
    }

    patch.name = payload.name.trim();
  }

  if ('description' in payload) {
    patch.description =
      typeof payload.description === 'string' && payload.description.trim()
        ? payload.description.trim()
        : null;
  }

  if ('sessionsAllowed' in payload) {
    patch.sessionsAllowed = parsePositiveInteger(
      payload.sessionsAllowed,
      'BENEFIT_PROGRAM_SESSIONS_ALLOWED_INVALID'
    );
  }

  if ('priority' in payload) {
    patch.priority = parseNonNegativeInteger(
      payload.priority,
      'BENEFIT_PROGRAM_PRIORITY_INVALID'
    );
  }

  if ('validFrom' in payload) {
    patch.validFrom = parseDateValue(
      payload.validFrom,
      'BENEFIT_PROGRAM_VALID_FROM_INVALID'
    );
  }

  if ('validUntil' in payload) {
    patch.validUntil = parseDateValue(
      payload.validUntil,
      'BENEFIT_PROGRAM_VALID_UNTIL_INVALID'
    );
  }

  if ('quotaPeriodUnit' in payload) {
    patch.quotaPeriodUnit = parseOptionalQuotaPeriodUnit(
      payload.quotaPeriodUnit
    );
  }

  if ('quotaPeriodAnchorMonth' in payload) {
    patch.quotaPeriodAnchorMonth = parseOptionalAnchorMonth(
      payload.quotaPeriodAnchorMonth
    );
  }

  if ('quotaPeriodAnchorDay' in payload) {
    patch.quotaPeriodAnchorDay = parseOptionalAnchorDay(
      payload.quotaPeriodAnchorDay
    );
  }

  if ('rolloverPolicy' in payload) {
    patch.rolloverPolicy = parseOptionalRolloverPolicy(payload.rolloverPolicy);
  }

  if ('isActive' in payload) {
    if (typeof payload.isActive !== 'boolean') {
      throw new Error('BENEFIT_PROGRAM_IS_ACTIVE_INVALID');
    }

    patch.isActive = payload.isActive;
  }

  if (
    patch.validFrom &&
    patch.validUntil &&
    patch.validUntil <= patch.validFrom
  ) {
    throw new Error('BENEFIT_PROGRAM_DATE_RANGE_INVALID');
  }

  return patch;
}

function parseProgramId(req: Request) {
  const programId = req.params.programId;

  if (!programId) {
    throw new Error('BENEFIT_PROGRAM_ID_REQUIRED');
  }

  return programId;
}

function parseEnrollmentId(req: Request) {
  const enrollmentId = req.params.enrollmentId;

  if (!enrollmentId) {
    throw new Error('BENEFIT_ENROLLMENT_ID_REQUIRED');
  }

  return enrollmentId;
}

function parseAssignEnrollmentInput(body: Request['body']) {
  const payload = (body ?? {}) as Record<string, unknown>;

  if (
    typeof payload.memberMembershipId !== 'string' ||
    !payload.memberMembershipId.trim()
  ) {
    throw new Error('MEMBER_MEMBERSHIP_ID_REQUIRED');
  }

  if (typeof payload.programId !== 'string' || !payload.programId.trim()) {
    throw new Error('BENEFIT_PROGRAM_ID_REQUIRED');
  }

  if ('selected' in payload && typeof payload.selected !== 'boolean') {
    throw new Error('BENEFIT_ENROLLMENT_SELECTED_INVALID');
  }

  return {
    memberMembershipId: payload.memberMembershipId.trim(),
    programId: payload.programId.trim(),
    selected: payload.selected === true,
  };
}

function toKnownErrorResponse(res: Response, err: Error) {
  switch (err.message) {
    case 'BENEFIT_PROGRAM_NAME_REQUIRED':
      return badRequest(
        res,
        'Benefit program name is required.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_PROGRAM_SESSIONS_ALLOWED_INVALID':
      return badRequest(
        res,
        'sessionsAllowed must be a positive integer.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_PROGRAM_PRIORITY_INVALID':
      return badRequest(
        res,
        'priority must be a non-negative integer.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_PROGRAM_VALID_FROM_INVALID':
      return badRequest(
        res,
        'validFrom must be a valid date string.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_PROGRAM_VALID_UNTIL_INVALID':
      return badRequest(
        res,
        'validUntil must be a valid date string.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_PROGRAM_DATE_RANGE_INVALID':
      return badRequest(
        res,
        'validUntil must be after validFrom.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_PROGRAM_IS_ACTIVE_INVALID':
      return badRequest(
        res,
        'isActive must be a boolean.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_QUOTA_PERIOD_UNIT_INVALID':
      return badRequest(
        res,
        'quotaPeriodUnit must be ANNUAL, MONTHLY, or QUARTERLY.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_QUOTA_ANCHOR_MONTH_INVALID':
      return badRequest(
        res,
        'quotaPeriodAnchorMonth must be an integer between 1 and 12.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_QUOTA_ANCHOR_DAY_INVALID':
      return badRequest(
        res,
        'quotaPeriodAnchorDay must be an integer between 1 and 31.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_ROLLOVER_POLICY_UNSUPPORTED':
      return badRequest(
        res,
        'Only NO_ROLLOVER is currently supported for rolloverPolicy.',
        'VALIDATION_ERROR'
      );

    case 'BENEFIT_PROGRAM_ID_REQUIRED':
      return badRequest(res, 'programId is required.', 'VALIDATION_ERROR');

    case 'BENEFIT_ENROLLMENT_ID_REQUIRED':
      return badRequest(res, 'enrollmentId is required.', 'VALIDATION_ERROR');

    case 'BENEFIT_ENROLLMENT_SELECTED_INVALID':
      return badRequest(res, 'selected must be a boolean.', 'VALIDATION_ERROR');

    case 'MEMBER_MEMBERSHIP_ID_REQUIRED':
      return badRequest(
        res,
        'memberMembershipId is required.',
        'VALIDATION_ERROR'
      );

    case 'CONSUMER_ORG_REQUIRED':
      return forbidden(
        res,
        [],
        'Benefits are available only for consumer organizations.',
        'CONSUMER_ORG_REQUIRED'
      );

    case 'BENEFIT_PROGRAM_NOT_FOUND':
      return notFound(
        res,
        'Benefit program not found.',
        'BENEFIT_PROGRAM_NOT_FOUND'
      );

    case 'BENEFIT_PROGRAM_INACTIVE':
      return conflict(
        res,
        'That benefit program is inactive and cannot be assigned.',
        'BENEFIT_PROGRAM_INACTIVE'
      );

    case 'MEMBER_MEMBERSHIP_NOT_FOUND':
      return notFound(
        res,
        'Member membership not found.',
        'MEMBER_MEMBERSHIP_NOT_FOUND'
      );

    case 'MEMBER_MEMBERSHIP_ROLE_INVALID':
      return conflict(
        res,
        'The selected membership does not belong to a member.',
        'MEMBER_MEMBERSHIP_ROLE_INVALID'
      );

    case 'BENEFIT_ENROLLMENT_NOT_FOUND':
      return notFound(
        res,
        'Benefit enrollment not found.',
        'BENEFIT_ENROLLMENT_NOT_FOUND'
      );

    case 'BENEFIT_ENROLLMENT_HAS_USAGE':
      return conflict(
        res,
        'This enrollment already has usage history. Deactivate it instead of deleting it.',
        'BENEFIT_ENROLLMENT_HAS_USAGE'
      );

    default:
      return null;
  }
}

export async function listBenefitProgramsHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const programs = await listBenefitProgramsForOrg(ctx.orgId);

    return res.json({
      ok: true,
      programs,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('LIST BENEFIT PROGRAMS ERROR:', err);
    return internalServerError(res);
  }
}

export async function getConsumerOrgAnalyticsHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const analytics = await getConsumerOrgPrivacySafeAnalytics(ctx.orgId);

    return res.json({
      ok: true,
      analytics,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('GET CONSUMER ORG ANALYTICS ERROR:', err);
    return internalServerError(res);
  }
}

export async function createBenefitProgramHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const input = parseCreateBenefitProgramInput(req.body);
    const program = await createBenefitProgramForOrg(ctx.orgId, input, {
      userId: ctx.userId,
      membershipId: ctx.membershipId,
    });

    return res.status(201).json({
      ok: true,
      program,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('CREATE BENEFIT PROGRAM ERROR:', err);
    return internalServerError(res);
  }
}

export async function updateBenefitProgramHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const programId = parseProgramId(req);
    const input = parseUpdateBenefitProgramInput(req.body);
    const program = await updateBenefitProgramForOrg(
      ctx.orgId,
      programId,
      input,
      {
        userId: ctx.userId,
        membershipId: ctx.membershipId,
      }
    );

    return res.json({
      ok: true,
      program,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('UPDATE BENEFIT PROGRAM ERROR:', err);
    return internalServerError(res);
  }
}

export async function listBenefitMembersHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const members = await listConsumerOrgMembers(ctx.orgId);

    return res.json({
      ok: true,
      members,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('LIST BENEFIT MEMBERS ERROR:', err);
    return internalServerError(res);
  }
}

export async function listBenefitEnrollmentsHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const enrollments = await listBenefitEnrollmentsForOrg(ctx.orgId);

    return res.json({
      ok: true,
      enrollments,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('LIST BENEFIT ENROLLMENTS ERROR:', err);
    return internalServerError(res);
  }
}

export async function listBenefitUsageLedgerHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const enrollmentId = parseEnrollmentId(req);
    const ledger = await listBenefitUsageLedgerForEnrollment(
      ctx.orgId,
      enrollmentId
    );

    return res.json({
      ok: true,
      ledger,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('LIST BENEFIT USAGE LEDGER ERROR:', err);
    return internalServerError(res);
  }
}

export async function assignBenefitEnrollmentHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const input = parseAssignEnrollmentInput(req.body);
    const enrollment = await assignBenefitEnrollmentForOrg(ctx.orgId, input, {
      userId: ctx.userId,
      membershipId: ctx.membershipId,
    });

    return res.status(201).json({
      ok: true,
      enrollment,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('ASSIGN BENEFIT ENROLLMENT ERROR:', err);
    return internalServerError(res);
  }
}

export async function selectBenefitEnrollmentHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const enrollmentId = parseEnrollmentId(req);
    const enrollment = await selectBenefitEnrollmentForOrg(
      ctx.orgId,
      {
        enrollmentId,
      },
      {
        userId: ctx.userId,
        membershipId: ctx.membershipId,
      }
    );

    return res.json({
      ok: true,
      enrollment,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('SELECT BENEFIT ENROLLMENT ERROR:', err);
    return internalServerError(res);
  }
}

export async function unassignBenefitEnrollmentHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const enrollmentId = parseEnrollmentId(req);

    await unassignBenefitEnrollmentForOrg(ctx.orgId, enrollmentId, {
      userId: ctx.userId,
      membershipId: ctx.membershipId,
    });

    return res.json({
      ok: true,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('UNASSIGN BENEFIT ENROLLMENT ERROR:', err);
    return internalServerError(res);
  }
}

export async function getCurrentMemberBenefitSummaryHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const summary = await getCurrentMemberBenefitSummary(
      ctx.orgId,
      ctx.membershipId
    );

    return res.json({
      ok: true,
      summary,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    console.error('GET CURRENT MEMBER BENEFIT SUMMARY ERROR:', err);
    return internalServerError(res);
  }
}