import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireRole } from '../middleware/rbac';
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
  requireRole('Member'),
  getCurrentMemberBenefitSummaryHandler
);

benefitRouter.get(
  '/programs',
  requireAuth,
  requireOrg,
  requireRole('OrgAdmin'),
  listBenefitProgramsHandler
);

benefitRouter.post(
  '/programs',
  requireAuth,
  requireOrg,
  requireRole('OrgAdmin'),
  createBenefitProgramHandler
);

benefitRouter.patch(
  '/programs/:programId',
  requireAuth,
  requireOrg,
  requireRole('OrgAdmin'),
  updateBenefitProgramHandler
);

benefitRouter.get(
  '/members',
  requireAuth,
  requireOrg,
  requireRole('OrgAdmin'),
  listBenefitMembersHandler
);

benefitRouter.get(
  '/enrollments',
  requireAuth,
  requireOrg,
  requireRole('OrgAdmin'),
  listBenefitEnrollmentsHandler
);

benefitRouter.post(
  '/enrollments',
  requireAuth,
  requireOrg,
  requireRole('OrgAdmin'),
  assignBenefitEnrollmentHandler
);

benefitRouter.delete(
  '/enrollments/:enrollmentId',
  requireAuth,
  requireOrg,
  requireRole('OrgAdmin'),
  unassignBenefitEnrollmentHandler
);