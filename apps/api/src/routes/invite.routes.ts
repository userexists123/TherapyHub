import { Router } from 'express';
import {
  acceptExistingAccountInviteHandler,
  acceptInviteHandler,
  createOrgInviteHandler,
  getInvitePreviewHandler,
  listOrgInvitesHandler,
  resendOrgInviteHandler,
  revokeOrgInviteHandler,
} from '../controllers/orgInvite.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireEmailVerified } from '../middleware/requireEmailVerified';
import { requireInviteManagingAdmin } from '../middleware/contextGuards';

export const inviteRouter = Router();

inviteRouter.post('/accept', acceptInviteHandler);

inviteRouter.post(
  '/accept-existing',
  requireAuth,
  acceptExistingAccountInviteHandler
);

inviteRouter.get(
  '/',
  requireAuth,
  requireOrg,
  requireInviteManagingAdmin,
  listOrgInvitesHandler
);

inviteRouter.post(
  '/',
  requireAuth,
  requireOrg,
  requireInviteManagingAdmin,
  requireEmailVerified,
  createOrgInviteHandler
);

inviteRouter.post(
  '/:inviteId/resend',
  requireAuth,
  requireOrg,
  requireInviteManagingAdmin,
  requireEmailVerified,
  resendOrgInviteHandler
);

inviteRouter.post(
  '/:inviteId/revoke',
  requireAuth,
  requireOrg,
  requireInviteManagingAdmin,
  requireEmailVerified,
  revokeOrgInviteHandler
);

inviteRouter.get('/:token', getInvitePreviewHandler);