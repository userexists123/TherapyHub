import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TherapistDiscoveryPage from '@/app/(protected)/therapists/page';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

jest.mock('@/lib/api', () => {
  class ApiError extends Error {
    status: number;
    code?: string;

    constructor(status: number, message: string, data = {}, code?: string) {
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

const activeBenefitSummary = {
  enrollment: {
    id: 'enrollment_1',
    orgId: 'company_org_1',
    programId: 'program_1',
    memberMembershipId: 'member_membership_1',
    sessionsAllowed: 6,
    sessionsUsed: 2,
    validFrom: '2026-01-01T00:00:00.000Z',
    validUntil: '2026-12-31T23:59:59.000Z',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    programName: 'Employee Care',
    programDescription: null,
    memberUserId: 'user_1',
    memberEmail: 'member@example.com',
    memberFullName: 'Member User',
  },
  sessionsRemaining: 4,
  isCurrentlyActive: true,
};

const exhaustedBenefitSummary = {
  ...activeBenefitSummary,
  enrollment: {
    ...activeBenefitSummary.enrollment,
    sessionsAllowed: 2,
    sessionsUsed: 2,
  },
  sessionsRemaining: 0,
  isCurrentlyActive: true,
};

const discoverableTherapist = {
  id: 'therapist_1',
  orgId: 'provider_org_1',
  membershipId: 'provider_membership_1',
  fullName: 'Avery Stone',
  bio: 'Focused care for busy professionals.',
  specialties: ['stress management', 'sleep'],
  languages: ['English'],
  sessionMode: 'virtual',
  isActive: true,
  createdAt: '2026-05-01T00:00:00.000Z',
  updatedAt: '2026-05-01T00:00:00.000Z',
  organizationName: 'Provider Network',
  organizationType: 'clinic',
  matchingAvailabilitySlots: [
    {
      id: 'slot_1',
      orgId: 'provider_org_1',
      therapistId: 'therapist_1',
      startsAt: '2026-05-02T09:00:00.000Z',
      endsAt: '2026-05-02T10:00:00.000Z',
      sessionMode: 'virtual',
      createdAt: '2026-05-01T00:00:00.000Z',
      updatedAt: '2026-05-01T00:00:00.000Z',
    },
  ],
};

function mockConsumerMemberContext() {
  jest.mocked(useAuth).mockReturnValue({
    user: {
      id: 'user_1',
      email: 'member@example.com',
      isPlatformAdmin: false,
    },
    activeContext: {
      orgId: 'company_org_1',
      membershipId: 'member_membership_1',
      kind: 'consumer_org',
      category: 'company',
      roles: ['Member'],
    },
    orgContext: {
      orgId: 'company_org_1',
      membershipId: 'member_membership_1',
      kind: 'consumer_org',
      category: 'company',
      roles: ['Member'],
      role: 'Member',
    },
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
}

function getFundingRadio(value: 'ORG_BENEFIT' | 'PERSONAL') {
  return screen.getByDisplayValue(value) as HTMLInputElement;
}

describe('TherapistDiscoveryPage booking smoke flow', () => {
  beforeEach(() => {
    jest.mocked(apiFetch).mockReset();
    mockConsumerMemberContext();
  });

  it('loads search results and lets a member explicitly request an appointment using org benefit funding', async () => {
    jest.mocked(apiFetch).mockImplementation((path: string) => {
      if (path.startsWith('/therapists')) {
        return Promise.resolve({
          ok: true,
          therapists: [discoverableTherapist],
          filters: { specialty: null, date: '2026-05-02' },
        });
      }

      if (path === '/benefits/me') {
        return Promise.resolve({ ok: true, summary: activeBenefitSummary });
      }

      if (path === '/appointments/request') {
        return Promise.resolve({
          ok: true,
          appointment: {
            id: 'appointment_1',
            availabilitySlotId: 'slot_1',
            bookingFundingType: 'ORG_BENEFIT',
          },
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${path}`));
    });

    render(<TherapistDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /avery stone/i })).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { name: /choose booking funding/i })).toBeInTheDocument();
    expect(screen.getByText(/4 organization benefit session\(s\) remaining/i)).toBeInTheDocument();
    expect(getFundingRadio('ORG_BENEFIT')).toBeChecked();

    const resultCard = screen.getByRole('heading', { name: /avery stone/i }).closest('article');
    expect(resultCard).not.toBeNull();
    expect(within(resultCard as HTMLElement).getByText(/stress management/i)).toBeInTheDocument();
    expect(within(resultCard as HTMLElement).getByText(/1 slot\(s\)/i)).toBeInTheDocument();
    expect(
      within(resultCard as HTMLElement).getByText(/funding:\s*organization benefit/i)
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /request appointment/i }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith('/appointments/request', {
        method: 'POST',
        body: JSON.stringify({
          availabilitySlotId: 'slot_1',
          bookingFundingType: 'ORG_BENEFIT',
        }),
      });
    });

    expect(
      screen.getByText(/appointment request sent using your organization benefit/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/no therapists found/i)).toBeInTheDocument();
  });

  it('defaults to personal booking and shows clear exhausted quota messaging when benefit quota is unavailable', async () => {
    jest.mocked(apiFetch).mockImplementation((path: string) => {
      if (path.startsWith('/therapists')) {
        return Promise.resolve({
          ok: true,
          therapists: [discoverableTherapist],
          filters: { specialty: null, date: '2026-05-02' },
        });
      }

      if (path === '/benefits/me') {
        return Promise.resolve({ ok: true, summary: exhaustedBenefitSummary });
      }

      if (path === '/appointments/request') {
        return Promise.resolve({
          ok: true,
          appointment: {
            id: 'appointment_1',
            availabilitySlotId: 'slot_1',
            bookingFundingType: 'PERSONAL',
          },
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${path}`));
    });

    render(<TherapistDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /avery stone/i })).toBeInTheDocument();
    });

    expect(screen.getByText(/organization benefit quota is exhausted/i)).toBeInTheDocument();
    expect(getFundingRadio('ORG_BENEFIT')).toBeDisabled();
    expect(getFundingRadio('PERSONAL')).toBeChecked();
    expect(screen.getByText(/funding:\s*personal\/self-pay/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /request appointment/i }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith('/appointments/request', {
        method: 'POST',
        body: JSON.stringify({
          availabilitySlotId: 'slot_1',
          bookingFundingType: 'PERSONAL',
        }),
      });
    });

    expect(
      screen.getByText(/appointment request sent as a personal\/self-pay booking/i)
    ).toBeInTheDocument();
  });

  it('lets a member switch from org benefit funding to personal funding before booking', async () => {
    jest.mocked(apiFetch).mockImplementation((path: string) => {
      if (path.startsWith('/therapists')) {
        return Promise.resolve({
          ok: true,
          therapists: [discoverableTherapist],
          filters: { specialty: null, date: '2026-05-02' },
        });
      }

      if (path === '/benefits/me') {
        return Promise.resolve({ ok: true, summary: activeBenefitSummary });
      }

      if (path === '/appointments/request') {
        return Promise.resolve({
          ok: true,
          appointment: {
            id: 'appointment_1',
            availabilitySlotId: 'slot_1',
            bookingFundingType: 'PERSONAL',
          },
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${path}`));
    });

    render(<TherapistDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /avery stone/i })).toBeInTheDocument();
    });

    await userEvent.click(getFundingRadio('PERSONAL'));
    expect(screen.getByText(/funding:\s*personal\/self-pay/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /request appointment/i }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith('/appointments/request', {
        method: 'POST',
        body: JSON.stringify({
          availabilitySlotId: 'slot_1',
          bookingFundingType: 'PERSONAL',
        }),
      });
    });
  });

  it('searches by specialty and date using the member filters', async () => {
    jest.mocked(apiFetch).mockImplementation((path: string) => {
      if (path === '/benefits/me') {
        return Promise.resolve({ ok: true, summary: activeBenefitSummary });
      }

      if (path.startsWith('/therapists?specialty=sleep')) {
        return Promise.resolve({
          ok: true,
          therapists: [],
          filters: { specialty: 'sleep', date: '2026-05-05' },
        });
      }

      if (path.startsWith('/therapists')) {
        return Promise.resolve({
          ok: true,
          therapists: [discoverableTherapist],
          filters: { specialty: null, date: '2026-05-02' },
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${path}`));
    });

    const { container } = render(<TherapistDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /avery stone/i })).toBeInTheDocument();
    });

    const specialtyInput = screen.getByLabelText(/^specialty$/i) as HTMLInputElement;
    const dateInput = container.querySelector<HTMLInputElement>('input[type="date"]');

    expect(specialtyInput).not.toBeNull();
    expect(dateInput).not.toBeNull();

    fireEvent.change(specialtyInput as HTMLInputElement, {
      target: { value: 'sleep' },
    });
    fireEvent.change(dateInput as HTMLInputElement, {
      target: { value: '2026-05-05' },
    });

    await userEvent.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenLastCalledWith(
        expect.stringContaining('/therapists?specialty=sleep&date=2026-05-05'),
        { method: 'GET' }
      );
    });

    expect(screen.getByText(/no therapists found/i)).toBeInTheDocument();
  });

  it('loads debounced safe suggestions and lets keyboard selection drive therapist name search', async () => {
    jest.mocked(apiFetch).mockImplementation((path: string) => {
      if (path.startsWith('/therapists/suggestions?q=ave')) {
        return Promise.resolve({
          ok: true,
          suggestions: [
            {
              id: 'therapist:avery-stone:0',
              type: 'therapist',
              label: 'Avery Stone',
              value: 'Avery Stone',
              providerName: 'Provider Network',
            },
          ],
        });
      }

      if (path.startsWith('/therapists?q=Avery+Stone')) {
        return Promise.resolve({
          ok: true,
          therapists: [discoverableTherapist],
          filters: { q: 'Avery Stone', specialty: null, date: '2026-05-02' },
        });
      }

      if (path === '/benefits/me') {
        return Promise.resolve({ ok: true, summary: activeBenefitSummary });
      }

      if (path.startsWith('/therapists')) {
        return Promise.resolve({
          ok: true,
          therapists: [discoverableTherapist],
          filters: { q: null, specialty: null, date: '2026-05-02' },
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${path}`));
    });

    render(<TherapistDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /avery stone/i })).toBeInTheDocument();
    });

    const searchInput = screen.getByRole('combobox', {
      name: /therapist, provider, specialty, or language/i,
    });

    await userEvent.clear(searchInput);
    await userEvent.type(searchInput, 'ave');

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith('/therapists/suggestions?q=ave', {
        method: 'GET',
      });
    });

    expect(await screen.findByRole('option', { name: /avery stone/i })).toBeInTheDocument();

    await userEvent.keyboard('{Enter}');
    expect(searchInput).toHaveValue('Avery Stone');

    await userEvent.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith(
        expect.stringContaining('/therapists?q=Avery+Stone'),
        { method: 'GET' }
      );
    });
  });

  it('blocks discovery and booking for non-member roles', () => {
    jest.mocked(useAuth).mockReturnValue({
      user: {
        id: 'user_2',
        email: 'therapist@example.com',
        isPlatformAdmin: false,
      },
      activeContext: {
        orgId: 'provider_org_1',
        membershipId: 'therapist_membership_1',
        kind: 'provider_org',
        category: 'clinic',
        roles: ['Therapist'],
      },
      orgContext: {
        orgId: 'provider_org_1',
        membershipId: 'therapist_membership_1',
        kind: 'provider_org',
        category: 'clinic',
        roles: ['Therapist'],
        role: 'Therapist',
      },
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

    render(<TherapistDiscoveryPage />);

    expect(screen.getByText(/available only to members/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^search$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /choose booking funding/i })).not.toBeInTheDocument();
  });
});