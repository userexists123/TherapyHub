import { Router } from 'express';
import {
  acceptInviteHandler,
  createOrgInviteHandler,
  getInvitePreviewHandler,
} from '../controllers/orgInvite.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireAnyRole } from '../middleware/rbac';

export const inviteRouter = Router();

inviteRouter.get('/:token', getInvitePreviewHandler);
inviteRouter.post('/accept', acceptInviteHandler);

inviteRouter.post(
  '/',
  requireAuth,
  requireOrg,
  requireAnyRole('OrgAdmin'),
  createOrgInviteHandler
);