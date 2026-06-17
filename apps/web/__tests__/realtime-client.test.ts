const fakeSocket = {
  emit: jest.fn(),
  disconnect: jest.fn(),
  removeAllListeners: jest.fn(),
};

const ioMock = jest.fn(
  (_url?: string, _options?: Record<string, unknown>) => fakeSocket
);

jest.mock('socket.io-client', () => ({
  io: (url?: string, options?: Record<string, unknown>) =>
    ioMock(url, options),
}));

describe('realtime client', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_API_URL = 'https://api.example.com';
  });

  it('creates a credentialed Socket.IO client with the API URL', async () => {
    const { getRealtimeSocket } = await import('@/lib/realtime');

    getRealtimeSocket();

    expect(ioMock).toHaveBeenCalledWith('https://api.example.com', {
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

  it('reuses the same socket instance', async () => {
    const { getRealtimeSocket } = await import('@/lib/realtime');

    const first = getRealtimeSocket();
    const second = getRealtimeSocket();

    expect(first).toBe(second);
    expect(ioMock).toHaveBeenCalledTimes(1);
  });

  it('emits appointment room join and leave events', async () => {
    const { joinAppointmentRoom, leaveAppointmentRoom } = await import(
      '@/lib/realtime'
    );

    joinAppointmentRoom('appointment_1');
    leaveAppointmentRoom('appointment_1');

    expect(fakeSocket.emit).toHaveBeenCalledWith(
      'appointment:join',
      'appointment_1'
    );
    expect(fakeSocket.emit).toHaveBeenCalledWith(
      'appointment:leave',
      'appointment_1'
    );
  });
});