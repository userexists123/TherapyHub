import { createClient } from "redis";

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

let listenersRegistered = false;

export async function connectRedis() {
  if (redisClient.isOpen) {
    return;
  }

  if (!listenersRegistered) {
    redisClient.on("error", (err) => {
      console.error("Redis client error:", err.message);
    });

    redisClient.on("reconnecting", () => {
      console.warn("Redis reconnecting...");
    });

    redisClient.on("ready", () => {
      console.info("Redis ready");
    });

    listenersRegistered = true;
  }

  await redisClient.connect();
  await redisClient.ping();

  console.info("Redis connected and ping successful");
}