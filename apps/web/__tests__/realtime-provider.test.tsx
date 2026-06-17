import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import {
  RealtimeProvider,
  useRealtime,
} from '@/components/Realtime/RealtimeProvider';
import type { PlatformRealtimeEvent } from '@/types/realtime';

type Handler = (...args: unknown[]) => void;

type MockSocket = {
  connected: boolean;
  connect: jest.Mock<void, []>;
  disconnect: jest.Mock<void, []>;
  removeAllListeners: jest.Mock<void, []>;
  emit: jest.Mock<void, [string, string]>;
  on: jest.Mock<MockSocket, [string, Handler]>;
  off: jest.Mock<MockSocket, [string, Handler]>;
};

const handlers = new Map<string, Handler>();

const connect = jest.fn<void, []>();
const disconnect = jest.fn<void, []>();
const removeAllListeners = jest.fn<void, []>();
const emit = jest.fn<void, [string, string]>();

let socket: MockSocket;

socket = {
  connected: false,
  connect,
  disconnect,
  removeAllListeners,
  emit,
  on: jest.fn<MockSocket, [string, Handler]>((event, handler) => {
    handlers.set(event, handler);
    return socket;
  }),
  off: jest.fn<MockSocket, [string, Handler]>((event, handler) => {
    const currentHandler = handlers.get(event);

    if (currentHandler === handler) {
      handlers.delete(event);
    }

    return socket;
  }),
};

jest.mock('socket.io-client', () => ({
  io: jest.fn(() => socket),
}));

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(() => ({
    user: {
      id: 'user_1',
      email: 'user@example.com',
      isPlatformAdmin: false,
      emailVerifiedAt: '2026-01-01T00:00:00.000Z',
    },
    activeContext: {
      orgId: 'org_1',
      membershipId: 'membership_1',
      kind: 'consumer_org',
      category: 'company',
      roles: ['OrgAdmin', 'Member'],
    },
    loading: false,
  })),
}));

function RealtimeProbe(): React.ReactElement {
  const realtime = useRealtime();

  return (
    <div>
      <p>state:{realtime.state}</p>
      <p>events:{realtime.events.length}</p>
      <p>last:{realtime.lastEvent?.type ?? 'none'}</p>
    </div>
  );
}

function renderRealtimeProvider(): void {
  render(
    <RealtimeProvider>
      <RealtimeProbe />
    </RealtimeProvider>
  );
}

function createAppointmentConfirmedEvent(): PlatformRealtimeEvent {
  return {
    id: 'event_1',
    type: 'appointment.confirmed',
    occurredAt: '2026-07-13T10:00:00.000Z',
    actor: {
      userId: 'therapist_user_1',
      membershipId: 'therapist_membership_1',
      orgId: 'provider_org_1',
    },
    payload: {
      appointmentId: 'appointment_1',
      providerOrgId: 'provider_org_1',
      therapistId: 'therapist_1',
      recipientUserId: 'user_1',
      recipientMembershipId: 'member_membership_1',
      sponsorOrgId: null,
      status: 'confirmed',
      startsAt: '2026-07-13T10:00:00.000Z',
      endsAt: '2026-07-13T11:00:00.000Z',
    },
  };
}

function createBenefitChangedEvent(): PlatformRealtimeEvent {
  return {
    id: 'event_2',
    type: 'benefit.changed',
    occurredAt: '2026-07-13T10:00:00.000Z',
    actor: {
      userId: null,
      membershipId: 'member_membership_1',
      orgId: 'consumer_org_1',
    },
    payload: {
      orgId: 'consumer_org_1',
      enrollmentId: 'enrollment_1',
      programId: 'program_1',
      memberMembershipId: 'member_membership_1',
      appointmentId: 'appointment_1',
      eventType: 'quota_consumed',
    },
  };
}

describe('RealtimeProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    handlers.clear();
    socket.connected = false;
    process.env.NEXT_PUBLIC_API_URL = 'https://api.example.com';
  });

  it('connects when an authenticated active context exists', async () => {
    renderRealtimeProvider();

    await waitFor(() => {
      expect(connect).toHaveBeenCalled();
    });

    expect(screen.getByText('state:connecting')).toBeInTheDocument();
  });

  it('stores platform events and shows a toast', async () => {
    renderRealtimeProvider();

    const platformEventHandler = handlers.get('platform:event');
    expect(platformEventHandler).toBeDefined();

    await act(async () => {
      platformEventHandler?.(createAppointmentConfirmedEvent());
    });

    await waitFor(() => {
      expect(screen.getByText('events:1')).toBeInTheDocument();
    });

    expect(screen.getByText('last:appointment.confirmed')).toBeInTheDocument();
    expect(screen.getByText('Appointment confirmed.')).toBeInTheDocument();
  });

  it('dispatches a browser event for page-level refresh hooks', async () => {
    const listener = jest.fn<void, [Event]>();

    window.addEventListener('therapyhub:realtime-event', listener);

    renderRealtimeProvider();

    const platformEventHandler = handlers.get('platform:event');
    expect(platformEventHandler).toBeDefined();

    const event = createBenefitChangedEvent();

    await act(async () => {
      platformEventHandler?.(event);
    });

    await waitFor(() => {
      expect(listener).toHaveBeenCalledTimes(1);
    });

    const customEvent = listener.mock.calls[0][0] as CustomEvent;
    expect(customEvent.detail).toEqual(event);

    window.removeEventListener('therapyhub:realtime-event', listener);
  });
});