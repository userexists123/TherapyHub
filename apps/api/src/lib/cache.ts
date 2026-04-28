import { redisClient } from './redis';

const DEFAULT_CACHE_TTL_SECONDS = 30;
const CACHE_SCAN_COUNT = 100;

function isRedisReady() {
  return redisClient.isOpen;
}

function normalizeKeyPart(value: string | number | boolean | null | undefined) {
  if (value == null || value === '') {
    return 'none';
  }

  return encodeURIComponent(String(value));
}

export function createCacheKey(namespace: string, parts: Array<string | number | boolean | null | undefined>) {
  return [namespace, ...parts.map(normalizeKeyPart)].join(':');
}

export async function getJsonCache<T>(key: string): Promise<T | null> {
  if (!isRedisReady()) {
    return null;
  }

  try {
    const cached = await redisClient.get(key);

    if (!cached) {
      return null;
    }

    return JSON.parse(cached) as T;
  } catch (err) {
    console.error('READ CACHE GET ERROR:', {
      key,
      err,
    });
    return null;
  }
}

export async function setJsonCache(
  key: string,
  value: unknown,
  ttlSeconds = DEFAULT_CACHE_TTL_SECONDS
): Promise<void> {
  if (!isRedisReady()) {
    return;
  }

  try {
    await redisClient.set(key, JSON.stringify(value), {
      EX: ttlSeconds,
    });
  } catch (err) {
    console.error('READ CACHE SET ERROR:', {
      key,
      err,
    });
  }
}

export async function deleteCacheKey(key: string): Promise<void> {
  if (!isRedisReady()) {
    return;
  }

  try {
    await redisClient.del(key);
  } catch (err) {
    console.error('READ CACHE DELETE ERROR:', {
      key,
      err,
    });
  }
}

export async function deleteCacheByPattern(pattern: string): Promise<void> {
  if (!isRedisReady()) {
    return;
  }

  try {
    for await (const key of redisClient.scanIterator({
      MATCH: pattern,
      COUNT: CACHE_SCAN_COUNT,
    })) {
      if (typeof key === 'string') {
        await redisClient.del(key);
      } else if (Array.isArray(key) && key.length > 0) {
        await redisClient.del(key);
      }
    }
  } catch (err) {
    console.error('READ CACHE PATTERN DELETE ERROR:', {
      pattern,
      err,
    });
  }
}