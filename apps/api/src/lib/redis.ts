import { createClient } from "redis";

export const redisClient = createClient({
  url: process.env.REDIS_URL,
});

export async function connectRedis() {
  redisClient.on("error", (err: Error) => {
    console.error("Redis error", err);
  });

  if (!redisClient.isOpen) {
    await redisClient.connect();
    console.log("✅ Redis connected");
  }
}