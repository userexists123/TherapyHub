import { render, screen, waitFor } from '@testing-library/react';
import AuthGate from '@/app/(protected)/_components/AuthGate';
import { useAuth } from '@/context/AuthContext';

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const replaceMock = jest.fn();

jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({
    replace: replaceMock,
  }),
}));

const activeContext = {
  orgId: 'consumer_org_1',
  membershipId: 'membership_consumer_1',
  kind: 'consumer_org' as const,
  category: 'company' as const,
  roles: ['OrgAdmin', 'Member'] as const,
};

const orgContext = {
  ...activeContext,
  roles: ['OrgAdmin', 'Member'] as ['OrgAdmin', 'Member'],
  role: 'OrgAdmin' as const,
};

describe('AuthGate', () => {
  beforeEach(() => {
    replaceMock.mockClear();
    jest.mocked(useAuth).mockReset();
  });

  it('shows a session-checking state while auth bootstrap is loading', () => {
    jest.mocked(useAuth).mockReturnValue({
      user: null,
      activeContext: null,
      orgContext: null,
      contexts: [],
      contextsLoading: false,
      loading: true,
      isAuthenticated: false,
      onboardingRequired: false,
      login: jest.fn(),
      register: jest.fn(),
      completeOnboarding: jest.fn(),
      logout: jest.fn(),
      refreshAuth: jest.fn(),
      refreshContexts: jest.fn(),
      switchContext: jest.fn(),
      clearAuth: jest.fn(),
    });

    render(
      <AuthGate>
        <p>Protected content</p>
      </AuthGate>
    );

    expect(screen.getByText(/checking your session/i)).toBeInTheDocument();
    expect(screen.queryByText(/protected content/i)).not.toBeInTheDocument();
  });

  it('redirects unauthenticated users to login with a next parameter', async () => {
    jest.mocked(useAuth).mockReturnValue({
      user: null,
      activeContext: null,
      orgContext: null,
      contexts: [],
      contextsLoading: false,
      loading: false,
      isAuthenticated: false,
      onboardingRequired: false,
      login: jest.fn(),
      register: jest.fn(),
      completeOnboarding: jest.fn(),
      logout: jest.fn(),
      refreshAuth: jest.fn(),
      refreshContexts: jest.fn(),
      switchContext: jest.fn(),
      clearAuth: jest.fn(),
    });

    render(
      <AuthGate>
        <p>Protected content</p>
      </AuthGate>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith(
        '/login?reason=auth-required&next=%2Fdashboard'
      );
    });

    expect(screen.queryByText(/protected content/i)).not.toBeInTheDocument();
  });

  it('redirects authenticated users without an active context to onboarding', async () => {
    jest.mocked(useAuth).mockReturnValue({
      user: {
        id: 'user_1',
        email: 'member@example.com',
        isPlatformAdmin: false,
        emailVerifiedAt: '2026-05-01T00:00:00.000Z',
      },
      activeContext: null,
      orgContext: null,
      contexts: [],
      contextsLoading: false,
      loading: false,
      isAuthenticated: true,
      onboardingRequired: true,
      login: jest.fn(),
      register: jest.fn(),
      completeOnboarding: jest.fn(),
      logout: jest.fn(),
      refreshAuth: jest.fn(),
      refreshContexts: jest.fn(),
      switchContext: jest.fn(),
      clearAuth: jest.fn(),
    });

    render(
      <AuthGate>
        <p>Protected content</p>
      </AuthGate>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/onboarding/choose-path');
    });

    expect(screen.queryByText(/protected content/i)).not.toBeInTheDocument();
  });

  it('renders protected content for authenticated users with an active context', () => {
    jest.mocked(useAuth).mockReturnValue({
      user: {
        id: 'user_1',
        email: 'member@example.com',
        isPlatformAdmin: false,
        emailVerifiedAt: '2026-05-01T00:00:00.000Z',
      },
      activeContext: {
        ...activeContext,
        roles: ['OrgAdmin', 'Member'],
      },
      orgContext,
      contexts: [],
      contextsLoading: false,
      loading: false,
      isAuthenticated: true,
      onboardingRequired: false,
      login: jest.fn(),
      register: jest.fn(),
      completeOnboarding: jest.fn(),
      logout: jest.fn(),
      refreshAuth: jest.fn(),
      refreshContexts: jest.fn(),
      switchContext: jest.fn(),
      clearAuth: jest.fn(),
    });

    render(
      <AuthGate>
        <p>Protected content</p>
      </AuthGate>
    );

    expect(screen.getByText(/protected content/i)).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});