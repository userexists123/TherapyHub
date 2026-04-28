import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireRole } from '../middleware/rbac';
import {
  bookingCancellationIpLimiter,
  bookingCancellationMemberLimiter,
  bookingRequestIpLimiter,
  bookingRequestMemberLimiter,
} from '../middleware/bookingRateLimits';
import {
  cancelCurrentMemberAppointmentHandler,
  confirmCurrentTherapistAppointmentHandler,
  declineCurrentTherapistAppointmentHandler,
  listCurrentMemberAppointmentsHandler,
  listCurrentTherapistAppointmentsHandler,
  listCurrentTherapistPendingRequestsHandler,
  requestAppointmentHandler,
} from '../controllers/appointment.controller';

export const appointmentRouter = Router();

appointmentRouter.post(
  '/request',
  bookingRequestIpLimiter,
  requireAuth,
  requireOrg,
  requireRole('Member'),
  bookingRequestMemberLimiter,
  requestAppointmentHandler
);

appointmentRouter.get(
  '/me',
  requireAuth,
  requireOrg,
  requireRole('Member'),
  listCurrentMemberAppointmentsHandler
);

appointmentRouter.get(
  '/me/schedule',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  listCurrentTherapistAppointmentsHandler
);

appointmentRouter.get(
  '/me/requests',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  listCurrentTherapistPendingRequestsHandler
);

appointmentRouter.post(
  '/:appointmentId/confirm',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  confirmCurrentTherapistAppointmentHandler
);

appointmentRouter.post(
  '/:appointmentId/decline',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  declineCurrentTherapistAppointmentHandler
);

appointmentRouter.post(
  '/:appointmentId/cancel',
  bookingCancellationIpLimiter,
  requireAuth,
  requireOrg,
  requireRole('Member'),
  bookingCancellationMemberLimiter,
  cancelCurrentMemberAppointmentHandler
);