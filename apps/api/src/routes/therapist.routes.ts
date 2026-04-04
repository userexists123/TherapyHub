import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireRole } from '../middleware/rbac';
import {
  createCurrentTherapistProfileHandler,
  getCurrentTherapistProfileHandler,
  updateCurrentTherapistProfileHandler,
} from '../controllers/therapist.controller';

export const therapistRouter = Router();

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