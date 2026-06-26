import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireEmailVerified } from '../middleware/requireEmailVerified';
import {
  requireProviderAdmin,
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
  acceptCurrentMemberAppointmentRescheduleHandler,
  acceptCurrentTherapistAppointmentRescheduleHandler,
  cancelCurrentMemberAppointmentHandler,
  cancelCurrentMemberAppointmentRescheduleHandler,
  cancelCurrentTherapistAppointmentRescheduleHandler,
  completeCurrentTherapistAppointmentHandler,
  confirmCurrentTherapistAppointmentHandler,
  createCurrentTherapistAppointmentNoteHandler,
  createCurrentTherapistAppointmentOutcomeHandler,
  declineCurrentMemberAppointmentRescheduleHandler,
  declineCurrentTherapistAppointmentHandler,
  declineCurrentTherapistAppointmentRescheduleHandler,
  listCurrentMemberAppointmentRescheduleRequestsHandler,
  listCurrentMemberAppointmentsHandler,
  listCurrentMemberAppointmentOutcomesHandler,
  listCurrentProviderOrgAppointmentNotesHandler,
  listCurrentProviderOrgAppointmentOutcomesHandler,
  listCurrentProviderOrgAppointmentsHandler,
  listCurrentProviderOrgClientsHandler,
  listCurrentTherapistAppointmentNotesHandler,
  listCurrentTherapistAppointmentOutcomesHandler,
  listCurrentTherapistAppointmentRescheduleRequestsHandler,
  listCurrentTherapistAppointmentsHandler,
  listCurrentTherapistPendingRequestsHandler,
  requestAppointmentHandler,
  requestCurrentMemberAppointmentRescheduleHandler,
  requestCurrentTherapistAppointmentRescheduleHandler,
} from '../controllers/appointment.controller';

export const appointmentRouter = Router();

appointmentRouter.post(
  '/',
  bookingRequestIpLimiter,
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  bookingRequestMemberLimiter,
  requestAppointmentHandler
);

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

appointmentRouter.get(
  '/provider/schedule',
  requireAuth,
  requireOrg,
  requireProviderAdmin,
  listCurrentProviderOrgAppointmentsHandler
);

appointmentRouter.get(
  '/provider/clients',
  requireAuth,
  requireOrg,
  requireProviderAdmin,
  listCurrentProviderOrgClientsHandler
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

appointmentRouter.get(
  '/:appointmentId/reschedule/requests',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  listCurrentMemberAppointmentRescheduleRequestsHandler
);

appointmentRouter.get(
  '/:appointmentId/reschedule/therapist/requests',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  listCurrentTherapistAppointmentRescheduleRequestsHandler
);

appointmentRouter.post(
  '/:appointmentId/reschedule/request',
  bookingRequestIpLimiter,
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  requireEmailVerified,
  bookingRequestMemberLimiter,
  requestCurrentMemberAppointmentRescheduleHandler
);

appointmentRouter.post(
  '/:appointmentId/reschedule/therapist/request',
  bookingRequestIpLimiter,
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  requestCurrentTherapistAppointmentRescheduleHandler
);

appointmentRouter.post(
  '/:appointmentId/reschedule/:requestId/accept',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  requireEmailVerified,
  acceptCurrentMemberAppointmentRescheduleHandler
);

appointmentRouter.post(
  '/:appointmentId/reschedule/:requestId/decline',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  requireEmailVerified,
  declineCurrentMemberAppointmentRescheduleHandler
);

appointmentRouter.post(
  '/:appointmentId/reschedule/:requestId/cancel',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  requireEmailVerified,
  cancelCurrentMemberAppointmentRescheduleHandler
);

appointmentRouter.post(
  '/:appointmentId/reschedule/:requestId/therapist/accept',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  acceptCurrentTherapistAppointmentRescheduleHandler
);

appointmentRouter.post(
  '/:appointmentId/reschedule/:requestId/therapist/decline',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  declineCurrentTherapistAppointmentRescheduleHandler
);

appointmentRouter.post(
  '/:appointmentId/reschedule/:requestId/therapist/cancel',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  cancelCurrentTherapistAppointmentRescheduleHandler
);

appointmentRouter.post(
  '/:appointmentId/complete',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  completeCurrentTherapistAppointmentHandler
);

appointmentRouter.get(
  '/:appointmentId/notes/therapist',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  listCurrentTherapistAppointmentNotesHandler
);

appointmentRouter.post(
  '/:appointmentId/notes/therapist',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  createCurrentTherapistAppointmentNoteHandler
);

appointmentRouter.get(
  '/:appointmentId/notes/provider',
  requireAuth,
  requireOrg,
  requireProviderAdmin,
  listCurrentProviderOrgAppointmentNotesHandler
);

appointmentRouter.get(
  '/:appointmentId/outcomes/therapist',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  listCurrentTherapistAppointmentOutcomesHandler
);

appointmentRouter.post(
  '/:appointmentId/outcomes/therapist',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  createCurrentTherapistAppointmentOutcomeHandler
);

appointmentRouter.get(
  '/:appointmentId/outcomes/provider',
  requireAuth,
  requireOrg,
  requireProviderAdmin,
  listCurrentProviderOrgAppointmentOutcomesHandler
);

appointmentRouter.get(
  '/:appointmentId/outcomes/me',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  listCurrentMemberAppointmentOutcomesHandler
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