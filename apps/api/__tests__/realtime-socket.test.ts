import type { RequestHandler } from 'express';
import type { Server as HttpServer } from 'http';

const mockedCreateAdapter = jest.fn(
  (_pubClient: unknown, _subClient: unknown) => 'redis-adapter'
);

jest.mock('@socket.io/redis-adapter', () => ({
  createAdapter: (pubClient: unknown, subClient: unknown) =>
    mockedCreateAdapter(pubClient, subClient),
}));

type FakeRedisClient = {
  duplicate: jest.Mock<FakeRedisClient, []>;
  on: jest.Mock<void, [string, (err: Error) => void]>;
  connect: jest.Mock<Promise<void>, []>;
};

const redisClients: FakeRedisClient[] = [];

function createFakeRedisClient(): FakeRedisClient {
  const client: FakeRedisClient = {
    duplicate: jest.fn(() => {
      const duplicate = createFakeRedisClient();
      redisClients.push(duplicate);
      return duplicate;
    }),
    on: jest.fn(),
    connect: jest.fn(async () => undefined),
  };

  return client;
}

const mockedCreateClient = jest.fn((_options?: unknown) => {
  const client = createFakeRedisClient();
  redisClients.push(client);
  return client;
});

jest.mock('redis', () => ({
  createClient: (options?: unknown) => mockedCreateClient(options),
}));

const mockedGetAppointmentByIdGlobal = jest.fn();
const mockedGetTherapistByMembershipId = jest.fn();

jest.mock('../src/models/appointment.model', () => ({
  getAppointmentByIdGlobal: (appointmentId: string) =>
    mockedGetAppointmentByIdGlobal(appointmentId),
}));

jest.mock('../src/models/therapist.model', () => ({
  getTherapistByMembershipId: (orgId: string, membershipId: string) =>
    mockedGetTherapistByMembershipId(orgId, membershipId),
}));

type FakeSocketHandler = (...args: unknown[]) => void;

class FakeSocket {
  request: {
    session: unknown;
  };

  data: Record<string, unknown> = {};

  rooms = new Set<string>();

  handlers = new Map<string, FakeSocketHandler>();

  join = jest.fn((room: string) => {
    this.rooms.add(room);
  });

  leave = jest.fn((room: string) => {
    this.rooms.delete(room);
  });

  emit = jest.fn();

  on = jest.fn((event: string, handler: FakeSocketHandler) => {
    this.handlers.set(event, handler);
  });

  constructor(session: unknown) {
    this.request = { session };
  }

  trigger(event: string, ...args: unknown[]) {
    const handler = this.handlers.get(event);

    if (!handler) {
      throw new Error(`Missing fake socket handler for ${event}`);
    }

    handler(...args);
  }
}

type FakeServerMiddleware = (
  socket: FakeSocket,
  next: (err?: Error) => void
) => void;

class FakeSocketServer {
  static latest: FakeSocketServer | null = null;

  engine = {
    use: jest.fn(),
  };

  adapter = jest.fn();

  use = jest.fn((handler: FakeServerMiddleware) => {
    this.middlewares.push(handler);
    return this;
  });

  on = jest.fn((event: string, handler: FakeSocketHandler) => {
    this.handlers.set(event, handler);
    return this;
  });

  to = jest.fn((room: string) => ({
    emit: jest.fn((event: string, payload: unknown) => {
      this.roomEmits.push({ room, event, payload });
    }),
  }));

  middlewares: FakeServerMiddleware[] = [];

  handlers = new Map<string, FakeSocketHandler>();

  roomEmits: Array<{
    room: string;
    event: string;
    payload: unknown;
  }> = [];

  constructor() {
    FakeSocketServer.latest = this;
  }

  connect(socket: FakeSocket): {
    nextCalls: Array<Error | undefined>;
    connected: boolean;
  } {
    const nextCalls: Array<Error | undefined> = [];

    for (const middleware of this.middlewares) {
      let middlewareError: Error | undefined;

      middleware(socket, (err?: Error) => {
        middlewareError = err;
        nextCalls.push(err);
      });

      if (middlewareError) {
        return { nextCalls, connected: false };
      }
    }

    const connectionHandler = this.handlers.get('connection');

    if (!connectionHandler) {
      throw new Error('Missing fake Socket.IO connection handler');
    }

    connectionHandler(socket);

    return { nextCalls, connected: true };
  }
}

jest.mock('socket.io', () => ({
  Server: FakeSocketServer,
}));

import type { Appointment } from '../src/models/appointment.model';
import {
  appointmentRoom,
  orgRoom,
  providerRoom,
  userRoom,
  type PlatformRealtimeEvent,
} from '../src/realtime/events';
import {
  emitPlatformEvent,
  getRealtimeServer,
  setupRealtimeServer,
} from '../src/realtime/socket';

const env = {
  NODE_ENV: 'production',
  PORT: 4000,
  API_BASE_URL: 'https://api.therapyhut.in',
  WEB_ORIGIN: 'https://www.therapyhut.in',
  APP_BASE_URL: 'https://www.therapyhut.in',
  SESSION_SECRET: 'session-secret',
  REDIS_URL: 'redis://localhost:6379',
  USE_MOCK_DB: false,
  COOKIE_DOMAIN: '.therapyhut.in',
  COOKIE_SECURE: true,
  COOKIE_SAME_SITE: 'lax',
  MAIL_PROVIDER: 'aws_ses',
  MAIL_FROM_EMAIL: 'no-reply@therapyhut.in',
  MAIL_FROM_NAME: 'TherapyHub',
  AWS_REGION: 'ap-south-1',
  AWS_ACCESS_KEY_ID: 'aws-key',
  AWS_SECRET_ACCESS_KEY: 'aws-secret',
  PAYMENT_GATEWAY_PROVIDER: 'razorpay_live',
  PAYMENT_CURRENCY: 'INR',
  SELF_PAY_APPOINTMENT_AMOUNT_MINOR: 150000,
  RAZORPAY_KEY_ID: 'rzp_live_key',
  RAZORPAY_KEY_SECRET: 'rzp_live_secret',
  RAZORPAY_WEBHOOK_SECRET: 'webhook-secret',
  PAYMENT_CHECKOUT_SUCCESS_URL: 'https://www.therapyhut.in/payments/success',
  PAYMENT_CHECKOUT_CANCEL_URL: 'https://www.therapyhut.in/payments/cancelled',
} as const;

const sessionMiddleware = jest.fn((_req, _res, next) => {
  next();
}) as unknown as RequestHandler;

const appointment: Appointment = {
  id: 'appointment_1',
  orgId: 'provider_org_1',
  therapistId: 'therapist_1',
  availabilitySlotId: 'slot_1',
  memberMembershipId: 'member_membership_1',
  recipientMembershipId: 'member_membership_1',
  benefitEnrollmentId: null,
  bookingFundingType: 'PERSONAL',
  sponsorOrgId: null,
  recipientUserId: 'member_user_1',
  paymentStatus: 'PENDING',
  invoiceId: 'invoice_1',
  paymentId: 'payment_1',
  paymentRequiredAt: new Date('2026-07-19T10:05:00.000Z'),
  paymentCompletedAt: null,
  paymentFailedAt: null,
  status: 'pending',
  startsAt: new Date('2026-07-20T10:00:00.000Z'),
  endsAt: new Date('2026-07-20T11:00:00.000Z'),
  sessionMode: 'virtual',
  bookedAt: new Date('2026-07-19T10:00:00.000Z'),
  cancelledAt: null,
  cancellationReason: null,
  createdAt: new Date('2026-07-19T10:00:00.000Z'),
  updatedAt: new Date('2026-07-19T10:00:00.000Z'),
};

const memberSession = {
  user: {
    id: 'member_user_1',
    email: 'member@example.com',
    isPlatformAdmin: false,
    emailVerifiedAt: '2026-07-01T00:00:00.000Z',
  },
  activeContext: {
    orgId: 'personal_org_1',
    membershipId: 'member_membership_1',
    kind: 'personal_consumer',
    category: 'individual',
    roles: ['Member'],
  },
};

const providerAdminSession = {
  user: {
    id: 'provider_admin_user_1',
    email: 'admin@provider.test',
    isPlatformAdmin: false,
    emailVerifiedAt: '2026-07-01T00:00:00.000Z',
  },
  activeContext: {
    orgId: 'provider_org_1',
    membershipId: 'provider_admin_membership_1',
    kind: 'provider_org',
    category: 'clinic',
    roles: ['OrgAdmin'],
  },
};

const therapistSession = {
  user: {
    id: 'therapist_user_1',
    email: 'therapist@provider.test',
    isPlatformAdmin: false,
    emailVerifiedAt: '2026-07-01T00:00:00.000Z',
  },
  activeContext: {
    orgId: 'provider_org_1',
    membershipId: 'therapist_membership_1',
    kind: 'provider_org',
    category: 'clinic',
    roles: ['Therapist'],
  },
};

const unrelatedTherapistSession = {
  user: {
    id: 'other_therapist_user_1',
    email: 'other@provider.test',
    isPlatformAdmin: false,
    emailVerifiedAt: '2026-07-01T00:00:00.000Z',
  },
  activeContext: {
    orgId: 'provider_org_1',
    membershipId: 'other_therapist_membership_1',
    kind: 'provider_org',
    category: 'clinic',
    roles: ['Therapist'],
  },
};

function getLatestFakeServer(): FakeSocketServer {
  const server = FakeSocketServer.latest;

  if (!server) {
    throw new Error('Expected fake Socket.IO server to be created');
  }

  return server;
}

async function setupServer() {
  const server = await setupRealtimeServer({
    httpServer: {} as HttpServer,
    sessionMiddleware,
    env,
  });

  return {
    server,
    fakeServer: getLatestFakeServer(),
  };
}

async function flushSocketAsyncHandlers() {
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

describe('realtime socket server', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redisClients.length = 0;
    FakeSocketServer.latest = null;

    mockedGetAppointmentByIdGlobal.mockResolvedValue(appointment);

    mockedGetTherapistByMembershipId.mockResolvedValue({
      id: 'therapist_1',
      orgId: 'provider_org_1',
      membershipId: 'therapist_membership_1',
      fullName: 'Dr Provider',
      bio: null,
      specialties: [],
      languages: [],
      sessionMode: 'virtual',
      city: null,
      location: null,
      isActive: true,
      createdAt: new Date('2026-07-01T00:00:00.000Z'),
      updatedAt: new Date('2026-07-01T00:00:00.000Z'),
    });
  });

  it('attaches Socket.IO with session auth middleware and Redis adapter for production multi-instance scaling', async () => {
    const { server, fakeServer } = await setupServer();

    expect(server).toBe(fakeServer);
    expect(getRealtimeServer()).toBe(fakeServer);

    expect(fakeServer.engine.use).toHaveBeenCalledWith(sessionMiddleware);

    expect(mockedCreateClient).toHaveBeenCalledWith({
      url: env.REDIS_URL,
    });

    expect(redisClients).toHaveLength(2);
    expect(redisClients[0]?.duplicate).toHaveBeenCalledTimes(1);
    expect(redisClients[0]?.connect).toHaveBeenCalledTimes(1);
    expect(redisClients[1]?.connect).toHaveBeenCalledTimes(1);

    expect(mockedCreateAdapter).toHaveBeenCalledWith(
      redisClients[0],
      redisClients[1]
    );

    expect(fakeServer.adapter).toHaveBeenCalledWith('redis-adapter');
  });

  it('rejects unauthenticated sockets before joining any rooms', async () => {
    const { fakeServer } = await setupServer();

    const socket = new FakeSocket({
      user: null,
      activeContext: null,
    });

    const result = fakeServer.connect(socket);

    expect(result.connected).toBe(false);
    expect(result.nextCalls).toHaveLength(1);
    expect(result.nextCalls[0]).toEqual(
      expect.objectContaining({
        message: 'UNAUTHENTICATED_SOCKET',
      })
    );

    expect(socket.join).not.toHaveBeenCalled();
  });

  it('joins authenticated personal consumer sockets to user and org rooms only', async () => {
    const { fakeServer } = await setupServer();

    const socket = new FakeSocket(memberSession);
    const result = fakeServer.connect(socket);

    expect(result.connected).toBe(true);

    expect(socket.data).toEqual({
      userId: 'member_user_1',
      email: 'member@example.com',
      activeContext: memberSession.activeContext,
    });

    expect(socket.join).toHaveBeenCalledWith(userRoom('member_user_1'));
    expect(socket.join).toHaveBeenCalledWith(orgRoom('personal_org_1'));
    expect(socket.join).not.toHaveBeenCalledWith(providerRoom('personal_org_1'));
  });

  it('joins provider org sockets to user, org, and provider scoped rooms', async () => {
    const { fakeServer } = await setupServer();

    const socket = new FakeSocket(providerAdminSession);
    const result = fakeServer.connect(socket);

    expect(result.connected).toBe(true);

    expect(socket.join).toHaveBeenCalledWith(userRoom('provider_admin_user_1'));
    expect(socket.join).toHaveBeenCalledWith(orgRoom('provider_org_1'));
    expect(socket.join).toHaveBeenCalledWith(providerRoom('provider_org_1'));
  });

  it('allows the appointment recipient to join the appointment room', async () => {
    const { fakeServer } = await setupServer();

    const socket = new FakeSocket(memberSession);
    fakeServer.connect(socket);

    socket.trigger('appointment:join', 'appointment_1');
    await flushSocketAsyncHandlers();

    expect(mockedGetAppointmentByIdGlobal).toHaveBeenCalledWith('appointment_1');
    expect(socket.join).toHaveBeenCalledWith(appointmentRoom('appointment_1'));
    expect(socket.emit).not.toHaveBeenCalledWith(
      'appointment:join:error',
      expect.anything()
    );
  });

  it('allows provider org admins from the appointment provider org to join the appointment room', async () => {
    const { fakeServer } = await setupServer();

    const socket = new FakeSocket(providerAdminSession);
    fakeServer.connect(socket);

    socket.trigger('appointment:join', 'appointment_1');
    await flushSocketAsyncHandlers();

    expect(socket.join).toHaveBeenCalledWith(appointmentRoom('appointment_1'));
    expect(mockedGetTherapistByMembershipId).not.toHaveBeenCalled();
  });

  it('allows only the assigned therapist to join the appointment room', async () => {
    const { fakeServer } = await setupServer();

    const socket = new FakeSocket(therapistSession);
    fakeServer.connect(socket);

    socket.trigger('appointment:join', 'appointment_1');
    await flushSocketAsyncHandlers();

    expect(mockedGetTherapistByMembershipId).toHaveBeenCalledWith(
      'provider_org_1',
      'therapist_membership_1'
    );
    expect(socket.join).toHaveBeenCalledWith(appointmentRoom('appointment_1'));
  });

  it('blocks unrelated therapists from joining another therapist appointment room', async () => {
    mockedGetTherapistByMembershipId.mockResolvedValue({
      id: 'therapist_2',
      orgId: 'provider_org_1',
      membershipId: 'other_therapist_membership_1',
      fullName: 'Dr Other',
      bio: null,
      specialties: [],
      languages: [],
      sessionMode: 'virtual',
      city: null,
      location: null,
      isActive: true,
      createdAt: new Date('2026-07-01T00:00:00.000Z'),
      updatedAt: new Date('2026-07-01T00:00:00.000Z'),
    });

    const { fakeServer } = await setupServer();

    const socket = new FakeSocket(unrelatedTherapistSession);
    fakeServer.connect(socket);

    socket.trigger('appointment:join', 'appointment_1');
    await flushSocketAsyncHandlers();

    expect(socket.join).not.toHaveBeenCalledWith(
      appointmentRoom('appointment_1')
    );

    expect(socket.emit).toHaveBeenCalledWith('appointment:join:error', {
      appointmentId: 'appointment_1',
      code: 'APPOINTMENT_ROOM_FORBIDDEN',
    });
  });

  it('blocks appointment room joins for unsafe room tokens before database lookup', async () => {
    const { fakeServer } = await setupServer();

    const socket = new FakeSocket(memberSession);
    fakeServer.connect(socket);

    socket.trigger('appointment:join', '../appointment_1');
    await flushSocketAsyncHandlers();

    expect(mockedGetAppointmentByIdGlobal).not.toHaveBeenCalled();

    expect(socket.emit).toHaveBeenCalledWith('appointment:join:error', {
      appointmentId: '../appointment_1',
      code: 'APPOINTMENT_ROOM_FORBIDDEN',
    });
  });

  it('returns a not-found join error when the appointment does not exist', async () => {
    mockedGetAppointmentByIdGlobal.mockResolvedValue(null);

    const { fakeServer } = await setupServer();

    const socket = new FakeSocket(memberSession);
    fakeServer.connect(socket);

    socket.trigger('appointment:join', 'missing_appointment_1');
    await flushSocketAsyncHandlers();

    expect(socket.emit).toHaveBeenCalledWith('appointment:join:error', {
      appointmentId: 'missing_appointment_1',
      code: 'APPOINTMENT_ROOM_NOT_FOUND',
    });
  });

  it('leaves appointment rooms only for safe appointment tokens', async () => {
    const { fakeServer } = await setupServer();

    const socket = new FakeSocket(memberSession);
    fakeServer.connect(socket);

    socket.trigger('appointment:leave', 'appointment_1');
    socket.trigger('appointment:leave', '../appointment_1');

    expect(socket.leave).toHaveBeenCalledTimes(1);
    expect(socket.leave).toHaveBeenCalledWith(appointmentRoom('appointment_1'));
  });

  it('fans out platform events once per unique non-empty room', async () => {
    const { fakeServer } = await setupServer();

    const event: PlatformRealtimeEvent = {
      id: 'event_1',
      type: 'payment.changed',
      occurredAt: '2026-07-20T10:00:00.000Z',
      actor: {
        userId: 'member_user_1',
        membershipId: 'member_membership_1',
        orgId: 'personal_org_1',
      },
      payload: {
        appointmentId: 'appointment_1',
        paymentId: 'payment_1',
        invoiceId: 'invoice_1',
        orgId: 'provider_org_1',
        userId: 'member_user_1',
        status: 'SUCCEEDED',
      },
    };

    emitPlatformEvent(event, [
      'user:member_user_1',
      'user:member_user_1',
      '',
      'appointment:appointment_1',
    ]);

    expect(fakeServer.roomEmits).toEqual([
      {
        room: 'user:member_user_1',
        event: 'platform:event',
        payload: event,
      },
      {
        room: 'appointment:appointment_1',
        event: 'platform:event',
        payload: event,
      },
    ]);
  });
});