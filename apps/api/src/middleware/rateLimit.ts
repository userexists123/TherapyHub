// src/middleware/rateLimit.ts
import type { Request, Response, NextFunction } from "express";
import { redisClient } from "../lib/redis";

type KeyFn = (req: Request) => string;

type RateLimitOptions = {
  prefix: string;          // namespace for keys
  windowSec: number;       // time window in seconds
  max: number;             // max requests per window
  key: KeyFn;              // how to identify a client (ip, email, etc.)
  message?: string;        // error message
};

export function rateLimit(opts: RateLimitOptions) {
  return async function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      // If Redis isn't connected, don't hard-fail the whole API.
      // (Fail-open; sessions will likely fail anyway if Redis is down.)
      if (!redisClient.isOpen) return next();

      const identity = opts.key(req) || "unknown";
      const key = `rl:${opts.prefix}:${identity}`;

      // INCR is atomic in Redis
      const count = await redisClient.incr(key);

      // Set TTL only when key is first created
      if (count === 1) {
        await redisClient.expire(key, opts.windowSec);
      }

      // If over the limit: return 429 with useful headers
      if (count > opts.max) {
        const ttl = await redisClient.ttl(key);
        const retryAfter = ttl > 0 ? ttl : opts.windowSec;

        res.setHeader("Retry-After", String(retryAfter));
        res.setHeader("X-RateLimit-Limit", String(opts.max));
        res.setHeader("X-RateLimit-Remaining", "0");
        res.setHeader(
          "X-RateLimit-Reset",
          String(Math.floor(Date.now() / 1000) + retryAfter)
        );

        return res.status(429).json({
          error: opts.message ?? "Too many requests",
          retryAfterSeconds: retryAfter,
        });
      }

      // Optional informational headers (nice for debugging)
      res.setHeader("X-RateLimit-Limit", String(opts.max));
      res.setHeader("X-RateLimit-Remaining", String(Math.max(opts.max - count, 0)));

      return next();
    } catch (err) {
      console.error("Rate limiter error:", err);
      // Fail-open: don't block requests if limiter has issues
      return next();
    }
  };
}