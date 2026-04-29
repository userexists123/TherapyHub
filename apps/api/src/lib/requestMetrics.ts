export type RouteMetricSnapshot = {
  method: string;
  route: string;
  count: number;
  errorCount: number;
  totalDurationMs: number;
  averageDurationMs: number;
  maxDurationMs: number;
  lastStatusCode: number;
  lastDurationMs: number;
  lastSeenAt: string;
};

type RouteMetricState = Omit<RouteMetricSnapshot, 'averageDurationMs' | 'lastSeenAt'> & {
  lastSeenAt: Date;
};

const routeMetrics = new Map<string, RouteMetricState>();
const startedAt = new Date();

function keyFor(method: string, route: string) {
  return `${method.toUpperCase()} ${route}`;
}

export function recordRequestMetric(input: {
  method: string;
  route: string;
  statusCode: number;
  durationMs: number;
}) {
  const method = input.method.toUpperCase();
  const route = input.route;
  const key = keyFor(method, route);
  const current = routeMetrics.get(key);

  if (!current) {
    routeMetrics.set(key, {
      method,
      route,
      count: 1,
      errorCount: input.statusCode >= 500 ? 1 : 0,
      totalDurationMs: input.durationMs,
      maxDurationMs: input.durationMs,
      lastStatusCode: input.statusCode,
      lastDurationMs: input.durationMs,
      lastSeenAt: new Date(),
    });
    return;
  }

  current.count += 1;
  current.errorCount += input.statusCode >= 500 ? 1 : 0;
  current.totalDurationMs += input.durationMs;
  current.maxDurationMs = Math.max(current.maxDurationMs, input.durationMs);
  current.lastStatusCode = input.statusCode;
  current.lastDurationMs = input.durationMs;
  current.lastSeenAt = new Date();
}

export function getRequestMetricsSnapshot(): RouteMetricSnapshot[] {
  return Array.from(routeMetrics.values())
    .map((metric) => ({
      ...metric,
      averageDurationMs:
        metric.count === 0 ? 0 : Number((metric.totalDurationMs / metric.count).toFixed(2)),
      maxDurationMs: Number(metric.maxDurationMs.toFixed(2)),
      lastDurationMs: Number(metric.lastDurationMs.toFixed(2)),
      totalDurationMs: Number(metric.totalDurationMs.toFixed(2)),
      lastSeenAt: metric.lastSeenAt.toISOString(),
    }))
    .sort((a, b) => b.count - a.count);
}

export function getServiceSummary() {
  const metrics = getRequestMetricsSnapshot();
  const totalRequests = metrics.reduce((sum, metric) => sum + metric.count, 0);
  const totalErrors = metrics.reduce((sum, metric) => sum + metric.errorCount, 0);

  return {
    service: 'api',
    status: 'ok',
    startedAt: startedAt.toISOString(),
    uptimeSec: Number(process.uptime().toFixed(2)),
    memory: process.memoryUsage(),
    requests: {
      total: totalRequests,
      errors: totalErrors,
      routes: metrics.slice(0, 25),
    },
  };
}