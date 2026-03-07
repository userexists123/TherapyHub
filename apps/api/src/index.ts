import dns from 'dns';

// ✅ Force IPv4 globally (Node 18+)
dns.setDefaultResultOrder('ipv4first');

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth.routes';
import session from 'express-session';
import { RedisStore } from 'connect-redis';
import { connectRedis as connectRedisClient, redisClient } from './lib/redis';

const app = express();

// 🚨 CRITICAL: Railway controls the port
const port = Number(process.env.PORT);

if (!port) {
  console.error('PORT is not defined by the environment');
  process.exit(1);
}

app.set('trust proxy', 1); // required behind Railway / proxies

app.use(
  cors({
    origin: process.env.WEB_ORIGIN, // e.g. http://localhost:3000
    credentials: true,
  })
);

app.use(express.json());

app.use(
  session({
    name: 'sid',
    store: new RedisStore({
      client: redisClient,
      prefix: 'sess:',
    }),
    secret: process.env.SESSION_SECRET as string,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  })
);

app.use(
  session({
    name: "sid",
    store: new RedisStore({
      client: redisClient,
      prefix: "sess:",
    }),
    secret: process.env.SESSION_SECRET as string,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
    },
  })
);

app.get('/', (_req, res) => {
  res.status(200).send('OK');
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'api' });
});

app.use('/auth', authRouter);

async function start() {
  await connectRedisClient();

  app.listen(port, '0.0.0.0', () => {
    console.log(`API server listening on port ${port}`);
  });
}

start();
