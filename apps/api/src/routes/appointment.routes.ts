import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireRole } from '../middleware/rbac';
import {
  cancelCurrentMemberAppointmentHandler,
  confirmCurrentTherapistAppointmentHandler,
  declineCurrentTherapistAppointmentHandler,
  listCurrentMemberAppointmentsHandler,
  listCurrentTherapistPendingRequestsHandler,
  requestAppointmentHandler,
} from '../controllers/appointment.controller';

export const appointmentRouter = Router();

appointmentRouter.post(
  '/request',
  requireAuth,
  requireOrg,
  requireRole('Member'),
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
  requireAuth,
  requireOrg,
  requireRole('Member'),
  cancelCurrentMemberAppointmentHandler
);