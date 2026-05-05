import type { Knex } from 'knex';

const ORG_ROLES = ['OrgAdmin', 'Therapist', 'Member'] as const;
const ORG_MEMBERSHIP_ROLES_CHECK = 'orgmembership_roles_check';

function quotedValues(values: readonly string[]) {
  return values.map((value) => `'${value}'`).join(', ');
}

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('OrgMembership', (table) => {
    table.jsonb('roles').nullable();
  });

  await knex.raw(`
    UPDATE "OrgMembership"
    SET "roles" = jsonb_build_array("role")
    WHERE "roles" IS NULL
  `);

  await knex.schema.alterTable('OrgMembership', (table) => {
    table
      .jsonb('roles')
      .notNullable()
      .defaultTo(knex.raw("'[]'::jsonb"))
      .alter();
  });

  await knex.raw(`
    ALTER TABLE "OrgMembership"
    ADD CONSTRAINT "${ORG_MEMBERSHIP_ROLES_CHECK}"
    CHECK (
      jsonb_typeof("roles") = 'array'
      AND jsonb_array_length("roles") > 0
      AND NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text("roles") AS role_value(value)
        WHERE role_value.value NOT IN (${quotedValues(ORG_ROLES)})
      )
    )
  `);

  await knex.schema.alterTable('OrgMembership', (table) => {
    table.dropColumn('role');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('OrgMembership', (table) => {
    table.string('role', 32).nullable();
  });

  await knex.raw(`
    UPDATE "OrgMembership"
    SET "role" = "roles"->>0
    WHERE "role" IS NULL
  `);

  await knex.schema.alterTable('OrgMembership', (table) => {
    table.string('role', 32).notNullable().alter();
  });

  await knex.raw(
    `ALTER TABLE "OrgMembership" DROP CONSTRAINT IF EXISTS "${ORG_MEMBERSHIP_ROLES_CHECK}"`
  );

  await knex.schema.alterTable('OrgMembership', (table) => {
    table.dropColumn('roles');
  });
}