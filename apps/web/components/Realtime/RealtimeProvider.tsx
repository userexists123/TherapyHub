'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Toast } from '@/app/(protected)/_components/Polish';
import { useAuth } from '@/context/AuthContext';
import { closeRealtimeSocket, getRealtimeSocket } from '@/lib/realtime';
import type {
  PlatformRealtimeEvent,
  RealtimeConnectionState,
} from '@/types/realtime';

type ToastState = {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  message: string;
};

type RealtimeContextValue = {
  state: RealtimeConnectionState;
  lastEvent: PlatformRealtimeEvent | null;
  events: PlatformRealtimeEvent[];
  clearEvents: () => void;
};

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

function getEventToast(event: PlatformRealtimeEvent): ToastState | null {
  switch (event.type) {
    case 'notification.created': {
      const payload = event.payload as {
        message: string;
        tone?: ToastState['tone'];
      };

      return {
        id: event.id,
        tone: payload.tone ?? 'info',
        message: payload.message,
      };
    }

    case 'appointment.requested':
      return {
        id: event.id,
        tone: 'success',
        message: 'Appointment request sent.',
      };

    case 'appointment.confirmed':
      return {
        id: event.id,
        tone: 'success',
        message: 'Appointment confirmed.',
      };

    case 'appointment.declined':
      return {
        id: event.id,
        tone: 'warning',
        message: 'Appointment declined.',
      };

    case 'appointment.cancelled':
      return {
        id: event.id,
        tone: 'info',
        message: 'Appointment cancelled.',
      };

    case 'appointment.completed':
      return {
        id: event.id,
        tone: 'success',
        message: 'Appointment marked complete.',
      };

    case 'appointment.rescheduled':
      return {
        id: event.id,
        tone: 'info',
        message: 'Appointment rescheduled.',
      };

    case 'availability.changed':
      return {
        id: event.id,
        tone: 'info',
        message: 'Availability changed.',
      };

    case 'benefit.changed':
      return {
        id: event.id,
        tone: 'info',
        message: 'Benefit information updated.',
      };

    case 'payment.changed':
      return {
        id: event.id,
        tone: 'info',
        message: 'Payment status updated.',
      };

    case 'invite.changed':
      return {
        id: event.id,
        tone: 'info',
        message: 'Invite status updated.',
      };

    default:
      return null;
  }
}

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { user, activeContext, loading } = useAuth();
  const [state, setState] = useState<RealtimeConnectionState>('idle');
  const [events, setEvents] = useState<PlatformRealtimeEvent[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);

  const clearEvents = useCallback(() => {
    setEvents([]);
  }, []);

  useEffect(() => {
    if (loading) {
      return;
    }

    if (!user || !activeContext) {
      closeRealtimeSocket();
      setState('idle');
      setEvents([]);
      return;
    }

    const socket = getRealtimeSocket();

    function handleConnect(): void {
      setState('connected');
    }

    function handleDisconnect(): void {
      setState('disconnected');
    }

    function handleConnectError(): void {
      setState('error');
    }

    function handleEvent(event: PlatformRealtimeEvent): void {
      setEvents((current) => [event, ...current].slice(0, 25));
      setToast(getEventToast(event));

      window.dispatchEvent(
        new CustomEvent('therapyhub:realtime-event', {
          detail: event,
        })
      );
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('platform:event', handleEvent);

    setState(socket.connected ? 'connected' : 'connecting');
    socket.connect();

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('platform:event', handleEvent);
    };
  }, [activeContext, activeContext?.membershipId, loading, user]);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = window.setTimeout(() => {
      setToast(null);
    }, 5000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [toast]);

  const value = useMemo<RealtimeContextValue>(
    () => ({
      state,
      lastEvent: events[0] ?? null,
      events,
      clearEvents,
    }),
    [clearEvents, events, state]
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
  const value = useContext(RealtimeContext);

  if (!value) {
    throw new Error('useRealtime must be used inside RealtimeProvider');
  }

  return value;
}