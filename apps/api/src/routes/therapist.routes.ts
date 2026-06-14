import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireEmailVerified } from '../middleware/requireEmailVerified';
import {
  requireProviderTherapist,
  requireServiceRecipient,
} from '../middleware/contextGuards';
import {
  createCurrentTherapistProfileHandler,
  getCurrentTherapistProfileHandler,
  listDiscoverableTherapistsHandler,
  listTherapistSuggestionsHandler,
  updateCurrentTherapistProfileHandler,
} from '../controllers/therapist.controller';
import {
  createCurrentTherapistAvailabilityHandler,
  deleteCurrentTherapistAvailabilityHandler,
  listCurrentTherapistAvailabilityHandler,
  updateCurrentTherapistAvailabilityHandler,
} from '../controllers/availability.controller';
import {
  createCurrentTherapistAvailabilityRuleHandler,
  deleteCurrentTherapistAvailabilityRuleHandler,
  listCurrentTherapistAvailabilityRulesHandler,
  updateCurrentTherapistAvailabilityRuleHandler,
  upsertCurrentTherapistAvailabilityRuleExceptionHandler,
} from '../controllers/availabilityRule.controller';

export const therapistRouter = Router();

therapistRouter.get(
  '/suggestions',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  listTherapistSuggestionsHandler
);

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
  requireEmailVerified,
  createCurrentTherapistProfileHandler
);

therapistRouter.patch(
  '/me',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  updateCurrentTherapistProfileHandler
);

therapistRouter.get(
  '/me/availability-rules',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  listCurrentTherapistAvailabilityRulesHandler
);

therapistRouter.post(
  '/me/availability-rules',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  createCurrentTherapistAvailabilityRuleHandler
);

therapistRouter.patch(
  '/me/availability-rules/:ruleId',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  updateCurrentTherapistAvailabilityRuleHandler
);

therapistRouter.delete(
  '/me/availability-rules/:ruleId',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  deleteCurrentTherapistAvailabilityRuleHandler
);

therapistRouter.put(
  '/me/availability-rules/:ruleId/exceptions',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  upsertCurrentTherapistAvailabilityRuleExceptionHandler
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
  requireEmailVerified,
  createCurrentTherapistAvailabilityHandler
);

therapistRouter.patch(
  '/me/availability/:slotId',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  updateCurrentTherapistAvailabilityHandler
);

therapistRouter.delete(
  '/me/availability/:slotId',
  requireAuth,
  requireOrg,
  requireProviderTherapist,
  requireEmailVerified,
  deleteCurrentTherapistAvailabilityHandler
);