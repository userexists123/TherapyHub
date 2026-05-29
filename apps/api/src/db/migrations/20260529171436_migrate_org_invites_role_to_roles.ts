import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  const hasRoleColumn = await knex.schema.hasColumn('OrgInvite', 'role');
  const hasRolesColumn = await knex.schema.hasColumn('OrgInvite', 'roles');

  await knex.transaction(async (trx) => {
    if (!hasRolesColumn) {
      await trx.schema.alterTable('OrgInvite', (table) => {
        table.jsonb('roles').nullable();
      });
    }

    if (hasRoleColumn) {
      await trx.raw(`
        UPDATE "OrgInvite"
        SET "roles" = jsonb_build_array("role")
        WHERE "roles" IS NULL
          AND "role" IS NOT NULL
      `);
    }

    await trx.raw(`
      UPDATE "OrgInvite"
      SET "roles" = '["Member"]'::jsonb
      WHERE "roles" IS NULL
         OR jsonb_typeof("roles") <> 'array'
         OR jsonb_array_length("roles") = 0
    `);

    await trx.schema.alterTable('OrgInvite', (table) => {
      table.jsonb('roles').notNullable().alter();
    });

    await trx.raw(`
      ALTER TABLE "OrgInvite"
      DROP CONSTRAINT IF EXISTS "org_invite_roles_array_check"
    `);

    await trx.raw(`
      ALTER TABLE "OrgInvite"
      ADD CONSTRAINT "org_invite_roles_array_check"
      CHECK (
        jsonb_typeof("roles") = 'array'
        AND jsonb_array_length("roles") >= 1
      )
    `);

    if (hasRoleColumn) {
      await trx.schema.alterTable('OrgInvite', (table) => {
        table.dropColumn('role');
      });
    }
  });
}

export async function down(knex: Knex): Promise<void> {
  const hasRoleColumn = await knex.schema.hasColumn('OrgInvite', 'role');
  const hasRolesColumn = await knex.schema.hasColumn('OrgInvite', 'roles');

  await knex.transaction(async (trx) => {
    if (!hasRoleColumn) {
      await trx.schema.alterTable('OrgInvite', (table) => {
        table.string('role', 50).nullable();
      });
    }

    if (hasRolesColumn) {
      await trx.raw(`
        UPDATE "OrgInvite"
        SET "role" = COALESCE("roles"->>0, 'Member')
        WHERE "role" IS NULL
      `);
    }

    await trx.schema.alterTable('OrgInvite', (table) => {
      table.string('role', 50).notNullable().alter();
    });

    await trx.raw(`
      ALTER TABLE "OrgInvite"
      DROP CONSTRAINT IF EXISTS "org_invite_roles_array_check"
    `);

    if (hasRolesColumn) {
      await trx.schema.alterTable('OrgInvite', (table) => {
        table.dropColumn('roles');
      });
    }
  });
}