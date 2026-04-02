import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('OrgInvite', (table) => {
    table.uuid('id').primary();
    table.uuid('orgId').notNullable();
    table.string('email', 320).notNullable();
    table.string('role', 50).notNullable();
    table.string('tokenHash', 128).notNullable().unique();
    table.uuid('invitedByUserId').notNullable();

    table
      .enu('status', ['pending', 'accepted', 'expired', 'revoked'], {
        useNative: false,
        enumName: 'org_invite_status',
      })
      .notNullable()
      .defaultTo('pending');

    table.timestamp('expiresAt', { useTz: false }).notNullable();
    table.timestamp('acceptedAt', { useTz: false }).nullable();
    table.uuid('acceptedByUserId').nullable();

    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();

    table.index(['orgId']);
    table.index(['email']);
    table.index(['status']);
    table.index(['orgId', 'email']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('OrgInvite');
}