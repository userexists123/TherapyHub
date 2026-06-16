import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireEmailVerified } from '../middleware/requireEmailVerified';
import {
  requireConsumerAdmin,
  requireServiceRecipient,
} from '../middleware/contextGuards';
import {
  assignBenefitEnrollmentHandler,
  createBenefitProgramHandler,
  getConsumerOrgAnalyticsHandler,
  getCurrentMemberBenefitSummaryHandler,
  listBenefitEnrollmentsHandler,
  listBenefitMembersHandler,
  listBenefitProgramsHandler,
  listBenefitUsageLedgerHandler,
  selectBenefitEnrollmentHandler,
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
  '/analytics',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  getConsumerOrgAnalyticsHandler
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
  requireEmailVerified,
  createBenefitProgramHandler
);

benefitRouter.patch(
  '/programs/:programId',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  requireEmailVerified,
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
  requireEmailVerified,
  assignBenefitEnrollmentHandler
);

benefitRouter.post(
  '/enrollments/:enrollmentId/select',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  requireEmailVerified,
  selectBenefitEnrollmentHandler
);

benefitRouter.get(
  '/enrollments/:enrollmentId/ledger',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  listBenefitUsageLedgerHandler
);

benefitRouter.delete(
  '/enrollments/:enrollmentId',
  requireAuth,
  requireOrg,
  requireConsumerAdmin,
  requireEmailVerified,
  unassignBenefitEnrollmentHandler
);