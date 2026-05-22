import type { Knex } from 'knex';
import 'dotenv/config';
import { buildDatabaseConnectionConfig } from './src/config/env';

const config: Knex.Config = {
  client: 'pg',
  connection: buildDatabaseConnectionConfig(),
  migrations: {
    directory: './src/db/migrations',
    extension: 'ts',
  },
};

export default config;