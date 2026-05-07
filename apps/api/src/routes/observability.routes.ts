import { Router } from 'express';
import { getServiceSummaryController } from '../controllers/observability.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireAnyRole } from '../middleware/rbac';

export const observabilityRouter = Router();

observabilityRouter.use(requireAuth);
observabilityRouter.use(requireOrg);
observabilityRouter.use(requireAnyRole('OrgAdmin'));

observabilityRouter.get('/summary', getServiceSummaryController);