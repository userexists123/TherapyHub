import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { resetCsrfToken } from '@/lib/csrf';

function AuthProbe() {
  const { user, orgContext, loading, isAuthenticated, login, logout } = useAuth();

  return (
    <div>
      <p data-testid="loading">{loading ? 'loading' : 'ready'}</p>
      <p data-testid="auth-state">{isAuthenticated ? 'authenticated' : 'guest'}</p>
      <p data-testid="email">{user?.email ?? 'no-user'}</p>
      <p data-testid="role">{orgContext?.role ?? 'no-role'}</p>
      <button
        type="button"
        onClick={() => void login({ email: 'member@example.com', password: 'password123' })}
      >
        Login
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

const authPayload = {
  ok: true,
  user: {
    id: 'user_1',
    email: 'member@example.com',
    isPlatformAdmin: false,
  },
  orgContext: {
    orgId: 'org_1',
    role: 'Member',
    membershipId: 'membership_1',
  },
};

describe('AuthProvider integration behavior', () => {
  beforeEach(() => {
    resetCsrfToken();
    jest.restoreAllMocks();
  });

  it('restores an authenticated session from /auth/me on bootstrap', async () => {
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(authPayload));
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
    expect(screen.getByTestId('role')).toHaveTextContent('Member');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/auth/me'),
      expect.objectContaining({
        credentials: 'include',
        method: 'GET',
      })
    );
  });

  it('logs in with CSRF protection, refreshes /auth/me, and logs out cleanly', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated.' },
      }, 401))
      .mockResolvedValueOnce(jsonResponse({ csrfToken: 'csrf-login-token' }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(jsonResponse(authPayload))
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

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/auth/login'),
      expect.objectContaining({
        credentials: 'include',
        method: 'POST',
        headers: expect.any(Headers),
        body: JSON.stringify({ email: 'member@example.com', password: 'password123' }),
      })
    );

    const loginHeaders = fetchMock.mock.calls[2][1].headers as Headers;
    expect(loginHeaders.get('x-csrf-token')).toBe('csrf-login-token');

    await userEvent.click(screen.getByRole('button', { name: /logout/i }));

    await waitFor(() => expect(screen.getByTestId('auth-state')).toHaveTextContent('guest'));
    expect(screen.getByTestId('email')).toHaveTextContent('no-user');

    const logoutHeaders = fetchMock.mock.calls[5][1].headers as Headers;
    expect(logoutHeaders.get('x-csrf-token')).toBe('csrf-logout-token');
  });
});