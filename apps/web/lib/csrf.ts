const API_URL = process.env.NEXT_PUBLIC_API_URL;

let csrfToken: string | null = null;
let inflightPromise: Promise<string> | null = null;

export async function fetchCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken;
  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    const res = await fetch(`${API_URL}/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
    });

    if (!res.ok) {
      throw new Error('Failed to fetch CSRF token');
    }

    const data = (await res.json().catch(() => ({}))) as { csrfToken?: string };

    if (!data.csrfToken) {
      throw new Error('CSRF token missing in response');
    }

    csrfToken = data.csrfToken;
    return csrfToken;
  })();

  try {
    return await inflightPromise;
  } finally {
    inflightPromise = null;
  }
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

export function resetCsrfToken() {
  csrfToken = null;
  inflightPromise = null;
}