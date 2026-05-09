import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import {
  requireConsumerAdmin,
  requireServiceRecipient,
} from '../middleware/contextGuards';
import {
  assignBenefitEnrollmentHandler,
  createBenefitProgramHandler,
  getCurrentMemberBenefitSummaryHandler,
  listBenefitEnrollmentsHandler,
  listBenefitMembersHandler,
  listBenefitProgramsHandler,
  unassignBenefitEnrollmentHandler,
  updateBenefitProgramHandler,
} from '../controllers/benefit.controller';

export const benefitRouter = Router();

benefitRouter.get(
  '/me',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  getCurrentMemberBenefitSummaryHandler
);

benefitRouter.get(
  '/programs',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  listBenefitProgramsHandler
);

benefitRouter.post(
  '/programs',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  createBenefitProgramHandler
);

benefitRouter.patch(
  '/programs/:programId',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  updateBenefitProgramHandler
);

benefitRouter.get(
  '/members',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  listBenefitMembersHandler
);

benefitRouter.get(
  '/enrollments',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  listBenefitEnrollmentsHandler
);

benefitRouter.post(
  '/enrollments',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  assignBenefitEnrollmentHandler
);

benefitRouter.delete(
  '/enrollments/:enrollmentId',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  unassignBenefitEnrollmentHandler
);