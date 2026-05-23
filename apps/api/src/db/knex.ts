import knex from 'knex';
import type { Knex } from 'knex';
import { buildDatabaseConnectionConfig } from '../config/env';

let knexInstance: Knex | null = null;

export function getDb(): Knex {
  if (!knexInstance) {
    knexInstance = knex({
      client: 'pg',
      connection: buildDatabaseConnectionConfig(),
    });
  }

  return knexInstance;
}