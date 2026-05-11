import type { Request } from "express";
import { rateLimit } from "./rateLimit";

const ipKey = (req: Request) => req.ip ?? req.socket.remoteAddress ?? "unknown";

const activeMemberKey = (req: Request) => {
  const user = req.session.user;
  const activeContext = req.session.activeContext;

  if (!user?.id) {
    return "anonymous";
  }

  return `${activeContext?.orgId ?? "no-org"}:${activeContext?.membershipId ?? "no-membership"}:${user.id}`;
};

export const bookingRequestIpLimiter = rateLimit({
  prefix: "booking_request_ip",
  windowSec: 60,
  max: 30,
  key: ipKey,
  message: "Too many booking attempts from this network. Please try again later.",
});

export const bookingRequestMemberLimiter = rateLimit({
  prefix: "booking_request_member",
  windowSec: 15 * 60,
  max: 10,
  key: activeMemberKey,
  message: "Too many booking attempts. Please wait before trying again.",
});

export const bookingCancellationIpLimiter = rateLimit({
  prefix: "booking_cancel_ip",
  windowSec: 60,
  max: 40,
  key: ipKey,
  message: "Too many cancellation attempts from this network. Please try again later.",
});

export const bookingCancellationMemberLimiter = rateLimit({
  prefix: "booking_cancel_member",
  windowSec: 15 * 60,
  max: 8,
  key: activeMemberKey,
  message: "Too many cancellation attempts. Please wait before trying again.",
});