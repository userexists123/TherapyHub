import { fetchCsrfToken, getCsrfToken } from './csrf';
import type { ApiErrorPayload } from '@/types/auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  data: ApiErrorPayload;

  constructor(
    status: number,
    message: string,
    data: ApiErrorPayload = {},
    code?: string,
    details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.data = data;
  }
}

type ApiFetchOptions = RequestInit & {
  skipAuthExpiredEvent?: boolean;
};

function shouldAttachCsrf(method?: string) {
  const normalized = (method ?? 'GET').toUpperCase();
  return !['GET', 'HEAD', 'OPTIONS'].includes(normalized);
}

function emitAuthExpired() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('auth:expired'));
  }
}

async function parseJsonSafe(res: Response) {
  return res.json().catch(() => ({}));
}

function getErrorShape(data: ApiErrorPayload) {
  const nestedCode = data.error?.code;
  const nestedMessage = data.error?.message;
  const nestedDetails = data.error?.details;

  return {
    code: nestedCode ?? data.code,
    message:
      nestedMessage ??
      data.message ??
      `Request failed with status`,
    details: nestedDetails ?? data.details,
  };
}

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers ?? {});

  if (shouldAttachCsrf(method)) {
    const token = getCsrfToken() ?? (await fetchCsrfToken());
    headers.set('x-csrf-token', token);
  }

  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  const data = (await parseJsonSafe(res)) as ApiErrorPayload | T;

  if (!res.ok) {
    const errorData = data as ApiErrorPayload;
    const { code, message, details } = getErrorShape(errorData);
    const finalMessage =
      message && message !== 'Request failed with status'
        ? message
        : `Request failed with status ${res.status}`;

    if (res.status === 401 && !options.skipAuthExpiredEvent) {
      emitAuthExpired();
    }

    throw new ApiError(res.status, finalMessage, errorData, code, details);
  }

  return data as T;
}