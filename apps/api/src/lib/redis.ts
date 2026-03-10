import { createClient } from 'redis';

export const redisClient = createClient({
  url: process.env.REDIS_URL,
  socket: {
    connectTimeout: 10000,
    keepAlive: true,
    reconnectStrategy: (retries) => {
      console.warn(`Redis reconnect attempt ${retries}`);
      return Math.min(retries * 500, 5000);
    },
  },
});

export async function connectRedis() {
  if (redisClient.isOpen) {
    console.log('redis open', redisClient.isOpen);
    return;
  }

  redisClient.on('error', (err) => {
    console.error('Redis Client Error:', err);
    process.exit(1);
  });

  redisClient.on('reconnecting', () => {
    console.warn('Redis reconnecting...');
  });

  redisClient.on('ready', () => {
    console.log('Redis ready');
  });

  redisClient.on('end', async () => {
    console.error('❌ Redis connection closed. Attempting reconnect...');
    try {
      await redisClient.connect();
    } catch (err) {
      console.error('Reconnect failed:', err);
    }
  });

  await redisClient.connect();
  await redisClient.ping();

  console.log('Redis connected & ping successful');
}
