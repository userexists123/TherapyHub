const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

import { fetchCsrfToken, getCsrfToken } from './csrf';

type JsonValue = null | boolean | number | string | JsonObject | JsonValue[];
type JsonObject = { [key: string]: JsonValue };

export async function apiFetch<T = JsonObject>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = options.method?.toUpperCase() || 'GET';
  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);

  if (isMutating && !getCsrfToken()) {
    await fetchCsrfToken();
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(isMutating && getCsrfToken() ? { 'X-CSRF-Token': getCsrfToken()! } : {}),
      ...(options.headers || {}),
    },
  });

  const data: unknown = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errorMessage =
      typeof data === 'object' &&
      data !== null &&
      'error' in data
        ? (() => {
            const errorValue = data.error;
            if (typeof errorValue === 'string') return errorValue;
            if (
              typeof errorValue === 'object' &&
              errorValue !== null &&
              'message' in errorValue &&
              typeof errorValue.message === 'string'
            ) {
              return errorValue.message;
            }
            return 'Request failed';
          })()
        : 'Request failed';

    throw new Error(errorMessage);
  }

  return data as T;
}