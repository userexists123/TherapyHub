import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireEmailVerified } from '../middleware/requireEmailVerified';
import { requireServiceRecipient } from '../middleware/contextGuards';
import { createSelfPayCheckoutHandler } from '../controllers/payment.controller';

export const paymentRouter = Router();

paymentRouter.post(
  '/appointments/:appointmentId/checkout',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  requireEmailVerified,
  createSelfPayCheckoutHandler
);