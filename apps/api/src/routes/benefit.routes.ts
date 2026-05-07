import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireAnyRole } from '../middleware/rbac';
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
  requireAnyRole('Member'),
  getCurrentMemberBenefitSummaryHandler
);

benefitRouter.get(
  '/programs',
  requireAuth,
  requireOrg,
  requireAnyRole('OrgAdmin'),
  listBenefitProgramsHandler
);

benefitRouter.post(
  '/programs',
  requireAuth,
  requireOrg,
  requireAnyRole('OrgAdmin'),
  createBenefitProgramHandler
);

benefitRouter.patch(
  '/programs/:programId',
  requireAuth,
  requireOrg,
  requireAnyRole('OrgAdmin'),
  updateBenefitProgramHandler
);

benefitRouter.get(
  '/members',
  requireAuth,
  requireOrg,
  requireAnyRole('OrgAdmin'),
  listBenefitMembersHandler
);

benefitRouter.get(
  '/enrollments',
  requireAuth,
  requireOrg,
  requireAnyRole('OrgAdmin'),
  listBenefitEnrollmentsHandler
);

benefitRouter.post(
  '/enrollments',
  requireAuth,
  requireOrg,
  requireAnyRole('OrgAdmin'),
  assignBenefitEnrollmentHandler
);

benefitRouter.delete(
  '/enrollments/:enrollmentId',
  requireAuth,
  requireOrg,
  requireAnyRole('OrgAdmin'),
  unassignBenefitEnrollmentHandler
);