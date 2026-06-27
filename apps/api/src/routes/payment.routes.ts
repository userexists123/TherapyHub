import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { requireOrg } from '../middleware/requireOrg';
import { requireEmailVerified } from '../middleware/requireEmailVerified';
import { requireServiceRecipient } from '../middleware/contextGuards';
import {
  createSelfPayCheckoutHandler,
  getSelfPayPaymentStatusHandler,
} from '../controllers/payment.controller';
import {
  exportProviderPaymentLedgerCsvHandler,
  listProviderPaymentLedgerHandler,
} from '../controllers/paymentLedger.controller';
import { getProviderPaymentOpsSummaryHandler } from '../controllers/paymentOperations.controller';

export const paymentRouter = Router();

paymentRouter.get(
  '/provider/ops-summary',
  requireAuth,
  requireOrg,
  requireEmailVerified,
  getProviderPaymentOpsSummaryHandler
);

paymentRouter.get(
  '/provider/ledger/export.csv',
  requireAuth,
  requireOrg,
  requireEmailVerified,
  exportProviderPaymentLedgerCsvHandler
);

paymentRouter.get(
  '/provider/ledger',
  requireAuth,
  requireOrg,
  requireEmailVerified,
  listProviderPaymentLedgerHandler
);

paymentRouter.get(
  '/appointments/:appointmentId/status',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  requireEmailVerified,
  getSelfPayPaymentStatusHandler
);

paymentRouter.post(
  '/appointments/:appointmentId/checkout',
  requireAuth,
  requireOrg,
  requireServiceRecipient,
  requireEmailVerified,
  createSelfPayCheckoutHandler
);