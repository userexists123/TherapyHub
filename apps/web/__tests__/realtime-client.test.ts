import { io } from 'socket.io-client';
import {
  closeRealtimeSocket,
  getRealtimeSocket,
  joinAppointmentRoom,
  leaveAppointmentRoom,
} from '@/lib/realtime';

const connect = jest.fn<void, []>();
const disconnect = jest.fn<void, []>();
const removeAllListeners = jest.fn<void, []>();
const emit = jest.fn<void, [string, string]>();

const socket = {
  connect,
  disconnect,
  removeAllListeners,
  emit,
};

jest.mock('socket.io-client', () => ({
  io: jest.fn(() => socket),
}));

describe('realtime socket client', () => {
  const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_API_URL = 'https://api.example.com';
    closeRealtimeSocket();
  });

  afterEach(() => {
    closeRealtimeSocket();
    process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
  });

  it('creates a singleton socket with production-safe options', () => {
    const firstSocket = getRealtimeSocket();
    const secondSocket = getRealtimeSocket();

    expect(firstSocket).toBe(secondSocket);
    expect(io).toHaveBeenCalledTimes(1);
    expect(io).toHaveBeenCalledWith('https://api.example.com', {
      path: '/socket.io',
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 750,
      reconnectionDelayMax: 5000,
    });
  });

  it('recreates the singleton when the API URL changes', () => {
    getRealtimeSocket();

    process.env.NEXT_PUBLIC_API_URL = 'https://api-two.example.com';

    getRealtimeSocket();

    expect(removeAllListeners).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(io).toHaveBeenCalledTimes(2);
    expect(io).toHaveBeenLastCalledWith('https://api-two.example.com', {
      path: '/socket.io',
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 750,
      reconnectionDelayMax: 5000,
    });
  });

  it('throws a clear error when NEXT_PUBLIC_API_URL is missing', () => {
    delete process.env.NEXT_PUBLIC_API_URL;

    expect(() => getRealtimeSocket()).toThrow(
      'NEXT_PUBLIC_API_URL is required for realtime connections.',
    );
  });

  it('closes and resets the singleton socket', () => {
    getRealtimeSocket();

    closeRealtimeSocket();

    expect(removeAllListeners).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('emits appointment room join and leave events', () => {
    joinAppointmentRoom('appointment_1');
    leaveAppointmentRoom('appointment_1');

    expect(emit).toHaveBeenNthCalledWith(
      1,
      'appointment:join',
      'appointment_1',
    );
    expect(emit).toHaveBeenNthCalledWith(
      2,
      'appointment:leave',
      'appointment_1',
    );
  });
});