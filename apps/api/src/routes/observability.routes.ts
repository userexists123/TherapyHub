import { Router } from 'express';
import { getServiceSummaryController } from '../controllers/observability.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireRole } from '../middleware/rbac';

export const observabilityRouter = Router();

observabilityRouter.use(requireAuth);
observabilityRouter.use(requireOrg);
observabilityRouter.use(requireRole('OrgAdmin'));

observabilityRouter.get('/summary', getServiceSummaryController);