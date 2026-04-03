import { fetchCsrfToken, getCsrfToken } from './csrf';
import type { ApiErrorPayload } from '@/types/auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export class ApiError extends Error {
  status: number;
  data: ApiErrorPayload;

  constructor(status: number, message: string, data: ApiErrorPayload = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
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
    const message =
      errorData.error ||
      errorData.message ||
      `Request failed with status ${res.status}`;

    if (res.status === 401 && !options.skipAuthExpiredEvent) {
      emitAuthExpired();
    }

    throw new ApiError(res.status, message, errorData);
  }

  return data as T;
}