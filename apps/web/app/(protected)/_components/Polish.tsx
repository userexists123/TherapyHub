'use client';

import type { ReactNode } from 'react';

type NoticeTone = 'error' | 'success' | 'info' | 'warning';

const noticeClasses: Record<NoticeTone, string> = {
  error: 'border-[#E8CFCF] bg-[#FBECEC] text-[#9B4B4B]',
  success: 'border-[#CFE6D1] bg-[#EDF7ED] text-[#35643A]',
  info: 'border-[#D8E4EA] bg-[#F2F7FA] text-[#385A69]',
  warning: 'border-[#E8D5B5] bg-[#FFF7E8] text-[#8B5A16]',
};

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          {eyebrow ? (
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A36A4F]">
              {eyebrow}
            </p>
          ) : null}

          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#4A4036] sm:text-3xl">
            {title}
          </h1>

          {description ? (
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6B5F53]">
              {description}
            </p>
          ) : null}
        </div>

        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </section>
  );
}

export function SectionCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

export function Notice({
  tone,
  children,
}: {
  tone: NoticeTone;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-2xl border px-4 py-3 text-sm shadow-sm ${noticeClasses[tone]}`}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 text-center shadow-sm">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F6F1E8] text-lg">
        —
      </div>
      <h2 className="mt-4 text-lg font-semibold text-[#4A4036]">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#7B6F63]">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </section>
  );
}

export function Spinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-[#6B5F53]">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#D6C3AE] border-t-[#8B6B55]" />
      {label}
    </span>
  );
}

export function LoadingPanel({ label = 'Loading...' }: { label?: string }) {
  return (
    <section className="rounded-3xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
      <Spinner label={label} />
      <div className="mt-5 space-y-3">
        <div className="h-3 w-2/3 animate-pulse rounded-full bg-[#EFE7DC]" />
        <div className="h-3 w-1/2 animate-pulse rounded-full bg-[#EFE7DC]" />
        <div className="h-3 w-5/6 animate-pulse rounded-full bg-[#EFE7DC]" />
      </div>
    </section>
  );
}

export function Toast({
  tone,
  message,
  onDismiss,
}: {
  tone: NoticeTone;
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div className="fixed inset-x-4 top-4 z-50 mx-auto max-w-xl sm:inset-x-auto sm:right-6 sm:top-6 sm:w-[26rem]">
      <div
        role={tone === 'error' ? 'alert' : 'status'}
        className={`flex items-start justify-between gap-4 rounded-2xl border px-4 py-3 text-sm shadow-lg ${noticeClasses[tone]}`}
      >
        <p className="leading-6">{message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg px-2 py-1 text-xs font-semibold transition hover:bg-white/60"
          aria-label="Dismiss message"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

export function FieldError({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-xs text-[#9B4B4B]">{children}</p>;
}