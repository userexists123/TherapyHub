const API_URL = process.env.NEXT_PUBLIC_API_URL;

function normalizeReturnTo(returnTo?: string | null): string {
  if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) {
    return '/dashboard';
  }

  return returnTo;
}

export function buildGoogleOAuthStartUrl(input: {
  intent: 'login' | 'signup';
  returnTo?: string | null;
}): string {
  if (!API_URL) {
    throw new Error('NEXT_PUBLIC_API_URL is not configured.');
  }

  const url = new URL('/auth/google/start', API_URL);
  url.searchParams.set('intent', input.intent);
  url.searchParams.set('returnTo', normalizeReturnTo(input.returnTo));

  return url.toString();
}

export function startGoogleOAuth(input: {
  intent: 'login' | 'signup';
  returnTo?: string | null;
}): void {
  window.location.assign(buildGoogleOAuthStartUrl(input));
}