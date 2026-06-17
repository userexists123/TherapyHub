'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Toast } from '@/app/(protected)/_components/Polish';
import { useAuth } from '@/context/AuthContext';
import {
  closeRealtimeSocket,
  getRealtimeSocket,
  joinAppointmentRoom,
  leaveAppointmentRoom,
} from '@/lib/realtime';
import type { PlatformRealtimeEvent } from '@/types/realtime';

type RealtimeConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected';

type RealtimeToast = {
  tone: 'success' | 'info' | 'warning' | 'error';
  message: string;
};

type StoredRealtimeEvent = {
  sessionKey: string;
  event: PlatformRealtimeEvent;
};

type RealtimeConnectionSnapshot = {
  sessionKey: string | null;
  state: Exclude<RealtimeConnectionState, 'idle'>;
};

type RealtimeContextValue = {
  state: RealtimeConnectionState;
  events: PlatformRealtimeEvent[];
  lastEvent: PlatformRealtimeEvent | null;
  clearEvents: () => void;
  joinAppointment: (appointmentId: string) => void;
  leaveAppointment: (appointmentId: string) => void;
};

const RealtimeContext = createContext<RealtimeContextValue | undefined>(
  undefined,
);

function getRealtimeSessionKey(input: {
  userId: string;
  orgId: string;
  membershipId: string;
}): string {
  return `${input.userId}:${input.orgId}:${input.membershipId}`;
}

function getEventToast(event: PlatformRealtimeEvent): RealtimeToast {
  switch (event.type) {
    case 'appointment.requested':
      return {
        tone: 'info',
        message: 'New appointment request received.',
      };

    case 'appointment.confirmed':
      return {
        tone: 'success',
        message: 'Appointment confirmed.',
      };

    case 'appointment.declined':
      return {
        tone: 'warning',
        message: 'Appointment declined.',
      };

    case 'appointment.cancelled':
      return {
        tone: 'warning',
        message: 'Appointment cancelled.',
      };

    case 'appointment.rescheduled':
      return {
        tone: 'info',
        message: 'Appointment rescheduled.',
      };

    case 'appointment.completed':
      return {
        tone: 'success',
        message: 'Appointment completed.',
      };

    case 'availability.changed':
      return {
        tone: 'info',
        message: 'Availability updated.',
      };

    case 'benefit.changed':
      return {
        tone: 'info',
        message: 'Benefit updated.',
      };

    case 'payment.changed':
      return {
        tone: 'info',
        message: 'Payment updated.',
      };

    case 'invite.changed':
      return {
        tone: 'info',
        message: 'Invite updated.',
      };

    case 'notification.created': {
      const payload = event.payload;

      if (
        payload &&
        typeof payload === 'object' &&
        'message' in payload &&
        typeof payload.message === 'string' &&
        payload.message.trim()
      ) {
        return {
          tone: 'info',
          message: payload.message,
        };
      }

      if (
        payload &&
        typeof payload === 'object' &&
        'title' in payload &&
        typeof payload.title === 'string' &&
        payload.title.trim()
      ) {
        return {
          tone: 'info',
          message: payload.title,
        };
      }

      return {
        tone: 'info',
        message: 'New notification received.',
      };
    }

    default:
      return {
        tone: 'info',
        message: 'TherapyHub updated in realtime.',
      };
  }
}

export function RealtimeProvider({
  children,
}: {
  children: ReactNode;
}): React.ReactElement {
  const { user, activeContext } = useAuth();
  const [connectionSnapshot, setConnectionSnapshot] =
    useState<RealtimeConnectionSnapshot>({
      sessionKey: null,
      state: 'connecting',
    });
  const [storedEvents, setStoredEvents] = useState<StoredRealtimeEvent[]>([]);
  const [toast, setToast] = useState<RealtimeToast | null>(null);

  const sessionKey =
    user && activeContext
      ? getRealtimeSessionKey({
          userId: user.id,
          orgId: activeContext.orgId,
          membershipId: activeContext.membershipId,
        })
      : null;

  const visibleEvents = useMemo(() => {
    if (!sessionKey) {
      return [];
    }

    return storedEvents
      .filter((storedEvent) => storedEvent.sessionKey === sessionKey)
      .map((storedEvent) => storedEvent.event);
  }, [sessionKey, storedEvents]);

  const state: RealtimeConnectionState = useMemo(() => {
    if (!sessionKey) {
      return 'idle';
    }

    if (connectionSnapshot.sessionKey !== sessionKey) {
      return 'connecting';
    }

    return connectionSnapshot.state;
  }, [connectionSnapshot, sessionKey]);

  useEffect(() => {
    if (!user || !activeContext || !sessionKey) {
      closeRealtimeSocket();
      return;
    }

    const currentSessionKey = sessionKey;
    const socket = getRealtimeSocket();

    function handleConnect(): void {
      setConnectionSnapshot({
        sessionKey: currentSessionKey,
        state: 'connected',
      });
    }

    function handleDisconnect(): void {
      setConnectionSnapshot({
        sessionKey: currentSessionKey,
        state: 'disconnected',
      });
    }

    function handleConnectError(): void {
      setConnectionSnapshot({
        sessionKey: currentSessionKey,
        state: 'disconnected',
      });
    }

    function handleEvent(event: PlatformRealtimeEvent): void {
      setStoredEvents((current) =>
        [
          {
            sessionKey: currentSessionKey,
            event,
          },
          ...current,
        ].slice(0, 50),
      );
      setToast(getEventToast(event));

      window.dispatchEvent(
        new CustomEvent('therapyhub:realtime-event', {
          detail: event,
        }),
      );
    }

    function handleAppointmentJoinError(payload: {
      appointmentId: string;
      code: 'APPOINTMENT_ROOM_FORBIDDEN' | 'APPOINTMENT_ROOM_NOT_FOUND';
    }): void {
      setToast({
        tone: 'warning',
        message:
          payload.code === 'APPOINTMENT_ROOM_NOT_FOUND'
            ? 'That appointment could not be found.'
            : 'You do not have access to that appointment room.',
      });
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('platform:event', handleEvent);
    socket.on('appointment:join:error', handleAppointmentJoinError);

    if (socket.connected) {
      handleConnect();
    } else {
      socket.connect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('platform:event', handleEvent);
      socket.off('appointment:join:error', handleAppointmentJoinError);
    };
  }, [activeContext, sessionKey, user]);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setToast(null);
    }, 5000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [toast]);

  const clearEvents = useCallback(() => {
    if (!sessionKey) {
      setStoredEvents([]);
      return;
    }

    setStoredEvents((current) =>
      current.filter((storedEvent) => storedEvent.sessionKey !== sessionKey),
    );
  }, [sessionKey]);

  const joinAppointment = useCallback(
    (appointmentId: string) => {
      if (!sessionKey) {
        return;
      }

      joinAppointmentRoom(appointmentId);
    },
    [sessionKey],
  );

  const leaveAppointment = useCallback(
    (appointmentId: string) => {
      if (!sessionKey) {
        return;
      }

      leaveAppointmentRoom(appointmentId);
    },
    [sessionKey],
  );

  const value = useMemo<RealtimeContextValue>(
    () => ({
      state,
      events: visibleEvents,
      lastEvent: visibleEvents[0] ?? null,
      clearEvents,
      joinAppointment,
      leaveAppointment,
    }),
    [clearEvents, joinAppointment, leaveAppointment, state, visibleEvents],
  );

  return (
    <RealtimeContext.Provider value={value}>
      {children}

      {toast ? (
        <Toast
          tone={toast.tone}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </RealtimeContext.Provider>
  );
}

export function useRealtime(): RealtimeContextValue {
  const context = useContext(RealtimeContext);

  if (!context) {
    throw new Error('useRealtime must be used within RealtimeProvider.');
  }

  return context;
}