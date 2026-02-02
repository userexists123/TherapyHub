import knex from "knex";
import type { Knex } from "knex";

/**
 * We create the Knex instance lazily.
 * This prevents DB connection attempts during local dev.
 */

let knexInstance: Knex | null = null;

export function getDb(): Knex {
  if (process.env.USE_MOCK_DB === "true") {
    throw new Error("Attempted to access DB while USE_MOCK_DB=true");
  }

  if (!knexInstance) {
    knexInstance = knex({
      client: "pg",
      connection: {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 5432),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        ssl: { rejectUnauthorized: false },
      },
    });
  }

  return knexInstance;
}
