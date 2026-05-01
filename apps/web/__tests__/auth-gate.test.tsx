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

describe('AuthGate', () => {
  beforeEach(() => {
    replaceMock.mockClear();
    jest.mocked(useAuth).mockReset();
  });

  it('shows a session-checking state while auth bootstrap is loading', () => {
    jest.mocked(useAuth).mockReturnValue({
      user: null,
      loading: true,
    } as ReturnType<typeof useAuth>);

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
      loading: false,
    } as ReturnType<typeof useAuth>);

    render(
      <AuthGate>
        <p>Protected content</p>
      </AuthGate>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/login?reason=auth-required&next=%2Fdashboard');
    });

    expect(screen.queryByText(/protected content/i)).not.toBeInTheDocument();
  });

  it('renders protected content for authenticated users', () => {
    jest.mocked(useAuth).mockReturnValue({
      user: { id: 'user_1', email: 'member@example.com', isPlatformAdmin: false },
      loading: false,
    } as ReturnType<typeof useAuth>);

    render(
      <AuthGate>
        <p>Protected content</p>
      </AuthGate>
    );

    expect(screen.getByText(/protected content/i)).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});