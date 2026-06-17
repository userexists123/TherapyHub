import { randomUUID } from 'crypto';
import type { Server as HttpServer } from 'http';
import type {
  Request as ExpressRequest,
  RequestHandler,
} from 'express';
import type { SessionData } from 'express-session';
import type {
  DefaultEventsMap,
  Server as SocketServer,
  Socket,
} from 'socket.io';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import { hasRole } from '../auth/roles';
import type { ValidatedEnv } from '../config/env';
import { getAppointmentByIdGlobal } from '../models/appointment.model';
import { getTherapistByMembershipId } from '../models/therapist.model';
import {
  appointmentRoom,
  orgRoom,
  providerRoom,
  userRoom,
  type PlatformRealtimeEvent,
  type RealtimeActor,
} from './events';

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

type InterServerEvents = DefaultEventsMap;

type SocketSessionRequest = ExpressRequest & {
  session: SessionData;
};

type SocketData = {
  userId: string;
  email: string;
  activeContext: NonNullable<SessionData['activeContext']>;
};

type TherapyHubSocketServer = SocketServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

type TherapyHubSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

let io: TherapyHubSocketServer | null = null;

function asSessionRequest(socket: TherapyHubSocket): SocketSessionRequest {
  return socket.request as unknown as SocketSessionRequest;
}

function isSafeRoomToken(value: string): boolean {
  return /^[a-zA-Z0-9:_-]{1,160}$/.test(value);
}

async function attachRedisAdapter(
  server: TherapyHubSocketServer,
  env: ValidatedEnv
): Promise<void> {
  const pubClient = createClient({ url: env.REDIS_URL });
  const subClient = pubClient.duplicate();

  pubClient.on('error', (err: Error) => {
    console.error('Socket.IO pub Redis error:', err);
  });

  subClient.on('error', (err: Error) => {
    console.error('Socket.IO sub Redis error:', err);
  });

  await Promise.all([pubClient.connect(), subClient.connect()]);
  server.adapter(createAdapter(pubClient, subClient));
}

function joinScopedRooms(socket: TherapyHubSocket): void {
  const { userId, activeContext } = socket.data;

  socket.join(userRoom(userId));
  socket.join(orgRoom(activeContext.orgId));

  if (
    activeContext.kind === 'provider_org' ||
    activeContext.kind === 'solo_provider'
  ) {
    socket.join(providerRoom(activeContext.orgId));
  }
}

async function canJoinAppointmentRoom(
  socket: TherapyHubSocket,
  appointmentId: string
): Promise<boolean | 'not_found'> {
  const appointment = await getAppointmentByIdGlobal(appointmentId);

  if (!appointment) {
    return 'not_found';
  }

  const { userId, activeContext } = socket.data;

  if (
    appointment.recipientUserId === userId ||
    appointment.recipientMembershipId === activeContext.membershipId
  ) {
    return true;
  }

  const isProviderContext =
    activeContext.kind === 'provider_org' ||
    activeContext.kind === 'solo_provider';

  if (!isProviderContext || appointment.orgId !== activeContext.orgId) {
    return false;
  }

  if (hasRole(activeContext.roles, 'OrgAdmin')) {
    return true;
  }

  if (!hasRole(activeContext.roles, 'Therapist')) {
    return false;
  }

  const therapist = await getTherapistByMembershipId(
    activeContext.orgId,
    activeContext.membershipId
  );

  return therapist?.id === appointment.therapistId;
}

function emitAppointmentJoinError(
  socket: TherapyHubSocket,
  appointmentId: string,
  code: 'APPOINTMENT_ROOM_FORBIDDEN' | 'APPOINTMENT_ROOM_NOT_FOUND'
): void {
  socket.emit('appointment:join:error', {
    appointmentId,
    code,
  });
}

export async function setupRealtimeServer(input: {
  httpServer: HttpServer;
  sessionMiddleware: RequestHandler;
  env: ValidatedEnv;
}): Promise<TherapyHubSocketServer> {
  const server = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(input.httpServer, {
    cors: {
      origin: input.env.WEB_ORIGIN,
      credentials: true,
    },
    path: '/socket.io',
    transports: ['websocket', 'polling'],
  });

  server.engine.use(input.sessionMiddleware);

  server.use((socket, next) => {
    try {
      const req = asSessionRequest(socket);
      const user = req.session.user;
      const activeContext = req.session.activeContext;

      if (!user?.id || !activeContext) {
        next(new Error('UNAUTHENTICATED_SOCKET'));
        return;
      }

      socket.data.userId = user.id;
      socket.data.email = user.email;
      socket.data.activeContext = activeContext;

      next();
    } catch (err) {
      next(err instanceof Error ? err : new Error('SOCKET_AUTH_FAILED'));
    }
  });

  server.on('connection', (socket) => {
    joinScopedRooms(socket);

    socket.on('appointment:join', (appointmentId) => {
      void (async () => {
        if (!isSafeRoomToken(appointmentId)) {
          emitAppointmentJoinError(
            socket,
            appointmentId,
            'APPOINTMENT_ROOM_FORBIDDEN'
          );
          return;
        }

        const allowed = await canJoinAppointmentRoom(socket, appointmentId);

        if (allowed === 'not_found') {
          emitAppointmentJoinError(
            socket,
            appointmentId,
            'APPOINTMENT_ROOM_NOT_FOUND'
          );
          return;
        }

        if (!allowed) {
          emitAppointmentJoinError(
            socket,
            appointmentId,
            'APPOINTMENT_ROOM_FORBIDDEN'
          );
          return;
        }

        socket.join(appointmentRoom(appointmentId));
      })().catch((err: unknown) => {
        console.error('Failed to join appointment realtime room:', err);
        emitAppointmentJoinError(
          socket,
          appointmentId,
          'APPOINTMENT_ROOM_FORBIDDEN'
        );
      });
    });

    socket.on('appointment:leave', (appointmentId) => {
      if (isSafeRoomToken(appointmentId)) {
        socket.leave(appointmentRoom(appointmentId));
      }
    });
  });

  await attachRedisAdapter(server, input.env);
  io = server;

  return server;
}

export function getRealtimeServer(): TherapyHubSocketServer | null {
  return io;
}

export function emitPlatformEvent(
  event: PlatformRealtimeEvent,
  rooms: string[]
): void {
  const server = getRealtimeServer();

  if (!server) {
    return;
  }

  const uniqueRooms = [...new Set(rooms.filter(Boolean))];

  for (const room of uniqueRooms) {
    server.to(room).emit('platform:event', event);
  }
}

export function createRealtimeEnvelope<
  TType extends PlatformRealtimeEvent['type']
>(
  type: TType,
  actor: RealtimeActor,
  payload: Extract<PlatformRealtimeEvent, { type: TType }>['payload']
): Extract<PlatformRealtimeEvent, { type: TType }> {
  return {
    id: randomUUID(),
    type,
    occurredAt: new Date().toISOString(),
    actor,
    payload,
  } as Extract<PlatformRealtimeEvent, { type: TType }>;
}