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
  acceptCurrentMemberAppointmentReschedule,
  acceptCurrentTherapistAppointmentReschedule,
  cancelCurrentMemberAppointment,
  cancelCurrentMemberAppointmentReschedule,
  cancelCurrentTherapistAppointmentReschedule,
  confirmCurrentTherapistAppointment,
  declineCurrentMemberAppointmentReschedule,
  declineCurrentTherapistAppointment,
  declineCurrentTherapistAppointmentReschedule,
  listCurrentMemberAppointmentRescheduleRequests,
  listCurrentMemberAppointments,
  listCurrentProviderOrgAppointments,
  listCurrentProviderOrgClients,
  listCurrentTherapistAppointmentRescheduleRequests,
  listCurrentTherapistAppointments,
  listCurrentTherapistPendingRequests,
  requestAppointment,
  requestCurrentMemberAppointmentReschedule,
  requestCurrentTherapistAppointmentReschedule,
} from '../services/appointment.service';
import { isBookingFundingType } from '../types/booking';

function parseRequestInput(body: unknown) {
  const payload = (body ?? {}) as Record<string, unknown>;
  const availabilitySlotId = payload.availabilitySlotId;

  if (typeof availabilitySlotId !== 'string' || !availabilitySlotId.trim()) {
    throw new Error('APPOINTMENT_SLOT_ID_REQUIRED');
  }

  const bookingFundingType = payload.bookingFundingType;

  if (
    bookingFundingType !== undefined &&
    !isBookingFundingType(bookingFundingType)
  ) {
    throw new Error('BOOKING_FUNDING_TYPE_INVALID');
  }

  return {
    availabilitySlotId: availabilitySlotId.trim(),
    bookingFundingType,
  };
}

function parseAppointmentId(req: Request) {
  const appointmentId = req.params.appointmentId;

  if (!appointmentId) {
    throw new Error('APPOINTMENT_ID_REQUIRED');
  }

  return appointmentId;
}

function parseRescheduleRequestId(req: Request) {
  const requestId = req.params.requestId;

  if (!requestId) {
    throw new Error('RESCHEDULE_REQUEST_ID_REQUIRED');
  }

  return requestId;
}

function parseRescheduleRequestInput(body: unknown) {
  const payload = (body ?? {}) as Record<string, unknown>;
  const requestedAvailabilitySlotId = payload.requestedAvailabilitySlotId;

  if (
    typeof requestedAvailabilitySlotId !== 'string' ||
    !requestedAvailabilitySlotId.trim()
  ) {
    throw new Error('RESCHEDULE_REQUESTED_SLOT_ID_REQUIRED');
  }

  return {
    requestedAvailabilitySlotId: requestedAvailabilitySlotId.trim(),
  };
}

function parseRescheduleDecisionInput(body: unknown) {
  const payload = (body ?? {}) as Record<string, unknown>;
  const reason = payload.reason;

  if (reason !== undefined && reason !== null && typeof reason !== 'string') {
    throw new Error('RESCHEDULE_REASON_INVALID');
  }

  return {
    reason: typeof reason === 'string' ? reason.trim() || null : null,
  };
}

function toKnownErrorResponse(res: Response, err: Error) {
  switch (err.message) {
    case 'APPOINTMENT_SLOT_ID_REQUIRED':
      return badRequest(
        res,
        'availabilitySlotId is required.',
        'VALIDATION_ERROR'
      );
    case 'APPOINTMENT_ID_REQUIRED':
      return badRequest(res, 'appointmentId is required.', 'VALIDATION_ERROR');
    case 'RESCHEDULE_REQUEST_ID_REQUIRED':
      return badRequest(res, 'requestId is required.', 'VALIDATION_ERROR');
    case 'RESCHEDULE_REQUESTED_SLOT_ID_REQUIRED':
      return badRequest(
        res,
        'requestedAvailabilitySlotId is required.',
        'VALIDATION_ERROR'
      );
    case 'RESCHEDULE_REASON_INVALID':
      return badRequest(res, 'reason must be a string.', 'VALIDATION_ERROR');
    case 'BOOKING_FUNDING_TYPE_INVALID':
      return badRequest(
        res,
        'bookingFundingType must be ORG_BENEFIT or PERSONAL.',
        'BOOKING_FUNDING_TYPE_INVALID'
      );
    case 'ACTIVE_ORG_CONTEXT_REQUIRED':
      return forbidden(
        res,
        [],
        'No active organization context.',
        'ORG_CONTEXT_REQUIRED'
      );
    case 'APPOINTMENT_SLOT_NOT_FOUND':
      return notFound(
        res,
        'That availability slot could not be found.',
        'APPOINTMENT_SLOT_NOT_FOUND'
      );
    case 'APPOINTMENT_NOT_FOUND':
      return notFound(
        res,
        'That appointment could not be found.',
        'APPOINTMENT_NOT_FOUND'
      );
    case 'RESCHEDULE_REQUEST_NOT_FOUND':
      return notFound(
        res,
        'That reschedule request could not be found.',
        'RESCHEDULE_REQUEST_NOT_FOUND'
      );
    case 'THERAPIST_PROFILE_NOT_FOUND':
      return notFound(
        res,
        'Therapist profile not found.',
        'THERAPIST_PROFILE_NOT_FOUND'
      );
    case 'THERAPIST_PROFILE_INACTIVE':
      return conflict(
        res,
        'This therapist is not currently accepting bookings.',
        'THERAPIST_PROFILE_INACTIVE'
      );
    case 'APPOINTMENT_SLOT_NOT_BOOKABLE':
      return conflict(
        res,
        'This slot is no longer bookable.',
        'APPOINTMENT_SLOT_NOT_BOOKABLE'
      );
    case 'APPOINTMENT_SLOT_ALREADY_RESERVED':
      return conflict(
        res,
        'This slot has already been reserved.',
        'APPOINTMENT_SLOT_ALREADY_RESERVED'
      );
    case 'RESCHEDULE_SLOT_UNCHANGED':
      return conflict(
        res,
        'Choose a different availability slot for rescheduling.',
        'RESCHEDULE_SLOT_UNCHANGED'
      );
    case 'RESCHEDULE_SLOT_PROVIDER_MISMATCH':
      return conflict(
        res,
        'The requested slot must belong to the same provider.',
        'RESCHEDULE_SLOT_PROVIDER_MISMATCH'
      );
    case 'RESCHEDULE_SLOT_THERAPIST_MISMATCH':
      return conflict(
        res,
        'The requested slot must belong to the same therapist.',
        'RESCHEDULE_SLOT_THERAPIST_MISMATCH'
      );
    case 'RESCHEDULE_REQUEST_ALREADY_OPEN':
      return conflict(
        res,
        'This appointment already has an open reschedule request.',
        'RESCHEDULE_REQUEST_ALREADY_OPEN'
      );
    case 'RESCHEDULE_REQUEST_STATUS_INVALID':
      return conflict(
        res,
        'This reschedule request is no longer open.',
        'RESCHEDULE_REQUEST_STATUS_INVALID'
      );
    case 'RESCHEDULE_REQUEST_SELF_RESPONSE_FORBIDDEN':
      return forbidden(
        res,
        [],
        'The requester cannot accept or decline their own reschedule request.',
        'RESCHEDULE_REQUEST_SELF_RESPONSE_FORBIDDEN'
      );
    case 'BOOKING_SLOT_LOCK_BUSY':
      return conflict(
        res,
        'This slot is currently being booked. Please try again.',
        'BOOKING_SLOT_LOCK_BUSY'
      );
    case 'BOOKING_LOCK_UNAVAILABLE':
      return conflict(
        res,
        'Booking safety lock is temporarily unavailable. Please try again.',
        'BOOKING_LOCK_UNAVAILABLE'
      );
    case 'MEMBER_MEMBERSHIP_NOT_FOUND':
      return notFound(
        res,
        'Member membership not found.',
        'MEMBER_MEMBERSHIP_NOT_FOUND'
      );
    case 'BENEFIT_FUNDING_UNAVAILABLE':
      return conflict(
        res,
        'Organization benefit funding is not available for this booking.',
        'BENEFIT_FUNDING_UNAVAILABLE'
      );
    case 'BENEFIT_ENROLLMENT_REQUIRED':
      return conflict(
        res,
        'You need an active company benefit before booking this session.',
        'BENEFIT_ENROLLMENT_REQUIRED'
      );
    case 'BENEFIT_ENROLLMENT_INACTIVE':
      return conflict(
        res,
        'Your current company benefit is inactive or outside its valid dates.',
        'BENEFIT_ENROLLMENT_INACTIVE'
      );
    case 'BENEFIT_ENROLLMENT_EXHAUSTED':
      return conflict(
        res,
        'Your company benefit has no sessions remaining.',
        'BENEFIT_ENROLLMENT_EXHAUSTED'
      );
    case 'APPOINTMENT_STATUS_INVALID':
      return conflict(
        res,
        'This appointment cannot be changed from its current status.',
        'APPOINTMENT_STATUS_INVALID'
      );
    case 'FORBIDDEN':
      return forbidden(
        res,
        [],
        'You do not have permission to access this appointment.',
        'FORBIDDEN'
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

function sendRescheduleResult(res: Response, status: number, request: unknown) {
  return res.status(status).json({
    ok: true,
    rescheduleRequest: request,
  });
}

export async function requestAppointmentHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const input = parseRequestInput(req.body);

    const appointment = await requestAppointment({
      memberOrgId: ctx.orgId,
      memberMembershipId: ctx.membershipId,
      availabilitySlotId: input.availabilitySlotId,
      bookingFundingType: input.bookingFundingType,
    });

    return res.status(201).json({
      ok: true,
      appointment,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('REQUEST APPOINTMENT ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentMemberAppointmentsHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);

    const appointments = await listCurrentMemberAppointments(
      ctx.orgId,
      ctx.membershipId
    );

    return res.json({
      ok: true,
      appointments,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST MEMBER APPOINTMENTS ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentTherapistAppointmentsHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);

    const appointments = await listCurrentTherapistAppointments(
      ctx.orgId,
      ctx.membershipId
    );

    return res.json({
      ok: true,
      appointments,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST THERAPIST APPOINTMENTS ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentTherapistPendingRequestsHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);

    const appointments = await listCurrentTherapistPendingRequests(
      ctx.orgId,
      ctx.membershipId
    );

    return res.json({
      ok: true,
      appointments,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST THERAPIST PENDING REQUESTS ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentProviderOrgAppointmentsHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointments = await listCurrentProviderOrgAppointments(ctx.orgId);

    return res.json({
      ok: true,
      appointments,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST PROVIDER ORG APPOINTMENTS ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentProviderOrgClientsHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const clients = await listCurrentProviderOrgClients(ctx.orgId);

    return res.json({
      ok: true,
      clients,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST PROVIDER ORG CLIENTS ERROR:', err);
    return internalServerError(res);
  }
}

export async function confirmCurrentTherapistAppointmentHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const appointment = await confirmCurrentTherapistAppointment(
      ctx.orgId,
      ctx.membershipId,
      appointmentId
    );

    return res.json({
      ok: true,
      appointment,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('CONFIRM APPOINTMENT ERROR:', err);
    return internalServerError(res);
  }
}

export async function declineCurrentTherapistAppointmentHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const appointment = await declineCurrentTherapistAppointment(
      ctx.orgId,
      ctx.membershipId,
      appointmentId
    );

    return res.json({
      ok: true,
      appointment,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('DECLINE APPOINTMENT ERROR:', err);
    return internalServerError(res);
  }
}

export async function cancelCurrentMemberAppointmentHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const appointment = await cancelCurrentMemberAppointment(
      ctx.orgId,
      ctx.membershipId,
      appointmentId
    );

    return res.json({
      ok: true,
      appointment,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('CANCEL APPOINTMENT ERROR:', err);
    return internalServerError(res);
  }
}

export async function requestCurrentMemberAppointmentRescheduleHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);
    const input = parseRescheduleRequestInput(req.body);

    const rescheduleRequest = await requestCurrentMemberAppointmentReschedule({
      orgId: ctx.orgId,
      userId: ctx.userId,
      membershipId: ctx.membershipId,
      appointmentId,
      requestedAvailabilitySlotId: input.requestedAvailabilitySlotId,
    });

    return sendRescheduleResult(res, 201, rescheduleRequest);
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('MEMBER RESCHEDULE REQUEST ERROR:', err);
    return internalServerError(res);
  }
}

export async function requestCurrentTherapistAppointmentRescheduleHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);
    const input = parseRescheduleRequestInput(req.body);

    const rescheduleRequest = await requestCurrentTherapistAppointmentReschedule({
      orgId: ctx.orgId,
      userId: ctx.userId,
      membershipId: ctx.membershipId,
      appointmentId,
      requestedAvailabilitySlotId: input.requestedAvailabilitySlotId,
    });

    return sendRescheduleResult(res, 201, rescheduleRequest);
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('THERAPIST RESCHEDULE REQUEST ERROR:', err);
    return internalServerError(res);
  }
}

async function handleMemberRescheduleDecision(
  req: Request,
  res: Response,
  action: 'accept' | 'decline' | 'cancel'
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);
    const requestId = parseRescheduleRequestId(req);
    const input = parseRescheduleDecisionInput(req.body);

    const payload = {
      orgId: ctx.orgId,
      userId: ctx.userId,
      membershipId: ctx.membershipId,
      appointmentId,
      requestId,
      reason: input.reason,
    };

    const rescheduleRequest =
      action === 'accept'
        ? await acceptCurrentMemberAppointmentReschedule(payload)
        : action === 'decline'
          ? await declineCurrentMemberAppointmentReschedule(payload)
          : await cancelCurrentMemberAppointmentReschedule(payload);

    return sendRescheduleResult(res, 200, rescheduleRequest);
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('MEMBER RESCHEDULE DECISION ERROR:', err);
    return internalServerError(res);
  }
}

async function handleTherapistRescheduleDecision(
  req: Request,
  res: Response,
  action: 'accept' | 'decline' | 'cancel'
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);
    const requestId = parseRescheduleRequestId(req);
    const input = parseRescheduleDecisionInput(req.body);

    const payload = {
      orgId: ctx.orgId,
      userId: ctx.userId,
      membershipId: ctx.membershipId,
      appointmentId,
      requestId,
      reason: input.reason,
    };

    const rescheduleRequest =
      action === 'accept'
        ? await acceptCurrentTherapistAppointmentReschedule(payload)
        : action === 'decline'
          ? await declineCurrentTherapistAppointmentReschedule(payload)
          : await cancelCurrentTherapistAppointmentReschedule(payload);

    return sendRescheduleResult(res, 200, rescheduleRequest);
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('THERAPIST RESCHEDULE DECISION ERROR:', err);
    return internalServerError(res);
  }
}

export function acceptCurrentMemberAppointmentRescheduleHandler(
  req: Request,
  res: Response
) {
  return handleMemberRescheduleDecision(req, res, 'accept');
}

export function declineCurrentMemberAppointmentRescheduleHandler(
  req: Request,
  res: Response
) {
  return handleMemberRescheduleDecision(req, res, 'decline');
}

export function cancelCurrentMemberAppointmentRescheduleHandler(
  req: Request,
  res: Response
) {
  return handleMemberRescheduleDecision(req, res, 'cancel');
}

export function acceptCurrentTherapistAppointmentRescheduleHandler(
  req: Request,
  res: Response
) {
  return handleTherapistRescheduleDecision(req, res, 'accept');
}

export function declineCurrentTherapistAppointmentRescheduleHandler(
  req: Request,
  res: Response
) {
  return handleTherapistRescheduleDecision(req, res, 'decline');
}

export function cancelCurrentTherapistAppointmentRescheduleHandler(
  req: Request,
  res: Response
) {
  return handleTherapistRescheduleDecision(req, res, 'cancel');
}

export async function listCurrentMemberAppointmentRescheduleRequestsHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const rescheduleRequests =
      await listCurrentMemberAppointmentRescheduleRequests(
        ctx.orgId,
        ctx.membershipId,
        appointmentId
      );

    return res.json({
      ok: true,
      rescheduleRequests,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST MEMBER RESCHEDULE REQUESTS ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentTherapistAppointmentRescheduleRequestsHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const rescheduleRequests =
      await listCurrentTherapistAppointmentRescheduleRequests(
        ctx.orgId,
        ctx.membershipId,
        appointmentId
      );

    return res.json({
      ok: true,
      rescheduleRequests,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST THERAPIST RESCHEDULE REQUESTS ERROR:', err);
    return internalServerError(res);
  }
}