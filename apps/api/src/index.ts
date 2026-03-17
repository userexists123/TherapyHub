import dns from 'dns';
dns.setDefaultResultOrder('ipv4first');

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import { requireCsrf } from './middleware/csrf';
import { authRouter } from './routes/auth.routes';
import { connectRedis, redisClient } from './lib/redis';
import RedisStore from 'connect-redis';
import { authFloodLimiter } from './middleware/authRateLimits';
import { sessionExpiry } from "./middleware/sessionExpiry";

const app = express();

const port = Number(process.env.PORT);
if (!port) {
  console.error('❌ PORT is not defined');
  process.exit(1);
}

app.set('trust proxy', 1);

// Debug origin
app.use((req, _res, next) => {
  console.log('Incoming Origin:', req.headers.origin);
  next();
});

// CORS
app.use(
  cors({
    origin: process.env.WEB_ORIGIN, // ⚠ use exact frontend URL
    credentials: true,
  })
);

app.use(express.json());

async function start() {
  try {
    console.log('🚀 Starting API server...');

    // 1️⃣ Connect Redis once
    await connectRedis();

    // 2️⃣ Create Redis session store
    const store = new RedisStore({
      client: redisClient,
      prefix: 'sess:',
    });

    store.on('error', (err: unknown) => {
      console.error('❌ RedisStore error:', err);
    });

    // 3️⃣ Setup session middleware
    app.use(
      session({
        store,
        name: 'sid',
        secret: process.env.SESSION_SECRET!,
        resave: false,
        saveUninitialized: false,
        proxy: true,
        rolling: true,
        unset: 'destroy',
        cookie: {
          httpOnly: true,
          secure: true, // Railway is HTTPS
          sameSite: 'none', // required for Vercel → Railway
          maxAge: 1000 * 60 * 60 * 24 * 7,
        },
      })
    );
    app.use(sessionExpiry);

    // Routes
    app.get('/', (_req, res) => {
      res.status(200).send('OK');
    });

    app.get('/health', (_req, res) => {
      res.json({ status: 'ok', service: 'api' });
    });
    app.use('/auth', authFloodLimiter);
    app.use(requireCsrf);
    app.use('/auth', authRouter);

    app.listen(port, '0.0.0.0', () => {
      console.log(`✅ API server listening on port ${port}`);
    });
  } catch (err) {
    console.error('❌ Fatal startup error:', err);
    process.exit(1);
  }
}

start();
