import { createClient } from "redis";

export const redisClient = createClient({
  url: process.env.REDIS_URL,
  socket: {
    connectTimeout: 5000,
    reconnectStrategy: (retries) => {
      if (retries > 10) {
        console.error("❌ Redis retry limit reached");
        return new Error("Redis retry limit reached");
      }
      return Math.min(retries * 200, 2000);
    },
  },
});

export async function connectRedis() {
  if (redisClient.isOpen) return;

  redisClient.on("error", (err) => {
    console.error("❌ Redis Client Error:", err);
  });

  redisClient.on("reconnecting", () => {
    console.warn("⚠ Redis reconnecting...");
  });

  redisClient.on("ready", () => {
    console.log("✅ Redis ready");
  });

  await redisClient.connect();
  await redisClient.ping();

  console.log("✅ Redis connected & ping successful");
}