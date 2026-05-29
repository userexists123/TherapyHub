import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  const exists = await knex.schema.hasTable('PasswordResetToken');

  if (exists) {
    return;
  }

  await knex.schema.createTable('PasswordResetToken', (table) => {
    table.text('id').primary();

    table.text('userId').notNullable();
    table.string('email', 320).notNullable();

    table.string('tokenHash', 64).notNullable().unique();

    table.timestamp('expiresAt', { useTz: false }).notNullable();
    table.timestamp('consumedAt', { useTz: false }).nullable();

    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();

    table
      .foreign('userId')
      .references('id')
      .inTable('User')
      .onDelete('CASCADE');

    table.index(['userId']);
    table.index(['email']);
    table.index(['tokenHash']);
    table.index(['expiresAt']);
    table.index(['userId', 'consumedAt']);
  });

  await knex.raw(`
    CREATE UNIQUE INDEX passwordresettoken_one_unconsumed_per_user_idx
    ON "PasswordResetToken" ("userId")
    WHERE "consumedAt" IS NULL
  `);

  await knex.raw(`
    ALTER TABLE "PasswordResetToken"
    ADD CONSTRAINT passwordresettoken_expiry_check
    CHECK ("expiresAt" > "createdAt")
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS passwordresettoken_one_unconsumed_per_user_idx');
  await knex.schema.dropTableIfExists('PasswordResetToken');
}