import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { resetCsrfToken } from '@/lib/csrf';

function AuthProbe() {
  const {
    user,
    activeContext,
    orgContext,
    contexts,
    loading,
    isAuthenticated,
    login,
    logout,
    switchContext,
  } = useAuth();

  return (
    <div>
      <p data-testid="loading">{loading ? 'loading' : 'ready'}</p>
      <p data-testid="auth-state">{isAuthenticated ? 'authenticated' : 'guest'}</p>
      <p data-testid="email">{user?.email ?? 'no-user'}</p>
      <p data-testid="role">{orgContext?.role ?? 'no-role'}</p>
      <p data-testid="active-membership">
        {activeContext?.membershipId ?? 'no-membership'}
      </p>
      <p data-testid="context-count">{contexts.length}</p>

      <button
        type="button"
        onClick={() => void login({ email: 'member@example.com', password: 'password123' })}
      >
        Login
      </button>

      <button
        type="button"
        onClick={() => void switchContext('membership_provider_1')}
      >
        Switch Context
      </button>

      <button type="button" onClick={() => void logout()}>
        Logout
      </button>
    </div>
  );
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => {
        if (name.toLowerCase() === 'content-type') {
          return 'application/json';
        }

        return null;
      },
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

const memberAuthPayload = {
  ok: true,
  user: {
    id: 'user_1',
    email: 'member@example.com',
    isPlatformAdmin: false,
  },
  activeContext: {
    orgId: 'consumer_org_1',
    membershipId: 'membership_consumer_1',
    kind: 'consumer_org',
    category: 'company',
    roles: ['OrgAdmin', 'Member'],
  },
  orgContext: {
    orgId: 'consumer_org_1',
    membershipId: 'membership_consumer_1',
    kind: 'consumer_org',
    category: 'company',
    roles: ['OrgAdmin', 'Member'],
    role: 'OrgAdmin',
  },
};

const providerAuthPayload = {
  ok: true,
  user: {
    id: 'user_1',
    email: 'member@example.com',
    isPlatformAdmin: false,
  },
  activeContext: {
    orgId: 'provider_org_1',
    membershipId: 'membership_provider_1',
    kind: 'provider_org',
    category: 'clinic',
    roles: ['OrgAdmin'],
  },
  orgContext: {
    orgId: 'provider_org_1',
    membershipId: 'membership_provider_1',
    kind: 'provider_org',
    category: 'clinic',
    roles: ['OrgAdmin'],
    role: 'OrgAdmin',
  },
};

const contextsPayload = {
  ok: true,
  contexts: [
    {
      orgId: 'consumer_org_1',
      membershipId: 'membership_consumer_1',
      kind: 'consumer_org',
      category: 'company',
      roles: ['OrgAdmin', 'Member'],
      orgName: 'Acme Company',
      orgSlug: 'acme-company',
      isInternal: false,
      membershipCreatedAt: '2026-05-01T00:00:00.000Z',
      isActive: true,
    },
    {
      orgId: 'provider_org_1',
      membershipId: 'membership_provider_1',
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin'],
      orgName: 'Care Clinic',
      orgSlug: 'care-clinic',
      isInternal: false,
      membershipCreatedAt: '2026-05-02T00:00:00.000Z',
      isActive: false,
    },
  ],
};

function findFetchCall(fetchMock: jest.Mock, path: string, method?: string) {
  return fetchMock.mock.calls.find(([url, init]) => {
    const requestUrl = String(url);
    const requestMethod = (init?.method ?? 'GET') as string;

    return requestUrl.includes(path) && (!method || requestMethod === method);
  });
}

describe('AuthProvider integration behavior', () => {
  beforeEach(() => {
    resetCsrfToken();
    jest.restoreAllMocks();
  });

  it('restores an authenticated session from /auth/me and loads contexts on bootstrap', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(memberAuthPayload))
      .mockResolvedValueOnce(jsonResponse(contextsPayload));

    global.fetch = fetchMock;

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    expect(screen.getByTestId('loading')).toHaveTextContent('loading');

    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('ready'));

    expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated');
    expect(screen.getByTestId('email')).toHaveTextContent('member@example.com');
    expect(screen.getByTestId('role')).toHaveTextContent('OrgAdmin');
    expect(screen.getByTestId('active-membership')).toHaveTextContent(
      'membership_consumer_1'
    );

    await waitFor(() => expect(screen.getByTestId('context-count')).toHaveTextContent('2'));

    expect(findFetchCall(fetchMock, '/auth/me', 'GET')).toBeTruthy();
    expect(findFetchCall(fetchMock, '/auth/contexts', 'GET')).toBeTruthy();
  });

  it('logs in with CSRF protection, refreshes /auth/me, loads contexts, and logs out cleanly', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            ok: false,
            error: { code: 'UNAUTHORIZED', message: 'Not authenticated.' },
          },
          401
        )
      )
      .mockResolvedValueOnce(jsonResponse({ csrfToken: 'csrf-login-token' }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(jsonResponse(memberAuthPayload))
      .mockResolvedValueOnce(jsonResponse(contextsPayload))
      .mockResolvedValueOnce(jsonResponse({ csrfToken: 'csrf-logout-token' }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    global.fetch = fetchMock;

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByTestId('auth-state')).toHaveTextContent('guest'));

    await userEvent.click(screen.getByRole('button', { name: /login/i }));

    await waitFor(() => expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated'));
    expect(screen.getByTestId('email')).toHaveTextContent('member@example.com');

    const loginCall = findFetchCall(fetchMock, '/auth/login', 'POST');
    expect(loginCall).toBeTruthy();
    expect(loginCall?.[1]).toEqual(
      expect.objectContaining({
        credentials: 'include',
        method: 'POST',
        headers: expect.any(Headers),
        body: JSON.stringify({ email: 'member@example.com', password: 'password123' }),
      })
    );

    const loginHeaders = loginCall?.[1]?.headers as Headers;
    expect(loginHeaders.get('x-csrf-token')).toBe('csrf-login-token');

    await userEvent.click(screen.getByRole('button', { name: /logout/i }));

    await waitFor(() => expect(screen.getByTestId('auth-state')).toHaveTextContent('guest'));
    expect(screen.getByTestId('email')).toHaveTextContent('no-user');

    const logoutCall = findFetchCall(fetchMock, '/auth/logout', 'POST');
    expect(logoutCall).toBeTruthy();

    const logoutHeaders = logoutCall?.[1]?.headers as Headers;
    expect(logoutHeaders.get('x-csrf-token')).toBe('csrf-logout-token');
  });

  it('switches active context and refreshes the available context list', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(memberAuthPayload))
      .mockResolvedValueOnce(jsonResponse(contextsPayload))
      .mockResolvedValueOnce(jsonResponse({ csrfToken: 'csrf-switch-token' }))
      .mockResolvedValueOnce(jsonResponse(providerAuthPayload))
      .mockResolvedValue(jsonResponse(contextsPayload));

    global.fetch = fetchMock;

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId('active-membership')).toHaveTextContent(
        'membership_consumer_1'
      )
    );

    await userEvent.click(screen.getByRole('button', { name: /switch context/i }));

    await waitFor(() =>
      expect(screen.getByTestId('active-membership')).toHaveTextContent(
        'membership_provider_1'
      )
    );

    const switchCall = findFetchCall(fetchMock, '/auth/switch-context', 'POST');
    expect(switchCall).toBeTruthy();
    expect(switchCall?.[1]).toEqual(
      expect.objectContaining({
        credentials: 'include',
        method: 'POST',
        headers: expect.any(Headers),
        body: JSON.stringify({ membershipId: 'membership_provider_1' }),
      })
    );

    const switchHeaders = switchCall?.[1]?.headers as Headers;
    expect(switchHeaders.get('x-csrf-token')).toBe('csrf-switch-token');
  });
});