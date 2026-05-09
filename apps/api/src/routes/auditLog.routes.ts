import { Router } from 'express';
import { listAuditLogsController } from '../controllers/auditLog.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireManagedOrganizationAdmin } from '../middleware/contextGuards';

export const auditLogRouter = Router();

auditLogRouter.use(requireAuth);
auditLogRouter.use(requireOrg);
auditLogRouter.use(requireManagedOrganizationAdmin);

auditLogRouter.get('/', listAuditLogsController);