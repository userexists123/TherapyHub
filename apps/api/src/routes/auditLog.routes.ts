import { Router } from 'express';
import { listAuditLogsController } from '../controllers/auditLog.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireRole } from '../middleware/rbac';

export const auditLogRouter = Router();

auditLogRouter.use(requireAuth);
auditLogRouter.use(requireOrg);
auditLogRouter.use(requireRole('OrgAdmin'));

auditLogRouter.get('/', listAuditLogsController);