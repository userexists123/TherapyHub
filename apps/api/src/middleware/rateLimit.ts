
import type { Request, Response, NextFunction } from "express";
import { redisClient } from "../lib/redis";

type KeyFn = (req: Request) => string;

type RateLimitOptions = {
  prefix: string;
  windowSec: number;
  max: number;
  key: KeyFn;
  message?: string;
};

const RATE_LIMIT_UNAVAILABLE_BODY = {
  ok: false,
  error: {
    code: "RATE_LIMIT_UNAVAILABLE",
    message:
      "Request protection is temporarily unavailable. Please try again shortly.",
  },
};

/**
 * Redis-backed fixed-window rate limiter.
 *
 * The increment and initial expiry are applied atomically.
 * If Redis is unavailable, protected requests fail closed instead
 * of bypassing rate limiting.
 */
export function rateLimit(opts: RateLimitOptions) {
  return async function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    if (!redisClient.isOpen) {
      return res.status(503).json(RATE_LIMIT_UNAVAILABLE_BODY);
    }

    try {
      const identity = opts.key(req) || "unknown";
      const key = `rl:${opts.prefix}:${identity}`;

      const rawResult: unknown = await redisClient.eval(
        `
          local count = redis.call("INCR", KEYS[1])

          if count == 1 then
            redis.call("EXPIRE", KEYS[1], ARGV[1])
          end

          local ttl = redis.call("TTL", KEYS[1])

          return { count, ttl }
        `,
        {
          keys: [key],
          arguments: [String(opts.windowSec)],
        }
      );

      if (!Array.isArray(rawResult) || rawResult.length < 2) {
        throw new Error("RATE_LIMIT_INVALID_REDIS_RESPONSE");
      }

      const count = Number(rawResult[0]);
      const ttlValue = Number(rawResult[1]);

      if (
        !Number.isFinite(count) ||
        count < 1 ||
        !Number.isFinite(ttlValue)
      ) {
        throw new Error("RATE_LIMIT_INVALID_REDIS_RESPONSE");
      }

      const retryAfter =
        ttlValue > 0 ? ttlValue : opts.windowSec;

      res.setHeader("X-RateLimit-Limit", String(opts.max));
      res.setHeader(
        "X-RateLimit-Remaining",
        String(Math.max(opts.max - count, 0))
      );
      res.setHeader(
        "X-RateLimit-Reset",
        String(Math.floor(Date.now() / 1000) + retryAfter)
      );

      if (count > opts.max) {
        res.setHeader("Retry-After", String(retryAfter));

        return res.status(429).json({
          ok: false,
          error: {
            code: "RATE_LIMITED",
            message: opts.message ?? "Too many requests",
          },
          retryAfterSeconds: retryAfter,
        });
      }

      return next();
    } catch (err) {
      // Avoid logging request identities or user-supplied rate-limit keys.
      console.error(
        "Rate limiter unavailable:",
        err instanceof Error ? err.message : "unknown error"
      );

      return res.status(503).json(RATE_LIMIT_UNAVAILABLE_BODY);
    }
  };
}
