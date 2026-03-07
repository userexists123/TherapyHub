import dns from 'dns';

// ✅ Force IPv4 globally (Node 18+)
dns.setDefaultResultOrder('ipv4first');

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import session from 'express-session';
// import connectRedis from 'connect-redis';

import { authRouter } from './routes/auth.routes';
import { connectRedis as connectRedisClient, redisClient } from './lib/redis';

const app = express();

// 🚨 Railway provides PORT automatically
const port = Number(process.env.PORT);

if (!port) {
  console.error('❌ PORT is not defined by the environment');
  process.exit(1);
}

app.set('trust proxy', 1);

app.use((req, _res, next) => {
  console.log("Incoming Origin:", req.headers.origin);
  next();
});

// CORS
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

app.use(express.json());

async function start() {
  try {
    console.log('🚀 Starting API server...');

    // 1️⃣ Connect Redis FIRST
    await connectRedisClient();
    console.log('✅ Redis connected');

    // 2️⃣ Setup Redis session store
    // const RedisStore = connectRedis(session);

    // app.use(
    //   session({
    //     name: 'sid',
    //     store: new RedisStore({
    //       client: redisClient,
    //       prefix: 'sess:',
    //     }),
    //     secret: process.env.SESSION_SECRET as string,
    //     resave: false,
    //     saveUninitialized: false,
    //     cookie: {
    //       httpOnly: true,
    //       secure: true,
    //       sameSite: 'none',
    //       maxAge: 1000 * 60 * 60 * 24 * 7,
    //     },
    //   })
    // );

    app.use(
  session({
    name: 'sid',
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    },
  })
);

    // 3️⃣ Routes AFTER session middleware
    app.get('/', (_req, res) => {
      res.status(200).send('OK');
    });

    app.get('/health', (_req, res) => {
      res.json({ status: 'ok', service: 'api' });
    });

    app.use('/auth', authRouter);

    // 4️⃣ Start server LAST
    app.listen(port, '0.0.0.0', () => {
      console.log(`✅ API server listening on port ${port}`);
    });
  } catch (err) {
    console.error('❌ Fatal startup error:', err);
    process.exit(1);
  }
}

start();
