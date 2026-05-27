import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireEmailVerified } from '../middleware/requireEmailVerified';
import {
  requireProviderTherapist,
  requireServiceRecipient,
} from '../middleware/contextGuards';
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
  requireServiceRecipient,
  bookingRequestMemberLimiter,
  requestAppointmentHandler
);

appointmentRouter.get(
  '/me',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  listCurrentMemberAppointmentsHandler
);

appointmentRouter.get(
  '/me/schedule',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  listCurrentTherapistAppointmentsHandler
);

appointmentRouter.get(
  '/me/requests',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  listCurrentTherapistPendingRequestsHandler
);

appointmentRouter.post(
  '/:appointmentId/confirm',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  confirmCurrentTherapistAppointmentHandler
);

appointmentRouter.post(
  '/:appointmentId/decline',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  declineCurrentTherapistAppointmentHandler
);

appointmentRouter.post(
  '/:appointmentId/cancel',
  bookingCancellationIpLimiter,
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  bookingCancellationMemberLimiter,
  cancelCurrentMemberAppointmentHandler
);