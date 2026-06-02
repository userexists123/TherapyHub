import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AcceptInvitePage from '@/app/invite/[token]/page';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

jest.mock('@/lib/api', () => {
  class ApiError extends Error {
    status: number;
    code?: string;

    constructor(status: number, message: string, code?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  return {
    apiFetch: jest.fn(),
    ApiError,
  };
});

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const replaceMock = jest.fn();
const refreshMock = jest.fn();

jest.mock('next/navigation', () => ({
  useParams: () => ({ token: 'invite-token-123' }),
  useRouter: () => ({
    replace: replaceMock,
    refresh: jest.fn(),
  }),
}));

describe('AcceptInvitePage', () => {
  beforeEach(() => {
    jest.mocked(apiFetch).mockReset();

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
      refreshAuth: refreshMock,
      refreshContexts: jest.fn(),
      switchContext: jest.fn(),
      clearAuth: jest.fn(),
    });

    replaceMock.mockClear();
    refreshMock.mockReset();
  });

  it('loads invite details and accepts a valid invite', async () => {
    jest
      .mocked(apiFetch)
      .mockResolvedValueOnce({
        ok: true,
        invite: {
          email: 'new.member@example.com',
          orgName: 'Acme Org',
          roles: ['Member'],
          status: 'valid',
          orgId: 'org_1',
          expiresAt: null,
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        user: {
          id: 'user_1',
          email: 'new.member@example.com',
          isPlatformAdmin: false,
          emailVerifiedAt: null,
        },
        activeContext: {
          orgId: 'org_1',
          membershipId: 'membership_1',
          kind: 'consumer_org',
          category: 'company',
          roles: ['Member'],
        },
        orgContext: {
          orgId: 'org_1',
          membershipId: 'membership_1',
          kind: 'consumer_org',
          category: 'company',
          roles: ['Member'],
          role: 'Member',
        },
        onboardingRequired: false,
      });

    const { container } = render(<AcceptInvitePage />);

    expect(screen.getByText(/loading invite/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /accept your invite/i })
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText((_, node) => node?.textContent === 'Join Acme Org as Member')
    ).toBeInTheDocument();
    expect(screen.getByText('new.member@example.com')).toBeInTheDocument();

    const form = container.querySelector('form');
    expect(form).not.toBeNull();

    const inputs = within(form as HTMLElement).getAllByRole('textbox');
    const passwordInput = container.querySelector('input[type="password"]');
    expect(passwordInput).not.toBeNull();

    await userEvent.type(inputs[0], 'New Member');
    await userEvent.type(passwordInput as HTMLInputElement, 'password123');
    await userEvent.click(screen.getByRole('button', { name: /accept invite/i }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith('/invites/accept', {
        method: 'POST',
        body: JSON.stringify({
          token: 'invite-token-123',
          fullName: 'New Member',
          password: 'password123',
        }),
      });
    });

    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith('/dashboard');
  });

  it('shows invalid invite states without rendering the accept form', async () => {
    jest.mocked(apiFetch).mockResolvedValueOnce({
      ok: true,
      invite: {
        email: 'new.member@example.com',
        orgName: 'Acme Org',
        roles: ['Member'],
        status: 'expired',
        orgId: 'org_1',
        expiresAt: null,
      },
    });

    render(<AcceptInvitePage />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /invite unavailable/i })
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/this invite has expired/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /accept invite/i })
    ).not.toBeInTheDocument();
  });
});