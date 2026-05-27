import { Router } from 'express';
import {
  acceptInviteHandler,
  createOrgInviteHandler,
  getInvitePreviewHandler,
} from '../controllers/orgInvite.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireEmailVerified } from '../middleware/requireEmailVerified';
import { requireInviteManagingAdmin } from '../middleware/contextGuards';

export const inviteRouter = Router();

inviteRouter.get('/:token', getInvitePreviewHandler);
inviteRouter.post('/accept', acceptInviteHandler);

inviteRouter.post(
  '/',
  requireAuth,
  requireOrg,
  requireInviteManagingAdmin,
  requireEmailVerified,
  createOrgInviteHandler
);