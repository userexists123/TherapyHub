import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import TherapistsPage from '../app/(protected)/therapists/page';
import { apiFetch, ApiError } from '../lib/api';

jest.mock('../lib/api', () => ({
  apiFetch: jest.fn(),
  ApiError: class ApiError extends Error {
    status: number;
    code?: string;
    data: unknown;

    constructor(status: number, message: string, data: unknown = {}, code?: string) {
      super(message);
      this.status = status;
      this.code = code;
      this.data = data;
    }
  },
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: jest.fn(() => ({
    activeContext: {
      orgId: 'consumer-org-1',
      membershipId: 'consumer-membership-1',
      kind: 'consumer_org',
      category: 'company',
      roles: ['Member'],
    },
    orgContext: null,
  })),
}));

jest.mock('../lib/context-capabilities', () => ({
  getContextCapabilities: jest.fn(() => ({
    findTherapists: true,
  })),
}));

jest.mock('../lib/error-messages', () => ({
  getErrorMessage: jest.fn((code?: string, fallback = 'Something went wrong.') => {
    if (code === 'BENEFIT_QUOTA_EXHAUSTED') {
      return 'Your organization benefit quota is exhausted. You can still book personally.';
    }

    return fallback;
  }),
}));

const mockedApiFetch = jest.mocked(apiFetch);

const morningSlot = {
  id: 'slot-morning',
  orgId: 'provider-org-1',
  therapistId: 'therapist-1',
  startsAt: '2026-06-20T04:30:00.000Z',
  endsAt: '2026-06-20T05:30:00.000Z',
  sessionMode: 'virtual',
  createdAt: '2026-06-13T00:00:00.000Z',
  updatedAt: '2026-06-13T00:00:00.000Z',
};

const eveningSlot = {
  id: 'slot-evening',
  orgId: 'provider-org-2',
  therapistId: 'therapist-2',
  startsAt: '2026-06-20T13:30:00.000Z',
  endsAt: '2026-06-20T14:30:00.000Z',
  sessionMode: 'hybrid',
  createdAt: '2026-06-13T00:00:00.000Z',
  updatedAt: '2026-06-13T00:00:00.000Z',
};

const therapistDiscoveryResponse = {
  ok: true,
  therapists: [
    {
      id: 'therapist-1',
      orgId: 'provider-org-1',
      membershipId: 'provider-membership-1',
      fullName: 'Dr. Anaya Rao',
      bio: 'Supports anxiety, workplace stress, and burnout.',
      specialties: ['Anxiety', 'Stress'],
      languages: ['English', 'Hindi'],
      sessionMode: 'virtual',
      city: 'Bengaluru',
      location: 'Indiranagar, Bengaluru',
      isActive: true,
      createdAt: '2026-06-13T00:00:00.000Z',
      updatedAt: '2026-06-13T00:00:00.000Z',
      organizationName: 'Calm Clinic',
      organizationType: 'clinic',
      organizationKind: 'provider_org',
      matchingAvailabilitySlots: [morningSlot],
      earliestAvailabilityAt: morningSlot.startsAt,
    },
    {
      id: 'therapist-2',
      orgId: 'provider-org-2',
      membershipId: 'provider-membership-2',
      fullName: 'Dr. Zoya Menon',
      bio: 'Relationship and family therapy.',
      specialties: ['Relationships'],
      languages: ['English', 'Malayalam'],
      sessionMode: 'hybrid',
      city: 'Kochi',
      location: 'Marine Drive, Kochi',
      isActive: true,
      createdAt: '2026-06-13T00:00:00.000Z',
      updatedAt: '2026-06-13T00:00:00.000Z',
      organizationName: 'Zoya Therapy',
      organizationType: 'solo',
      organizationKind: 'solo_provider',
      matchingAvailabilitySlots: [eveningSlot],
      earliestAvailabilityAt: eveningSlot.startsAt,
    },
  ],
  pagination: {
    page: 1,
    pageSize: 12,
    total: 2,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  },
  sort: 'relevance',
  filters: {
    q: null,
    specialty: null,
    language: null,
    sessionMode: null,
    providerType: null,
    city: null,
    date: null,
    timeOfDay: null,
    availabilityOnly: false,
  },
};

const paginatedDiscoveryResponse = {
  ...therapistDiscoveryResponse,
  therapists: [therapistDiscoveryResponse.therapists[0]],
  pagination: {
    page: 1,
    pageSize: 6,
    total: 7,
    totalPages: 2,
    hasNextPage: true,
    hasPreviousPage: false,
  },
};

const secondPageDiscoveryResponse = {
  ...therapistDiscoveryResponse,
  therapists: [therapistDiscoveryResponse.therapists[1]],
  pagination: {
    page: 2,
    pageSize: 6,
    total: 7,
    totalPages: 2,
    hasNextPage: false,
    hasPreviousPage: true,
  },
};

function arrangeDefaultApi() {
  mockedApiFetch.mockImplementation(async (url: string, options?: RequestInit) => {
    if (url.startsWith('/therapists/suggestions')) {
      return {
        ok: true,
        suggestions: [
          {
            id: 'therapist:dr-anaya-rao:0',
            type: 'therapist',
            label: 'Dr. Anaya Rao',
            value: 'Dr. Anaya Rao',
            providerName: 'Calm Clinic',
          },
          {
            id: 'specialty:anxiety:1',
            type: 'specialty',
            label: 'Anxiety',
            value: 'Anxiety',
          },
        ],
      };
    }

    if (url.startsWith('/therapists')) {
      return therapistDiscoveryResponse;
    }

    if (url === '/appointments' && options?.method === 'POST') {
      return {
        ok: true,
        appointment: {
          id: 'appointment-1',
        },
      };
    }

    throw new Error(`Unhandled request: ${url}`);
  });
}

describe('TherapistsPage discovery and booking', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();

    const { getContextCapabilities } = jest.requireMock('../lib/context-capabilities');

    getContextCapabilities.mockReturnValue({
      findTherapists: true,
    });

    arrangeDefaultApi();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders advanced filters and loads therapist discovery results', async () => {
    render(<TherapistsPage />);

    expect(screen.getByRole('heading', { name: 'Find Therapists' })).toBeInTheDocument();

    expect(
      screen.getByLabelText('Search by therapist, provider, specialty, language, or city'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Specialty')).toBeInTheDocument();
    expect(screen.getByLabelText('Language')).toBeInTheDocument();
    expect(screen.getByLabelText('Session mode')).toBeInTheDocument();
    expect(screen.getByLabelText('Provider type')).toBeInTheDocument();
    expect(screen.getByLabelText('City / location')).toBeInTheDocument();
    expect(screen.getByLabelText('Date')).toBeInTheDocument();
    expect(screen.getByLabelText('Time of day')).toBeInTheDocument();
    expect(screen.getByLabelText('Results per page')).toBeInTheDocument();

    expect(await screen.findByText('Dr. Anaya Rao')).toBeInTheDocument();
    expect(screen.getByText('Calm Clinic')).toBeInTheDocument();
    expect(screen.getByText('Dr. Zoya Menon')).toBeInTheDocument();
    expect(screen.getByText('Zoya Therapy')).toBeInTheDocument();

    expect(mockedApiFetch).toHaveBeenCalledWith(
      expect.stringContaining('/therapists?sort=relevance&page=1&pageSize=12'),
      { method: 'GET' },
    );
  });

  it('builds cache-friendly query strings for specialty, language, session mode, provider type, city, date, time of day, availability, and sort', async () => {
    render(<TherapistsPage />);

    await screen.findByText('Dr. Anaya Rao');

    fireEvent.change(screen.getByLabelText('Specialty'), {
      target: { value: 'Anxiety' },
    });

    fireEvent.change(screen.getByLabelText('Language'), {
      target: { value: 'Hindi' },
    });

    fireEvent.change(screen.getByLabelText('Session mode'), {
      target: { value: 'virtual' },
    });

    fireEvent.change(screen.getByLabelText('Provider type'), {
      target: { value: 'provider_org' },
    });

    fireEvent.change(screen.getByLabelText('City / location'), {
      target: { value: 'Bengaluru' },
    });

    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2026-06-20' },
    });

    fireEvent.change(screen.getByLabelText('Time of day'), {
      target: { value: 'morning' },
    });

    fireEvent.click(screen.getByLabelText('Show available therapists only'));

    fireEvent.change(screen.getByLabelText('Sort'), {
      target: { value: 'earliest_availability' },
    });

    await waitFor(() => {
      const therapistCalls = mockedApiFetch.mock.calls
        .map(([url]) => String(url))
        .filter((url) => url.startsWith('/therapists?'));

      expect(therapistCalls[therapistCalls.length - 1]).toContain(
        'sort=earliest_availability',
      );
    });

    const therapistCalls = mockedApiFetch.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('/therapists?'));

    const latestUrl = therapistCalls[therapistCalls.length - 1];

    expect(latestUrl).toContain('specialty=Anxiety');
    expect(latestUrl).toContain('language=Hindi');
    expect(latestUrl).toContain('sessionMode=virtual');
    expect(latestUrl).toContain('providerType=provider_org');
    expect(latestUrl).toContain('city=Bengaluru');
    expect(latestUrl).toContain('date=2026-06-20');
    expect(latestUrl).toContain('timeZoneOffsetMinutes=');
    expect(latestUrl).toContain('timeOfDay=morning');
    expect(latestUrl).toContain('availabilityOnly=true');
    expect(latestUrl).toContain('sort=earliest_availability');
    expect(latestUrl).toContain('page=1');
    expect(latestUrl).toContain('pageSize=12');
  });

  it('loads debounced search suggestions request for typed discovery queries', async () => {
    jest.useFakeTimers();

    render(<TherapistsPage />);

    await screen.findByText('Dr. Anaya Rao');

    const searchInput = screen.getByLabelText(
      'Search by therapist, provider, specialty, language, or city',
    );

    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, {
      target: { value: 'ana' },
    });

    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(mockedApiFetch).toHaveBeenCalledWith('/therapists/suggestions?q=ana', {
        method: 'GET',
      });
    });

    expect(searchInput).toHaveValue('ana');
  });

  it('supports pagination and requests the next page without resetting filters', async () => {
    mockedApiFetch.mockImplementation(async (url: string) => {
      if (url.includes('page=2') && url.includes('pageSize=6')) {
        return secondPageDiscoveryResponse;
      }

      if (url.includes('page=1') && url.includes('pageSize=6')) {
        return paginatedDiscoveryResponse;
      }

      if (url.startsWith('/therapists?')) {
        return therapistDiscoveryResponse;
      }

      return {
        ok: true,
        suggestions: [],
      };
    });

    render(<TherapistsPage />);

    await screen.findByText('Dr. Anaya Rao');

    fireEvent.change(screen.getByLabelText('Results per page'), {
      target: { value: '6' },
    });

    await screen.findByText('Page 1 of 2');

    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => {
      const therapistCalls = mockedApiFetch.mock.calls
        .map(([url]) => String(url))
        .filter((url) => url.startsWith('/therapists?'));

      const latestUrl = therapistCalls[therapistCalls.length - 1];

      expect(latestUrl).toContain('page=2');
      expect(latestUrl).toContain('pageSize=6');
    });

    expect(await screen.findByText('Dr. Zoya Menon')).toBeInTheDocument();
  });

  it('requests a personal booking and removes the booked slot from the visible result', async () => {
    render(<TherapistsPage />);

    await screen.findByText('Dr. Anaya Rao');

    const anayaCard = screen.getByText('Dr. Anaya Rao').closest('article');

    expect(anayaCard).not.toBeNull();

    const card = within(anayaCard as HTMLElement);
    const requestButton = card.getByRole('button', { name: 'Request slot' });

    fireEvent.click(requestButton);

    await waitFor(() => {
      expect(mockedApiFetch).toHaveBeenCalledWith('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          therapistId: 'therapist-1',
          availabilitySlotId: 'slot-morning',
          startsAt: morningSlot.startsAt,
          endsAt: morningSlot.endsAt,
          sessionMode: morningSlot.sessionMode,
          bookingFundingType: 'PERSONAL',
        }),
      });
    });

    expect(
      await screen.findByText(
        'Personal booking request sent. Appointment appointment-1 is pending provider confirmation.',
      ),
    ).toBeInTheDocument();

    expect(
      card.getByText('No matching slots are currently available for these filters.'),
    ).toBeInTheDocument();
  });

  it('lets the user explicitly choose organization benefit funding for a booking request', async () => {
    render(<TherapistsPage />);

    await screen.findByText('Dr. Anaya Rao');

    const anayaCard = screen.getByText('Dr. Anaya Rao').closest('article');

    expect(anayaCard).not.toBeNull();

    const card = within(anayaCard as HTMLElement);

    fireEvent.change(card.getByLabelText('Booking funding type'), {
      target: { value: 'ORG_BENEFIT' },
    });

    fireEvent.click(card.getByRole('button', { name: 'Request slot' }));

    await waitFor(() => {
      expect(mockedApiFetch).toHaveBeenCalledWith('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          therapistId: 'therapist-1',
          availabilitySlotId: 'slot-morning',
          startsAt: morningSlot.startsAt,
          endsAt: morningSlot.endsAt,
          sessionMode: morningSlot.sessionMode,
          bookingFundingType: 'ORG_BENEFIT',
        }),
      });
    });

    expect(
      await screen.findByText(
        'Booking request sent using organization benefit. Appointment appointment-1 is pending provider confirmation.',
      ),
    ).toBeInTheDocument();
  });

  it('shows exhausted quota messaging while still allowing personal booking afterward', async () => {
    mockedApiFetch.mockImplementation(async (url: string, options?: RequestInit) => {
      if (url.startsWith('/therapists')) {
        return therapistDiscoveryResponse;
      }

      if (url === '/appointments' && options?.method === 'POST') {
        const body = JSON.parse(String(options.body ?? '{}')) as {
          bookingFundingType?: string;
        };

        if (body.bookingFundingType === 'ORG_BENEFIT') {
          throw new ApiError(
            409,
            'Benefit quota exhausted.',
            {},
            'BENEFIT_QUOTA_EXHAUSTED',
          );
        }

        return {
          ok: true,
          appointment: {
            id: 'appointment-personal-1',
          },
        };
      }

      return {
        ok: true,
        suggestions: [],
      };
    });

    render(<TherapistsPage />);

    await screen.findByText('Dr. Anaya Rao');

    const anayaCard = screen.getByText('Dr. Anaya Rao').closest('article');

    expect(anayaCard).not.toBeNull();

    const card = within(anayaCard as HTMLElement);
    const fundingSelect = card.getByLabelText('Booking funding type');

    fireEvent.change(fundingSelect, {
      target: { value: 'ORG_BENEFIT' },
    });

    fireEvent.click(card.getByRole('button', { name: 'Request slot' }));

    expect(
      await screen.findByText(
        'Your organization benefit quota is exhausted. You can still book personally.',
      ),
    ).toBeInTheDocument();

    fireEvent.change(fundingSelect, {
      target: { value: 'PERSONAL' },
    });

    fireEvent.click(card.getByRole('button', { name: 'Request slot' }));

    expect(
      await screen.findByText(
        'Personal booking request sent. Appointment appointment-personal-1 is pending provider confirmation.',
      ),
    ).toBeInTheDocument();
  });

  it('shows a permission-safe empty state when the current context cannot discover therapists', () => {
    const { getContextCapabilities } = jest.requireMock('../lib/context-capabilities');

    getContextCapabilities.mockReturnValue({
      findTherapists: false,
    });

    render(<TherapistsPage />);

    expect(
      screen.getByText('Therapist discovery is available to service-recipient contexts.'),
    ).toBeInTheDocument();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });
});