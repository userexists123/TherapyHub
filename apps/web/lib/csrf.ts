const API_URL = process.env.NEXT_PUBLIC_API_URL!;

let csrfToken: string | null = null;

export async function fetchCsrfToken() {
  const res = await fetch(`${API_URL}/auth/csrf`, {
    method: 'GET',
    credentials: 'include', // VERY IMPORTANT
  });

  if (!res.ok) {
    throw new Error('Failed to fetch CSRF token');
  }

  const data = await res.json();
  csrfToken = data.csrfToken;
}

export function getCsrfToken() {
  if (!csrfToken) {
    throw new Error('CSRF token not initialized');
  }
  return csrfToken;
}

export function resetCsrfToken() {
  csrfToken = null;
}
