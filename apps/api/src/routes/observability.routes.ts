import { Router } from 'express';
import { getServiceSummaryController } from '../controllers/observability.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requirePlatformAdmin } from '../middleware/requirePlatformAdmin';

export const observabilityRouter = Router();

observabilityRouter.use(requireAuth);
observabilityRouter.use(requirePlatformAdmin);

observabilityRouter.get('/summary', getServiceSummaryController);