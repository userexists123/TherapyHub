import { Router } from 'express';
import { listAuditLogsController } from '../controllers/auditLog.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireAnyRole } from '../middleware/rbac';

export const auditLogRouter = Router();

auditLogRouter.use(requireAuth);
auditLogRouter.use(requireOrg);
auditLogRouter.use(requireAnyRole('OrgAdmin'));

auditLogRouter.get('/', listAuditLogsController);