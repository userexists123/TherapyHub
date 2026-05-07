import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireAnyRole } from '../middleware/rbac';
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
  requireAnyRole('Member'),
  bookingRequestMemberLimiter,
  requestAppointmentHandler
);

appointmentRouter.get(
  '/me',
  requireAuth,
  requireOrg,
  requireAnyRole('Member'),
  listCurrentMemberAppointmentsHandler
);

appointmentRouter.get(
  '/me/schedule',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  listCurrentTherapistAppointmentsHandler
);

appointmentRouter.get(
  '/me/requests',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  listCurrentTherapistPendingRequestsHandler
);

appointmentRouter.post(
  '/:appointmentId/confirm',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  confirmCurrentTherapistAppointmentHandler
);

appointmentRouter.post(
  '/:appointmentId/decline',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  declineCurrentTherapistAppointmentHandler
);

appointmentRouter.post(
  '/:appointmentId/cancel',
  bookingCancellationIpLimiter,
  requireAuth,
  requireOrg,
  requireAnyRole('Member'),
  bookingCancellationMemberLimiter,
  cancelCurrentMemberAppointmentHandler
);