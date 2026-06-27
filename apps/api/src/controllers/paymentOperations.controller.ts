import type { Request, Response } from 'express';
import { forbidden, internalServerError } from '../utils/authResponses';
import { getActiveOrgContext } from '../utils/orgContext';
import { getProviderCentralPaymentOpsSummary } from '../services/paymentOperations.service';

function handlePaymentOpsError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : 'UNKNOWN_ERROR';

  switch (message) {
    case 'ACTIVE_ORG_CONTEXT_REQUIRED':
      return forbidden(
        res,
        [],
        'Active organization context is required.',
        'ACTIVE_ORG_CONTEXT_REQUIRED'
      );

    case 'PROVIDER_PAYMENT_OPS_CONTEXT_REQUIRED':
      return forbidden(
        res,
        [],
        'Provider organization admin context is required to view payment operations.',
        'PROVIDER_PAYMENT_OPS_CONTEXT_REQUIRED'
      );

    default:
      console.error('PAYMENT_OPS_CONTROLLER_ERROR:', err);

      return internalServerError(
        res,
        'Unable to load payment operations summary.',
        'PAYMENT_OPS_SUMMARY_LOAD_FAILED'
      );
  }
}

export async function getProviderPaymentOpsSummaryHandler(
  req: Request,
  res: Response
) {
  try {
    const activeContext = getActiveOrgContext(req);

    const result = await getProviderCentralPaymentOpsSummary({
      activeContext,
    });

    return res.status(200).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return handlePaymentOpsError(res, err);
  }
}