'use client';

import { useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import type {
  AuditLogEntry,
  AuditLogsResponse,
  ServiceSummary,
  ServiceSummaryResponse,
} from '@/types/audit';

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;

  const kb = value / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;

  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;

  return `${(mb / 1024).toFixed(1)} GB`;
}

function formatUptime(seconds: number) {
  if (seconds < 60) return `${Math.round(seconds)}s`;

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);

  if (minutes < 60) return `${minutes}m ${remainingSeconds}s`;

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return `${hours}h ${remainingMinutes}m`;
}

function getAuditLabel(action: AuditLogEntry['action']) {
  return action
    .split('.')
    .map((part) => part.replace(/_/g, ' '))
    .join(' ');
}

function MetadataBlock({ metadata }: { metadata: Record<string, unknown> }) {
  const hasMetadata = Object.keys(metadata ?? {}).length > 0;

  if (!hasMetadata) {
    return <span className="text-[#9A8C7D]">No metadata</span>;
  }

  return (
    <pre className="mt-2 max-h-44 overflow-auto rounded-xl bg-[#2F2923] p-3 text-xs leading-relaxed text-[#FFFDF9]">
      {JSON.stringify(metadata, null, 2)}
    </pre>
  );
}

export default function AuditLogsPage() {
  const [summary, setSummary] = useState<ServiceSummary | null>(null);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const routeMetrics = useMemo(
    () => summary?.requests.routes.slice(0, 10) ?? [],
    [summary]
  );

  async function loadAuditData() {
    setLoading(true);
    setError(null);

    try {
      const [summaryResponse, logsResponse] = await Promise.all([
        apiFetch<ServiceSummaryResponse>('/internal/summary'),
        apiFetch<AuditLogsResponse>('/audit-logs?limit=50'),
      ]);

      setSummary(summaryResponse.summary);
      setLogs(logsResponse.logs);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load audit data.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAuditData();
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#A36A4F]">
              Internal visibility
            </p>
            <h1 className="mt-2 text-3xl font-semibold text-[#4A4036]">
              Audit logs
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6B5F53]">
              Review recent organization activity and basic API health signals.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadAuditData()}
            className="rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3B332C]"
          >
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 text-sm text-[#6B5F53] shadow-sm">
          Loading audit data...
        </div>
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-4">
            <div className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#9A8C7D]">
                Service
              </p>
              <p className="mt-2 text-2xl font-semibold text-[#4A4036]">
                {summary?.status ?? 'unknown'}
              </p>
            </div>

            <div className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#9A8C7D]">
                Uptime
              </p>
              <p className="mt-2 text-2xl font-semibold text-[#4A4036]">
                {summary ? formatUptime(summary.uptimeSec) : '-'}
              </p>
            </div>

            <div className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#9A8C7D]">
                Requests
              </p>
              <p className="mt-2 text-2xl font-semibold text-[#4A4036]">
                {summary?.requests.total ?? 0}
              </p>
            </div>

            <div className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#9A8C7D]">
                Heap used
              </p>
              <p className="mt-2 text-2xl font-semibold text-[#4A4036]">
                {summary ? formatBytes(summary.memory.heapUsed) : '-'}
              </p>
            </div>
          </section>

          <section className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#4A4036]">
                  Route timing
                </h2>
                <p className="mt-1 text-sm text-[#6B5F53]">
                  Recent in-memory request timing summary from this API instance.
                </p>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-[#E5DDD2] text-xs uppercase tracking-[0.14em] text-[#9A8C7D]">
                  <tr>
                    <th className="py-3 pr-4">Method</th>
                    <th className="py-3 pr-4">Route</th>
                    <th className="py-3 pr-4">Count</th>
                    <th className="py-3 pr-4">Avg</th>
                    <th className="py-3 pr-4">Max</th>
                    <th className="py-3 pr-4">Last status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE7DC]">
                  {routeMetrics.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-5 text-[#6B5F53]">
                        No route metrics yet.
                      </td>
                    </tr>
                  ) : (
                    routeMetrics.map((metric) => (
                      <tr key={`${metric.method}-${metric.route}`}>
                        <td className="py-3 pr-4 font-medium text-[#4A4036]">
                          {metric.method}
                        </td>
                        <td className="py-3 pr-4 text-[#6B5F53]">
                          {metric.route}
                        </td>
                        <td className="py-3 pr-4 text-[#6B5F53]">
                          {metric.count}
                        </td>
                        <td className="py-3 pr-4 text-[#6B5F53]">
                          {metric.averageDurationMs}ms
                        </td>
                        <td className="py-3 pr-4 text-[#6B5F53]">
                          {metric.maxDurationMs}ms
                        </td>
                        <td className="py-3 pr-4 text-[#6B5F53]">
                          {metric.lastStatusCode}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
            <div>
              <h2 className="text-xl font-semibold text-[#4A4036]">
                Recent audit events
              </h2>
              <p className="mt-1 text-sm text-[#6B5F53]">
                Critical organization actions recorded by the backend.
              </p>
            </div>

            <div className="mt-5 space-y-4">
              {logs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D8CDBF] p-5 text-sm text-[#6B5F53]">
                  No audit events yet.
                </div>
              ) : (
                logs.map((log) => (
                  <article
                    key={log.id}
                    className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold capitalize text-[#4A4036]">
                          {getAuditLabel(log.action)}
                        </p>
                        <p className="mt-1 text-xs text-[#7B6F63]">
                          {log.targetType} · {log.targetId}
                        </p>
                      </div>

                      <p className="text-xs text-[#9A8C7D]">
                        {formatDateTime(log.createdAt)}
                      </p>
                    </div>

                    <div className="mt-3 grid gap-2 text-xs text-[#6B5F53] sm:grid-cols-2">
                      <p>
                        <span className="font-medium text-[#4A4036]">
                          Actor user:
                        </span>{' '}
                        {log.actorUserId ?? 'System / unavailable'}
                      </p>
                      <p>
                        <span className="font-medium text-[#4A4036]">
                          Actor membership:
                        </span>{' '}
                        {log.actorMembershipId ?? 'Unavailable'}
                      </p>
                    </div>

                    <MetadataBlock metadata={log.metadata} />
                  </article>
                ))
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}