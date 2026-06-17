'use client';

import { io, type Socket } from 'socket.io-client';
import type { PlatformRealtimeEvent } from '@/types/realtime';

type ServerToClientEvents = {
  'platform:event': (event: PlatformRealtimeEvent) => void;
  'appointment:join:error': (payload: {
    appointmentId: string;
    code: 'APPOINTMENT_ROOM_FORBIDDEN' | 'APPOINTMENT_ROOM_NOT_FOUND';
  }) => void;
};

type ClientToServerEvents = {
  'appointment:join': (appointmentId: string) => void;
  'appointment:leave': (appointmentId: string) => void;
};

let socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
let socketApiUrl: string | null = null;

function getRealtimeApiUrl(): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiUrl) {
    throw new Error('NEXT_PUBLIC_API_URL is required for realtime connections.');
  }

  return apiUrl;
}

export function getRealtimeSocket(): Socket<
  ServerToClientEvents,
  ClientToServerEvents
> {
  const apiUrl = getRealtimeApiUrl();

  if (!socket || socketApiUrl !== apiUrl) {
    if (socket) {
      socket.removeAllListeners();
      socket.disconnect();
    }

    socket = io(apiUrl, {
      path: '/socket.io',
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 750,
      reconnectionDelayMax: 5000,
    });

    socketApiUrl = apiUrl;
  }

  return socket;
}

export function closeRealtimeSocket(): void {
  if (!socket) {
    return;
  }

  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
  socketApiUrl = null;
}

export function joinAppointmentRoom(appointmentId: string): void {
  getRealtimeSocket().emit('appointment:join', appointmentId);
}

export function leaveAppointmentRoom(appointmentId: string): void {
  getRealtimeSocket().emit('appointment:leave', appointmentId);
}