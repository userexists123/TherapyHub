import type { Knex } from 'knex';

async function addColumnIfMissing(
  knex: Knex,
  tableName: string,
  columnName: string,
  addColumn: (table: Knex.AlterTableBuilder) => void
) {
  const exists = await knex.schema.hasColumn(tableName, columnName);

  if (!exists) {
    await knex.schema.alterTable(tableName, addColumn);
  }
}

async function dropColumnIfExists(
  knex: Knex,
  tableName: string,
  columnName: string
) {
  const exists = await knex.schema.hasColumn(tableName, columnName);

  if (exists) {
    await knex.schema.alterTable(tableName, (table) => {
      table.dropColumn(columnName);
    });
  }
}

export async function up(knex: Knex): Promise<void> {
  await addColumnIfMissing(knex, 'OrgInvite', 'revokedAt', (table) => {
    table.timestamp('revokedAt', { useTz: false }).nullable();
  });

  await addColumnIfMissing(knex, 'OrgInvite', 'revokedByUserId', (table) => {
    table.text('revokedByUserId').nullable();
  });

  await addColumnIfMissing(knex, 'OrgInvite', 'lastSentAt', (table) => {
    table.timestamp('lastSentAt', { useTz: false }).nullable();
  });

  await addColumnIfMissing(knex, 'OrgInvite', 'lastSentByUserId', (table) => {
    table.text('lastSentByUserId').nullable();
  });

  await addColumnIfMissing(knex, 'OrgInvite', 'resendCount', (table) => {
    table.integer('resendCount').notNullable().defaultTo(0);
  });

  await knex.raw(`
    UPDATE "OrgInvite"
    SET "resendCount" = 0
    WHERE "resendCount" IS NULL
  `);

  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'orginvite_revokedbyuserid_foreign'
      ) THEN
        ALTER TABLE "OrgInvite"
          ADD CONSTRAINT orginvite_revokedbyuserid_foreign
          FOREIGN KEY ("revokedByUserId") REFERENCES "User"("id") ON DELETE SET NULL;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'orginvite_lastsentbyuserid_foreign'
      ) THEN
        ALTER TABLE "OrgInvite"
          ADD CONSTRAINT orginvite_lastsentbyuserid_foreign
          FOREIGN KEY ("lastSentByUserId") REFERENCES "User"("id") ON DELETE SET NULL;
      END IF;
    END $$;
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "orginvite_org_status_created_idx"
      ON "OrgInvite" ("orgId", "status", "createdAt")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "orginvite_expires_at_idx"
      ON "OrgInvite" ("expiresAt")
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS "orginvite_expires_at_idx"');
  await knex.raw('DROP INDEX IF EXISTS "orginvite_org_status_created_idx"');

  await knex.raw(
    'ALTER TABLE "OrgInvite" DROP CONSTRAINT IF EXISTS orginvite_lastsentbyuserid_foreign'
  );
  await knex.raw(
    'ALTER TABLE "OrgInvite" DROP CONSTRAINT IF EXISTS orginvite_revokedbyuserid_foreign'
  );

  await dropColumnIfExists(knex, 'OrgInvite', 'resendCount');
  await dropColumnIfExists(knex, 'OrgInvite', 'lastSentByUserId');
  await dropColumnIfExists(knex, 'OrgInvite', 'lastSentAt');
  await dropColumnIfExists(knex, 'OrgInvite', 'revokedByUserId');
  await dropColumnIfExists(knex, 'OrgInvite', 'revokedAt');
}