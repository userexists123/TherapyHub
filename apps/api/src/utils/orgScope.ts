import type { Knex } from 'knex';

type Executor = Knex | Knex.Transaction;

export function scopedToOrg<TRecord extends object>(
  executor: Executor,
  tableName: string,
  orgId: string,
  column = 'orgId'
) {
  return executor<TRecord>(tableName).where(column, orgId);
}