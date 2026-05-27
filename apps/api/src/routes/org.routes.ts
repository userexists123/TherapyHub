import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireEmailVerified } from '../middleware/requireEmailVerified';
import { requireManagedOrganizationAdmin } from '../middleware/contextGuards';
import { getCurrentOrg, updateOrgSettings } from '../controllers/org.controller';

export const orgRouter = Router();

orgRouter.get('/me', requireAuth, requireOrg, getCurrentOrg);

orgRouter.patch(
  '/settings',
  requireAuth,
  requireOrg,
  requireManagedOrganizationAdmin,
  requireEmailVerified,
  updateOrgSettings
);