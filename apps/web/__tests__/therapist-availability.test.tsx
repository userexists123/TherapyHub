import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TherapistAvailabilityPage from '@/app/(protected)/therapist/availability/page';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

jest.mock('@/lib/api', () => {
  class ApiError extends Error {
    status: number;
    code?: string;
    data: unknown;

    constructor(status: number, message: string, data = {}, code?: string) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.code = code;
      this.data = data;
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

const existingSlot = {
  id: 'slot_1',
  orgId: 'org_1',
  therapistId: 'therapist_1',
  startsAt: '2026-05-02T09:00:00.000Z',
  endsAt: '2026-05-02T10:00:00.000Z',
  sessionMode: 'virtual',
  createdAt: '2026-05-01T00:00:00.000Z',
  updatedAt: '2026-05-01T00:00:00.000Z',
};

const newSlot = {
  id: 'slot_2',
  orgId: 'org_1',
  therapistId: 'therapist_1',
  startsAt: '2026-05-03T11:00:00.000Z',
  endsAt: '2026-05-03T12:00:00.000Z',
  sessionMode: 'hybrid',
  createdAt: '2026-05-01T00:00:00.000Z',
  updatedAt: '2026-05-01T00:00:00.000Z',
};

function mockTherapistAuth() {
  jest.mocked(useAuth).mockReturnValue({
    user: {
      id: 'user_1',
      email: 'therapist@example.com',
      isPlatformAdmin: false,
    },
    activeContext: {
      orgId: 'org_1',
      membershipId: 'membership_1',
      kind: 'provider_org',
      category: 'clinic',
      roles: ['Therapist'],
    },
    orgContext: {
      orgId: 'org_1',
      membershipId: 'membership_1',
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
}

describe('TherapistAvailabilityPage', () => {
  beforeEach(() => {
    jest.mocked(apiFetch).mockReset();
    mockTherapistAuth();
  });

  it('loads a therapist profile, lists slots, and adds a new availability slot', async () => {
    jest
      .mocked(apiFetch)
      .mockResolvedValueOnce({ ok: true, therapist: { id: 'therapist_1' } })
      .mockResolvedValueOnce({ ok: true, slots: [existingSlot] })
      .mockResolvedValueOnce({ ok: true, slots: [existingSlot] })
      .mockResolvedValueOnce({ ok: true, slot: newSlot });

    const { container } = render(<TherapistAvailabilityPage />);

    await waitFor(() => {
      expect(screen.getByText('1 slot(s)')).toBeInTheDocument();
    });

    expect(apiFetch).toHaveBeenCalledWith('/therapists/me');

    const slotList = screen.getByText('1 slot(s)').closest('section');
    expect(slotList).not.toBeNull();
    expect(
      within(slotList as HTMLElement).getByText(/virtual/i)
    ).toBeInTheDocument();

    const [startInput, endInput] = Array.from(
      container.querySelectorAll<HTMLInputElement>(
        'input[type="datetime-local"]'
      )
    );
    const sessionModeSelect =
      container.querySelector<HTMLSelectElement>('select');

    expect(startInput).toBeDefined();
    expect(endInput).toBeDefined();
    expect(sessionModeSelect).not.toBeNull();

    fireEvent.change(startInput, {
      target: { value: '2026-05-03T11:00' },
    });
    fireEvent.change(endInput, {
      target: { value: '2026-05-03T12:00' },
    });

    await userEvent.selectOptions(
      sessionModeSelect as HTMLSelectElement,
      'hybrid'
    );

    await userEvent.click(
      screen.getByRole('button', {
        name: /add availability/i,
      })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/availability added successfully/i)
      ).toBeInTheDocument();
    });

    expect(apiFetch).toHaveBeenLastCalledWith(
      '/therapists/me/availability',
      {
        method: 'POST',
        body: JSON.stringify({
          startsAt: new Date('2026-05-03T11:00').toISOString(),
          endsAt: new Date('2026-05-03T12:00').toISOString(),
          sessionMode: 'hybrid',
        }),
      }
    );

    expect(screen.getByText('2 slot(s)')).toBeInTheDocument();

    const updatedSlotList =
      screen.getByText('2 slot(s)').closest('section');

    expect(updatedSlotList).not.toBeNull();

    expect(
      within(updatedSlotList as HTMLElement).getByText(/hybrid/i)
    ).toBeInTheDocument();
  });

  it('supports edit and delete actions against existing slots', async () => {
    const updatedSlot = {
      ...existingSlot,
      startsAt: '2026-05-02T13:00:00.000Z',
      endsAt: '2026-05-02T14:00:00.000Z',
      sessionMode: 'in_person',
    };

    jest
      .mocked(apiFetch)
      .mockResolvedValueOnce({ ok: true, therapist: { id: 'therapist_1' } })
      .mockResolvedValueOnce({ ok: true, slots: [existingSlot] })
      .mockResolvedValueOnce({ ok: true, slots: [existingSlot] })
      .mockResolvedValueOnce({ ok: true, slot: updatedSlot })
      .mockResolvedValueOnce({ ok: true });

    const { container } = render(<TherapistAvailabilityPage />);

    await waitFor(() => {
      expect(screen.getByText('1 slot(s)')).toBeInTheDocument();
    });

    await userEvent.click(
      screen.getByRole('button', {
        name: /edit/i,
      })
    );

    const [startInput, endInput] = Array.from(
      container.querySelectorAll<HTMLInputElement>(
        'input[type="datetime-local"]'
      )
    );

    const sessionModeSelect =
      container.querySelector<HTMLSelectElement>('select');

    expect(startInput).toBeDefined();
    expect(endInput).toBeDefined();
    expect(sessionModeSelect).not.toBeNull();

    fireEvent.change(startInput, {
      target: { value: '2026-05-02T13:00' },
    });

    fireEvent.change(endInput, {
      target: { value: '2026-05-02T14:00' },
    });

    await userEvent.selectOptions(
      sessionModeSelect as HTMLSelectElement,
      'in_person'
    );

    await userEvent.click(
      screen.getByRole('button', {
        name: /save changes/i,
      })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/availability updated successfully/i)
      ).toBeInTheDocument();
    });

    expect(apiFetch).toHaveBeenCalledWith(
      '/therapists/me/availability/slot_1',
      expect.objectContaining({
        method: 'PATCH',
      })
    );

    const slotList = screen.getByText('1 slot(s)').closest('section');

    expect(slotList).not.toBeNull();

    expect(
      within(slotList as HTMLElement).getByText(/in person/i)
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', {
        name: /delete/i,
      })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/availability deleted successfully/i)
      ).toBeInTheDocument();
    });

    expect(apiFetch).toHaveBeenCalledWith(
      '/therapists/me/availability/slot_1',
      {
        method: 'DELETE',
      }
    );

    expect(screen.getByText('0 slot(s)')).toBeInTheDocument();
  });

  it('blocks non-therapist users in the UI', () => {
    jest.mocked(useAuth).mockReturnValue({
      user: {
        id: 'user_2',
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

    render(<TherapistAvailabilityPage />);

    expect(
      screen.getByText(
        /available only to users with the therapist role/i
      )
    ).toBeInTheDocument();

    expect(apiFetch).not.toHaveBeenCalled();
  });
});