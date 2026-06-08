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
  cancelCurrentMemberAppointment,
  confirmCurrentTherapistAppointment,
  declineCurrentTherapistAppointment,
  listCurrentMemberAppointments,
  listCurrentTherapistAppointments,
  listCurrentTherapistPendingRequests,
  requestAppointment,
  listCurrentProviderOrgAppointments,
  listCurrentProviderOrgClients,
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