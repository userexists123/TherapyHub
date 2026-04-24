import { randomUUID } from 'crypto';
import { redisClient } from './redis';

const DEFAULT_RETRY_DELAY_MS = 75;

type RedisLockOptions = {
  ttlMs: number;
  waitMs: number;
  retryDelayMs?: number;
};

export type RedisLockHandle = {
  key: string;
  token: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function createAvailabilitySlotLockKey(availabilitySlotId: string): string {
  return `lock:availability-slot:${availabilitySlotId}`;
}

export async function acquireRedisLock(
  key: string,
  options: RedisLockOptions
): Promise<RedisLockHandle | null> {
  if (!redisClient.isOpen) {
    throw new Error('BOOKING_LOCK_UNAVAILABLE');
  }

  const token = randomUUID();
  const startedAt = Date.now();
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  while (Date.now() - startedAt <= options.waitMs) {
    const result = await redisClient.set(key, token, {
      NX: true,
      PX: options.ttlMs,
    });

    if (result === 'OK') {
      return { key, token };
    }

    await sleep(retryDelayMs);
  }

  return null;
}

export async function releaseRedisLock(handle: RedisLockHandle): Promise<void> {
  if (!redisClient.isOpen) {
    return;
  }

  try {
    await redisClient.eval(
      `
        if redis.call("GET", KEYS[1]) == ARGV[1] then
          return redis.call("DEL", KEYS[1])
        end

        return 0
      `,
      {
        keys: [handle.key],
        arguments: [handle.token],
      }
    );
  } catch (err) {
    console.error('Redis lock release failed:', err);
  }
}