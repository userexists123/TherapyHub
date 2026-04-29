import type { Request, Response } from 'express';
import { getServiceSummary } from '../lib/requestMetrics';

export function getServiceSummaryController(_req: Request, res: Response) {
  res.json({
    ok: true,
    summary: getServiceSummary(),
  });
}