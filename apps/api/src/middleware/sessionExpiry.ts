import type { Request, Response, NextFunction } from "express";
import {
  isSessionInvalidated,
  SessionInvalidationUnavailableError,
} from "../services/sessionInvalidation.service";

const ABSOLUTE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7;
const IDLE_TIMEOUT_MS = 1000 * 60 * 30;

function clearSessionCookie(res: Response): void {
  const sameSite =
    process.env.COOKIE_SAME_SITE === "none"
      ? "none"
      : process.env.COOKIE_SAME_SITE === "strict"
        ? "strict"
        : "lax";

  res.clearCookie("sid", {
    httpOnly: true,
    secure:
      process.env.COOKIE_SECURE == null
        ? process.env.NODE_ENV === "production"
        : process.env.COOKIE_SECURE === "true",
    sameSite,
    domain: process.env.COOKIE_DOMAIN || undefined,
    path: "/",
  });
}

function destroySessionWithUnauthorized(
  req: Request,
  res: Response,
  code: string,
  message: string
) {
  return req.session.destroy(() => {
    clearSessionCookie(res);

    return res.status(401).json({
      ok: false,
      error: {
        code,
        message,
      },
    });
  });
}

export async function sessionExpiry(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const sess = req.session;

    if (!sess?.user) {
      return next();
    }

    const now = Date.now();

    if (!sess.createdAt) {
      sess.createdAt = now;
    }

    if (!sess.lastSeenAt) {
      sess.lastSeenAt = now;
    }

    const passwordResetInvalidated = await isSessionInvalidated({
      userId: sess.user.id,
      sessionCreatedAt: sess.createdAt,
    });

    if (passwordResetInvalidated) {
      return destroySessionWithUnauthorized(
        req,
        res,
        "SESSION_INVALIDATED",
        "Your password was reset. Please sign in again."
      );
    }

    const absoluteAge = now - sess.createdAt;
    const idleAge = now - sess.lastSeenAt;

    if (
      absoluteAge > ABSOLUTE_MAX_AGE_MS ||
      idleAge > IDLE_TIMEOUT_MS
    ) {
      return destroySessionWithUnauthorized(
        req,
        res,
        "SESSION_EXPIRED",
        "Your session has expired. Please sign in again."
      );
    }

    sess.lastSeenAt = now;

    return next();
  } catch (err) {
    if (err instanceof SessionInvalidationUnavailableError) {
      return res.status(503).json({
        ok: false,
        error: {
          code: "SESSION_VALIDATION_UNAVAILABLE",
          message:
            "Session validation is temporarily unavailable. Please try again shortly.",
        },
      });
    }

    return next(err);
  }
}