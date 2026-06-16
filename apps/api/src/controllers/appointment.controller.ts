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
import {
  completeCurrentTherapistAppointment,
  createTherapistAppointmentNote,
  createTherapistAppointmentOutcome,
  listCurrentMemberAppointmentOutcomes,
  listCurrentProviderOrgAppointmentNotes,
  listCurrentProviderOrgAppointmentOutcomes,
  listCurrentTherapistAppointmentNotes,
  listCurrentTherapistAppointmentOutcomes,
} from '../services/appointmentDocumentation.service';
import { isBookingFundingType } from '../types/booking';
import type {
  AppointmentNoteVisibility,
  AppointmentOutcomeVisibility,
} from '../models/appointmentDocumentation.model';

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

function parseAppointmentNoteInput(body: unknown) {
  const payload = (body ?? {}) as Record<string, unknown>;
  const content = payload.content;
  const visibility = payload.visibility;

  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('APPOINTMENT_NOTE_CONTENT_REQUIRED');
  }

  if (
    visibility !== undefined &&
    visibility !== 'PRIVATE_PROVIDER' &&
    visibility !== 'PROVIDER_ORG'
  ) {
    throw new Error('APPOINTMENT_NOTE_VISIBILITY_INVALID');
  }

  return {
    content: content.trim(),
    visibility: visibility as AppointmentNoteVisibility | undefined,
  };
}

function parseAppointmentOutcomeInput(body: unknown) {
  const payload = (body ?? {}) as Record<string, unknown>;
  const summary = payload.summary;
  const recommendation = payload.recommendation;
  const visibility = payload.visibility;

  if (typeof summary !== 'string' || !summary.trim()) {
    throw new Error('APPOINTMENT_OUTCOME_SUMMARY_REQUIRED');
  }

  if (
    recommendation !== undefined &&
    recommendation !== null &&
    typeof recommendation !== 'string'
  ) {
    throw new Error('APPOINTMENT_OUTCOME_RECOMMENDATION_INVALID');
  }

  if (
    visibility !== undefined &&
    visibility !== 'PRIVATE_PROVIDER' &&
    visibility !== 'PROVIDER_ORG' &&
    visibility !== 'MEMBER_SUMMARY'
  ) {
    throw new Error('APPOINTMENT_OUTCOME_VISIBILITY_INVALID');
  }

  return {
    summary: summary.trim(),
    recommendation:
      typeof recommendation === 'string' ? recommendation.trim() || null : null,
    visibility: visibility as AppointmentOutcomeVisibility | undefined,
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
    case 'APPOINTMENT_NOTE_CONTENT_REQUIRED':
      return badRequest(
        res,
        'Note content is required.',
        'APPOINTMENT_NOTE_CONTENT_REQUIRED'
      );
    case 'APPOINTMENT_NOTE_CONTENT_REQUIRED_TOO_LONG':
      return badRequest(
        res,
        'Note content is too long.',
        'APPOINTMENT_NOTE_CONTENT_TOO_LONG'
      );
    case 'APPOINTMENT_NOTE_VISIBILITY_INVALID':
      return badRequest(
        res,
        'Note visibility must be PRIVATE_PROVIDER or PROVIDER_ORG.',
        'APPOINTMENT_NOTE_VISIBILITY_INVALID'
      );
    case 'APPOINTMENT_OUTCOME_SUMMARY_REQUIRED':
      return badRequest(
        res,
        'Outcome summary is required.',
        'APPOINTMENT_OUTCOME_SUMMARY_REQUIRED'
      );
    case 'APPOINTMENT_OUTCOME_SUMMARY_REQUIRED_TOO_LONG':
      return badRequest(
        res,
        'Outcome summary is too long.',
        'APPOINTMENT_OUTCOME_SUMMARY_TOO_LONG'
      );
    case 'APPOINTMENT_OUTCOME_RECOMMENDATION_INVALID':
      return badRequest(
        res,
        'Outcome recommendation must be a string.',
        'APPOINTMENT_OUTCOME_RECOMMENDATION_INVALID'
      );
    case 'APPOINTMENT_OUTCOME_RECOMMENDATION_INVALID_TOO_LONG':
      return badRequest(
        res,
        'Outcome recommendation is too long.',
        'APPOINTMENT_OUTCOME_RECOMMENDATION_TOO_LONG'
      );
    case 'APPOINTMENT_OUTCOME_VISIBILITY_INVALID':
      return badRequest(
        res,
        'Outcome visibility must be PRIVATE_PROVIDER, PROVIDER_ORG, or MEMBER_SUMMARY.',
        'APPOINTMENT_OUTCOME_VISIBILITY_INVALID'
      );
    case 'APPOINTMENT_NOT_COMPLETED':
      return conflict(
        res,
        'Notes and outcomes can be added only after the appointment is completed.',
        'APPOINTMENT_NOT_COMPLETED'
      );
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

export async function completeCurrentTherapistAppointmentHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const appointment = await completeCurrentTherapistAppointment(
      ctx.orgId,
      ctx.membershipId,
      ctx.userId,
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

    logDetailedError('COMPLETE APPOINTMENT ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentTherapistAppointmentNotesHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const notes = await listCurrentTherapistAppointmentNotes(
      ctx.orgId,
      ctx.membershipId,
      appointmentId
    );

    return res.json({
      ok: true,
      notes,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST THERAPIST APPOINTMENT NOTES ERROR:', err);
    return internalServerError(res);
  }
}

export async function createCurrentTherapistAppointmentNoteHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);
    const input = parseAppointmentNoteInput(req.body);

    const note = await createTherapistAppointmentNote({
      providerOrgId: ctx.orgId,
      therapistMembershipId: ctx.membershipId,
      authorUserId: ctx.userId,
      appointmentId,
      visibility: input.visibility,
      content: input.content,
    });

    return res.status(201).json({
      ok: true,
      note,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('CREATE THERAPIST APPOINTMENT NOTE ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentProviderOrgAppointmentNotesHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const notes = await listCurrentProviderOrgAppointmentNotes(
      ctx.orgId,
      appointmentId
    );

    return res.json({
      ok: true,
      notes,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST PROVIDER APPOINTMENT NOTES ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentTherapistAppointmentOutcomesHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const outcomes = await listCurrentTherapistAppointmentOutcomes(
      ctx.orgId,
      ctx.membershipId,
      appointmentId
    );

    return res.json({
      ok: true,
      outcomes,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST THERAPIST APPOINTMENT OUTCOMES ERROR:', err);
    return internalServerError(res);
  }
}

export async function createCurrentTherapistAppointmentOutcomeHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);
    const input = parseAppointmentOutcomeInput(req.body);

    const outcome = await createTherapistAppointmentOutcome({
      providerOrgId: ctx.orgId,
      therapistMembershipId: ctx.membershipId,
      authorUserId: ctx.userId,
      appointmentId,
      visibility: input.visibility,
      summary: input.summary,
      recommendation: input.recommendation,
    });

    return res.status(201).json({
      ok: true,
      outcome,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('CREATE THERAPIST APPOINTMENT OUTCOME ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentProviderOrgAppointmentOutcomesHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const outcomes = await listCurrentProviderOrgAppointmentOutcomes(
      ctx.orgId,
      appointmentId
    );

    return res.json({
      ok: true,
      outcomes,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST PROVIDER APPOINTMENT OUTCOMES ERROR:', err);
    return internalServerError(res);
  }
}

export async function listCurrentMemberAppointmentOutcomesHandler(
  req: Request,
  res: Response
) {
  try {
    const ctx = getActiveOrgContext(req);
    const appointmentId = parseAppointmentId(req);

    const outcomes = await listCurrentMemberAppointmentOutcomes(
      ctx.membershipId,
      appointmentId
    );

    return res.json({
      ok: true,
      outcomes,
    });
  } catch (err) {
    if (err instanceof Error) {
      const known = toKnownErrorResponse(res, err);
      if (known) {
        return known;
      }
    }

    logDetailedError('LIST MEMBER APPOINTMENT OUTCOMES ERROR:', err);
    return internalServerError(res);
  }
}