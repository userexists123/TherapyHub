import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL');

  const providerAccountExists = await knex.schema.hasTable('ProviderAccount');

  if (!providerAccountExists) {
    await knex.schema.createTable('ProviderAccount', (table) => {
      table.text('id').primary();
      table.text('userId').notNullable();
      table.string('provider', 40).notNullable();
      table.text('providerAccountId').notNullable();
      table.string('email', 320).notNullable();
      table.boolean('emailVerified').notNullable().defaultTo(false);
      table.string('displayName', 180).nullable();
      table.text('avatarUrl').nullable();
      table.timestamp('createdAt', { useTz: false }).notNullable();
      table.timestamp('updatedAt', { useTz: false }).notNullable();
      table.timestamp('lastLoginAt', { useTz: false }).nullable();

      table
        .foreign('userId')
        .references('id')
        .inTable('User')
        .onDelete('CASCADE');

      table.unique(['provider', 'providerAccountId'], {
        indexName: 'provideraccount_provider_account_unique',
      });
      table.unique(['provider', 'userId'], {
        indexName: 'provideraccount_provider_user_unique',
      });
      table.index(['userId'], 'provideraccount_userid_idx');
      table.index(['provider', 'email'], 'provideraccount_provider_email_idx');
    });

    await knex.raw(`
      ALTER TABLE "ProviderAccount"
      ADD CONSTRAINT "provideraccount_provider_check"
      CHECK ("provider" IN ('google'))
    `);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('ProviderAccount');
}