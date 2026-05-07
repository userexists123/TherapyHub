import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireAnyRole } from '../middleware/rbac';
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

therapistRouter.get('/', requireAuth, requireOrg, listDiscoverableTherapistsHandler);

therapistRouter.get(
  '/me',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  getCurrentTherapistProfileHandler
);

therapistRouter.post(
  '/me',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  createCurrentTherapistProfileHandler
);

therapistRouter.patch(
  '/me',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  updateCurrentTherapistProfileHandler
);

therapistRouter.get(
  '/me/availability',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  listCurrentTherapistAvailabilityHandler
);

therapistRouter.post(
  '/me/availability',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  createCurrentTherapistAvailabilityHandler
);

therapistRouter.patch(
  '/me/availability/:slotId',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  updateCurrentTherapistAvailabilityHandler
);

therapistRouter.delete(
  '/me/availability/:slotId',
  requireAuth,
  requireOrg,
  requireAnyRole('Therapist'),
  deleteCurrentTherapistAvailabilityHandler
);