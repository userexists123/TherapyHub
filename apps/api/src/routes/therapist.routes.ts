import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireRole } from '../middleware/rbac';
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
  requireRole('Therapist'),
  getCurrentTherapistProfileHandler
);

therapistRouter.post(
  '/me',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  createCurrentTherapistProfileHandler
);

therapistRouter.patch(
  '/me',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  updateCurrentTherapistProfileHandler
);

therapistRouter.get(
  '/me/availability',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  listCurrentTherapistAvailabilityHandler
);

therapistRouter.post(
  '/me/availability',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  createCurrentTherapistAvailabilityHandler
);

therapistRouter.patch(
  '/me/availability/:slotId',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  updateCurrentTherapistAvailabilityHandler
);

therapistRouter.delete(
  '/me/availability/:slotId',
  requireAuth,
  requireOrg,
  requireRole('Therapist'),
  deleteCurrentTherapistAvailabilityHandler
);