'use client';

import { useEffect, useRef } from 'react';
import type { PlatformRealtimeEvent } from '@/types/realtime';

export type RealtimeRefreshOptions = {
  eventTypes?: PlatformRealtimeEvent['type'][];
  enabled?: boolean;
};

function isPlatformRealtimeEvent(value: unknown): value is PlatformRealtimeEvent {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<PlatformRealtimeEvent>;

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.type === 'string' &&
    typeof candidate.occurredAt === 'string' &&
    typeof candidate.payload === 'object'
  );
}

export function useRealtimeRefresh(
  onRefresh: (event: PlatformRealtimeEvent) => void | Promise<void>,
  options: RealtimeRefreshOptions = {}
): void {
  const onRefreshRef = useRef(onRefresh);
  const eventTypesRef = useRef(options.eventTypes);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    eventTypesRef.current = options.eventTypes;
  }, [options.eventTypes]);

  useEffect(() => {
    if (options.enabled === false) {
      return;
    }

    function handleRealtimeEvent(event: Event): void {
      if (!(event instanceof CustomEvent)) {
        return;
      }

      if (!isPlatformRealtimeEvent(event.detail)) {
        return;
      }

      const acceptedEventTypes = eventTypesRef.current;

      if (
        acceptedEventTypes?.length &&
        !acceptedEventTypes.includes(event.detail.type)
      ) {
        return;
      }

      void onRefreshRef.current(event.detail);
    }

    window.addEventListener('therapyhub:realtime-event', handleRealtimeEvent);

    return () => {
      window.removeEventListener(
        'therapyhub:realtime-event',
        handleRealtimeEvent
      );
    };
  }, [options.enabled]);
}