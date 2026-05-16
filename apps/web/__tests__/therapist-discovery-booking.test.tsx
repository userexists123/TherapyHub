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

describe('TherapistDiscoveryPage booking smoke flow', () => {
  beforeEach(() => {
    jest.mocked(apiFetch).mockReset();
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
      login: jest.fn(),
      register: jest.fn(),
      logout: jest.fn(),
      refreshAuth: jest.fn(),
      refreshContexts: jest.fn(),
      switchContext: jest.fn(),
      clearAuth: jest.fn(),
    });
  });

  it('loads search results and lets a member request an appointment from a slot', async () => {
    jest
      .mocked(apiFetch)
      .mockResolvedValueOnce({
        ok: true,
        therapists: [discoverableTherapist],
        filters: { specialty: null, date: '2026-05-02' },
      })
      .mockResolvedValueOnce({
        ok: true,
        appointment: {
          id: 'appointment_1',
          availabilitySlotId: 'slot_1',
        },
      });

    render(<TherapistDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /avery stone/i })).toBeInTheDocument();
    });

    const resultCard = screen.getByRole('heading', { name: /avery stone/i }).closest('article');
    expect(resultCard).not.toBeNull();
    expect(within(resultCard as HTMLElement).getByText(/stress management/i)).toBeInTheDocument();
    expect(within(resultCard as HTMLElement).getByText(/1 slot\(s\)/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /request appointment/i }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith('/appointments/request', {
        method: 'POST',
        body: JSON.stringify({ availabilitySlotId: 'slot_1' }),
      });
    });

    expect(screen.getByText(/appointment request sent/i)).toBeInTheDocument();
    expect(screen.getByText(/no therapists found/i)).toBeInTheDocument();
  });

  it('searches by specialty and date using the member filters', async () => {
    jest
      .mocked(apiFetch)
      .mockResolvedValueOnce({
        ok: true,
        therapists: [discoverableTherapist],
        filters: { specialty: null, date: '2026-05-02' },
      })
      .mockResolvedValueOnce({
        ok: true,
        therapists: [],
        filters: { specialty: 'sleep', date: '2026-05-05' },
      });

    const { container } = render(<TherapistDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /avery stone/i })).toBeInTheDocument();
    });

    const specialtyInput = container.querySelector<HTMLInputElement>('input[type="text"]');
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
      login: jest.fn(),
      register: jest.fn(),
      logout: jest.fn(),
      refreshAuth: jest.fn(),
      refreshContexts: jest.fn(),
      switchContext: jest.fn(),
      clearAuth: jest.fn(),
    });

    render(<TherapistDiscoveryPage />);

    expect(screen.getByText(/available only to members/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^search$/i })).not.toBeInTheDocument();
  });
});