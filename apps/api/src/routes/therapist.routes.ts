import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import {
  requireProviderTherapist,
  requireServiceRecipient,
} from '../middleware/contextGuards';
import {
  createCurrentTherapistProfileHandler,
  getCurrentTherapistProfileHandler,
  listDiscoverableTherapistsHandler,
  updateCurrentTherapistProfileHandler,
} from '../controllers/therapist.controller';
import {
  createCurrentTherapistAvailabilityHandler,
  deleteCurrentTherapistAvailabilityHandler,
  listCurrentTherapistAvailabilityHandler,
  updateCurrentTherapistAvailabilityHandler,
} from '../controllers/availability.controller';

export const therapistRouter = Router();

therapistRouter.get(
  '/',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  listDiscoverableTherapistsHandler
);

therapistRouter.get(
  '/me',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  getCurrentTherapistProfileHandler
);

therapistRouter.post(
  '/me',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  createCurrentTherapistProfileHandler
);

therapistRouter.patch(
  '/me',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  updateCurrentTherapistProfileHandler
);

therapistRouter.get(
  '/me/availability',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  listCurrentTherapistAvailabilityHandler
);

therapistRouter.post(
  '/me/availability',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  createCurrentTherapistAvailabilityHandler
);

therapistRouter.patch(
  '/me/availability/:slotId',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  updateCurrentTherapistAvailabilityHandler
);

therapistRouter.delete(
  '/me/availability/:slotId',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  deleteCurrentTherapistAvailabilityHandler
);