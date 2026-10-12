import React, { useState } from 'react';
import {
  act,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import type { PlatformRealtimeEvent } from '@/types/realtime';

function createAppointmentEvent(
  type: Extract<
    PlatformRealtimeEvent['type'],
    | 'appointment.requested'
    | 'appointment.confirmed'
    | 'appointment.declined'
    | 'appointment.cancelled'
    | 'appointment.completed'
    | 'appointment.rescheduled'
  > = 'appointment.confirmed'
): PlatformRealtimeEvent {
  return {
    id: 'event_1',
    type,
    occurredAt: '2026-07-13T10:00:00.000Z',
    actor: {
      userId: 'user_1',
      membershipId: 'membership_1',
      orgId: 'org_1',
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
  } as PlatformRealtimeEvent;
}

function createBenefitEvent(): PlatformRealtimeEvent {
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

function dispatchRealtimeEvent(
  event: PlatformRealtimeEvent
): void {
  window.dispatchEvent(
    new CustomEvent('therapyhub:realtime-event', {
      detail: event,
    })
  );
}

function RefreshProbe({
  eventTypes,
  enabled = true,
}: {
  eventTypes?: PlatformRealtimeEvent['type'][];
  enabled?: boolean;
}): React.ReactElement {
  const [count, setCount] = useState(0);
  const [lastType, setLastType] = useState('none');

  useRealtimeRefresh(
    (event) => {
      setCount((current) => current + 1);
      setLastType(event.type);
    },
    {
      eventTypes,
      enabled,
    }
  );

  return (
    <div>
      <p>count:{count}</p>
      <p>last:{lastType}</p>
    </div>
  );
}

describe('useRealtimeRefresh', () => {
  it('runs the refresh callback for realtime events', async () => {
    render(<RefreshProbe />);

    act(() => {
      dispatchRealtimeEvent(createAppointmentEvent());
    });

    await waitFor(() => {
      expect(
        screen.getByText('count:1')
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText('last:appointment.confirmed')
    ).toBeInTheDocument();
  });

  it('filters events by event type', async () => {
    render(
      <RefreshProbe
        eventTypes={['benefit.changed']}
      />
    );

    act(() => {
      dispatchRealtimeEvent(
        createAppointmentEvent('appointment.confirmed')
      );
    });

    expect(
      screen.getByText('count:0')
    ).toBeInTheDocument();

    expect(
      screen.getByText('last:none')
    ).toBeInTheDocument();

    act(() => {
      dispatchRealtimeEvent(createBenefitEvent());
    });

    await waitFor(() => {
      expect(
        screen.getByText('count:1')
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText('last:benefit.changed')
    ).toBeInTheDocument();
  });

  it('does nothing when disabled', async () => {
    render(<RefreshProbe enabled={false} />);

    act(() => {
      dispatchRealtimeEvent(createAppointmentEvent());
    });

    await waitFor(() => {
      expect(
        screen.getByText('count:0')
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText('last:none')
    ).toBeInTheDocument();
  });
});