import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  const hasEmailVerifiedAt = await knex.schema.hasColumn('User', 'emailVerifiedAt');

  if (!hasEmailVerifiedAt) {
    await knex.schema.alterTable('User', (table) => {
      table.timestamp('emailVerifiedAt', { useTz: false }).nullable();
    });
  }

  await knex.schema.createTable('EmailVerificationToken', (table) => {
    table.text('id').primary();

    table.text('userId').notNullable();
    table.string('email', 320).notNullable();

    table.string('tokenHash', 64).notNullable().unique();

    table.timestamp('expiresAt', { useTz: false }).notNullable();
    table.timestamp('consumedAt', { useTz: false }).nullable();

    table.integer('resendCount').notNullable().defaultTo(0);
    table.timestamp('lastSentAt', { useTz: false }).notNullable();
    table.timestamp('lastResentAt', { useTz: false }).nullable();
    table.timestamp('nextResendAllowedAt', { useTz: false }).notNullable();

    table.timestamp('resendWindowStartedAt', { useTz: false }).notNullable();
    table.integer('resendWindowCount').notNullable().defaultTo(0);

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
    table.index(['nextResendAllowedAt']);
  });

  await knex.raw(`
    CREATE UNIQUE INDEX emailverificationtoken_one_unconsumed_per_user_idx
    ON "EmailVerificationToken" ("userId")
    WHERE "consumedAt" IS NULL
  `);

  await knex.raw(`
    ALTER TABLE "EmailVerificationToken"
    ADD CONSTRAINT emailverificationtoken_expiry_check
    CHECK ("expiresAt" > "createdAt")
  `);

  await knex.raw(`
    ALTER TABLE "EmailVerificationToken"
    ADD CONSTRAINT emailverificationtoken_resend_count_check
    CHECK ("resendCount" >= 0 AND "resendWindowCount" >= 0)
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS emailverificationtoken_one_unconsumed_per_user_idx');
  await knex.schema.dropTableIfExists('EmailVerificationToken');

  const hasEmailVerifiedAt = await knex.schema.hasColumn('User', 'emailVerifiedAt');

  if (hasEmailVerifiedAt) {
    await knex.schema.alterTable('User', (table) => {
      table.dropColumn('emailVerifiedAt');
    });
  }
}