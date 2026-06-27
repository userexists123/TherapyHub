import type { Request, Response } from 'express';
import {
  badRequest,
  forbidden,
  internalServerError,
} from '../utils/authResponses';
import { getActiveOrgContext } from '../utils/orgContext';
import {
  exportProviderCentralPaymentLedgerCsv,
  listProviderCentralPaymentLedger,
} from '../services/paymentLedger.service';

function parseOptionalInteger(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  if (Array.isArray(value)) {
    return parseOptionalInteger(value[0]);
  }

  if (typeof value !== 'string') {
    throw new Error('PAYMENT_LEDGER_QUERY_INVALID');
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed)) {
    throw new Error('PAYMENT_LEDGER_QUERY_INVALID');
  }

  return parsed;
}

function parseOptionalString(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  if (Array.isArray(value)) {
    return parseOptionalString(value[0]);
  }

  if (typeof value !== 'string') {
    throw new Error('PAYMENT_LEDGER_QUERY_INVALID');
  }

  return value.trim() || undefined;
}

function handlePaymentLedgerError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : 'UNKNOWN_ERROR';

  switch (message) {
    case 'ACTIVE_ORG_CONTEXT_REQUIRED':
      return forbidden(
        res,
        [],
        'Active organization context is required.',
        'ACTIVE_ORG_CONTEXT_REQUIRED'
      );

    case 'PROVIDER_PAYMENT_LEDGER_CONTEXT_REQUIRED':
      return forbidden(
        res,
        [],
        'Provider organization admin context is required to view payment ledger.',
        'PROVIDER_PAYMENT_LEDGER_CONTEXT_REQUIRED'
      );

    case 'PAYMENT_LEDGER_QUERY_INVALID':
    case 'PAYMENT_LEDGER_STATUS_INVALID':
    case 'PAYMENT_LEDGER_LIMIT_INVALID':
    case 'PAYMENT_LEDGER_OFFSET_INVALID':
    case 'PAYMENT_LEDGER_FROM_INVALID':
    case 'PAYMENT_LEDGER_TO_INVALID':
    case 'PAYMENT_LEDGER_DATE_RANGE_INVALID':
      return badRequest(res, 'Invalid payment ledger query.', message);

    default:
      console.error('PAYMENT_LEDGER_CONTROLLER_ERROR:', err);

      return internalServerError(
        res,
        'Unable to load payment ledger.',
        'PAYMENT_LEDGER_LOAD_FAILED'
      );
  }
}

export async function listProviderPaymentLedgerHandler(req: Request, res: Response) {
  try {
    const activeContext = getActiveOrgContext(req);

    const result = await listProviderCentralPaymentLedger({
      activeContext,
      status: parseOptionalString(req.query.status),
      from: parseOptionalString(req.query.from),
      to: parseOptionalString(req.query.to),
      limit: parseOptionalInteger(req.query.limit),
      offset: parseOptionalInteger(req.query.offset),
    });

    return res.status(200).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return handlePaymentLedgerError(res, err);
  }
}

export async function exportProviderPaymentLedgerCsvHandler(
  req: Request,
  res: Response
) {
  try {
    const activeContext = getActiveOrgContext(req);

    const result = await exportProviderCentralPaymentLedgerCsv({
      activeContext,
      status: parseOptionalString(req.query.status),
      from: parseOptionalString(req.query.from),
      to: parseOptionalString(req.query.to),
      limit: parseOptionalInteger(req.query.limit),
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.fileName}"`
    );
    res.setHeader('X-TherapyHub-Export-Row-Count', String(result.rowCount));

    return res.status(200).send(result.csv);
  } catch (err) {
    return handlePaymentLedgerError(res, err);
  }
}