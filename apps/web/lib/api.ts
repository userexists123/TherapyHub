const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

import { fetchCsrfToken, getCsrfToken } from './csrf';

export async function apiFetch(path: string, options: RequestInit = {}) {
  const method = options.method?.toUpperCase() || 'GET';

  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);

  // 🔐 Ensure CSRF token exists for mutating requests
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

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}
