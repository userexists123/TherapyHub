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

async function parseErrorPayload(res: Response): Promise<ApiErrorPayload> {
  const contentType = res.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    return (await parseJsonSafe(res)) as ApiErrorPayload;
  }

  const text = await res.text().catch(() => '');

  return {
    message: text || `Request failed with status ${res.status}`,
  };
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

function buildApiUrl(path: string) {
  return `${API_URL}${path}`;
}

function createApiError(status: number, data: ApiErrorPayload) {
  const { code, message, details } = getErrorShape(data);
  const finalMessage =
    message && message !== 'Request failed with status'
      ? message
      : `Request failed with status ${status}`;

  return new ApiError(status, finalMessage, data, code, details);
}

async function buildHeaders(options: ApiFetchOptions) {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers ?? {});

  if (shouldAttachCsrf(method)) {
    const token = getCsrfToken() ?? (await fetchCsrfToken());
    headers.set('x-csrf-token', token);
  }

  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  return {
    method,
    headers,
  };
}

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { method, headers } = await buildHeaders(options);

  const res = await fetch(buildApiUrl(path), {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  const data = (await parseJsonSafe(res)) as ApiErrorPayload | T;

  if (!res.ok) {
    if (res.status === 401 && !options.skipAuthExpiredEvent) {
      emitAuthExpired();
    }

    throw createApiError(res.status, data as ApiErrorPayload);
  }

  return data as T;
}

export async function apiFetchBlob(
  path: string,
  options: ApiFetchOptions = {}
): Promise<Blob> {
  const { method, headers } = await buildHeaders(options);

  const res = await fetch(buildApiUrl(path), {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    const data = await parseErrorPayload(res);

    if (res.status === 401 && !options.skipAuthExpiredEvent) {
      emitAuthExpired();
    }

    throw createApiError(res.status, data);
  }

  return res.blob();
}