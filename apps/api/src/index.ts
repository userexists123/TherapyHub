import dns from "dns";
dns.setDefaultResultOrder("ipv4first");

import "dotenv/config";
import http from "http";
import express from "express";
import cors from "cors";
import session from "express-session";
import RedisStore from "connect-redis";

import { requireCsrf } from "./middleware/csrf";
import { authRouter } from "./routes/auth.routes";
import { inviteRouter } from "./routes/invite.routes";
import { orgRouter } from "./routes/org.routes";
import { therapistRouter } from "./routes/therapist.routes";
import { appointmentRouter } from "./routes/appointment.routes";
import { benefitRouter } from "./routes/benefit.routes";
import { auditLogRouter } from "./routes/auditLog.routes";
import { observabilityRouter } from "./routes/observability.routes";
import { paymentRouter } from "./routes/payment.routes";
import { razorpayWebhookHandler } from "./controllers/payment.controller";
import { connectRedis, redisClient } from "./lib/redis";
import { authFloodLimiter } from "./middleware/authRateLimits";
import { sessionExpiry } from "./middleware/sessionExpiry";
import { requestTiming } from "./middleware/requestTiming";
import { validateEnv } from "./config/env";
import { createMailService } from "./services/mail";
import { setupRealtimeServer } from "./realtime/socket";

const env = validateEnv();
createMailService(env);

const app = express();
const httpServer = http.createServer(app);

app.disable("x-powered-by");
app.set("trust proxy", 1);

// Baseline API security headers.
// The frontend should configure its own Content Security Policy.
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Referrer-Policy",
    "strict-origin-when-cross-origin"
  );
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );

  if (env.NODE_ENV === "production" && env.COOKIE_SECURE) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=15552000"
    );
  }

  next();
});

app.use(
  cors({
    origin: env.WEB_ORIGIN,
    credentials: true,
  })
);

// Keep the raw request body available for webhook signature verification.
app.post(
  "/payments/webhooks/razorpay",
  express.raw({
    type: "application/json",
    limit: "1mb",
  }),
  razorpayWebhookHandler
);

app.use(express.json());

async function start() {
  try {
    await connectRedis();

    const store = new RedisStore({
      client: redisClient,
      prefix: "sess:",
    });

    store.on("error", (err: unknown) => {
      console.error("RedisStore error:", err);
    });

    const sessionMiddleware = session({
      store,
      name: "sid",
      secret: env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      proxy: true,
      rolling: true,
      unset: "destroy",
      cookie: {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        sameSite: env.COOKIE_SAME_SITE,
        domain: env.COOKIE_DOMAIN,
        path: "/",
        maxAge: 1000 * 60 * 60 * 24 * 7,
      },
    });

    app.use(sessionMiddleware);
    app.use(sessionExpiry);
    app.use(requestTiming);

    app.get("/", (_req, res) => {
      res.status(200).send("OK");
    });

    app.get("/health", (_req, res) => {
      res.json({ status: "ok", service: "api" });
    });

    app.use("/auth", authFloodLimiter);
    app.use(requireCsrf);

    app.use("/auth", authRouter);
    app.use("/org", orgRouter);
    app.use("/invites", inviteRouter);
    app.use("/therapists", therapistRouter);
    app.use("/appointments", appointmentRouter);
    app.use("/benefits", benefitRouter);
    app.use("/payments", paymentRouter);
    app.use("/audit-logs", auditLogRouter);
    app.use("/internal", observabilityRouter);

    await setupRealtimeServer({
      httpServer,
      sessionMiddleware,
      env,
    });

    httpServer.listen(env.PORT, "0.0.0.0", () => {
      console.log(`API server listening on port ${env.PORT}`);
    });
  } catch (err) {
    console.error("Fatal startup error:", err);
    process.exit(1);
  }
}

start();