import { redisClient } from "../lib/redis";

const SESSION_INVALID_BEFORE_PREFIX = "auth:session-invalid-before";
const SESSION_INVALIDATION_TTL_SECONDS = 60 * 60 * 24 * 8;
const useMock = process.env.USE_MOCK_DB === "true";

const mockInvalidBeforeByUserId = new Map<string, number>();

export class SessionInvalidationUnavailableError extends Error {
  constructor() {
    super("Session invalidation storage is temporarily unavailable.");
    this.name = "SessionInvalidationUnavailableError";
  }
}

function invalidBeforeKey(userId: string): string {
  return `${SESSION_INVALID_BEFORE_PREFIX}:${userId}`;
}

function normalizeCreatedAt(createdAt: number | undefined): number {
  return typeof createdAt === "number" && Number.isFinite(createdAt)
    ? createdAt
    : 0;
}

export async function markUserSessionsInvalidated(input: {
  userId: string;
  now?: Date;
}): Promise<void> {
  const invalidBefore = input.now?.getTime() ?? Date.now();

  if (useMock) {
    mockInvalidBeforeByUserId.set(input.userId, invalidBefore);
    return;
  }

  if (!redisClient.isOpen) {
    throw new SessionInvalidationUnavailableError();
  }

  try {
    await redisClient.set(
      invalidBeforeKey(input.userId),
      String(invalidBefore),
      {
        EX: SESSION_INVALIDATION_TTL_SECONDS,
      }
    );
  } catch {
    throw new SessionInvalidationUnavailableError();
  }
}

export async function isSessionInvalidated(input: {
  userId: string;
  sessionCreatedAt?: number;
}): Promise<boolean> {
  const sessionCreatedAt = normalizeCreatedAt(input.sessionCreatedAt);

  if (useMock) {
    const invalidBefore = mockInvalidBeforeByUserId.get(input.userId);

    return (
      typeof invalidBefore === "number" &&
      sessionCreatedAt <= invalidBefore
    );
  }

  if (!redisClient.isOpen) {
    throw new SessionInvalidationUnavailableError();
  }

  let invalidBeforeRaw: string | null;

  try {
    invalidBeforeRaw = await redisClient.get(
      invalidBeforeKey(input.userId)
    );
  } catch {
    throw new SessionInvalidationUnavailableError();
  }

  if (invalidBeforeRaw === null) {
    return false;
  }

  const invalidBefore = Number(invalidBeforeRaw);

  if (!Number.isFinite(invalidBefore)) {
    throw new SessionInvalidationUnavailableError();
  }

  return sessionCreatedAt <= invalidBefore;
}

export function clearMockSessionInvalidationsForTests(): void {
  mockInvalidBeforeByUserId.clear();
}