import type { Request, Response, NextFunction } from 'express';
import { logInfo, logWarn } from '../lib/logger';
import { recordRequestMetric } from '../lib/requestMetrics';

function resolveRouteLabel(req: Request) {
  const routePath = req.route?.path;
  const baseUrl = req.baseUrl || '';

  if (typeof routePath === 'string') {
    return `${baseUrl}${routePath}` || req.path;
  }

  return req.originalUrl.split('?')[0] || req.path;
}

export function requestTiming(req: Request, res: Response, next: NextFunction) {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const route = resolveRouteLabel(req);
    const roundedDurationMs = Number(durationMs.toFixed(2));
    const activeContext = req.session?.activeContext ?? null;

    recordRequestMetric({
      method: req.method,
      route,
      statusCode: res.statusCode,
      durationMs: roundedDurationMs,
    });

    const payload = {
      method: req.method,
      route,
      statusCode: res.statusCode,
      durationMs: roundedDurationMs,
      userId: req.session?.user?.id ?? null,
      orgId: activeContext?.orgId ?? null,
      contextKind: activeContext?.kind ?? null,
      roles: activeContext?.roles ?? [],
    };

    if (res.statusCode >= 500) {
      logWarn('http.request.failed', payload);
      return;
    }

    logInfo('http.request.completed', payload);
  });

  next();
}