import type { Knex } from 'knex';

const ORGANIZATION_KINDS = [
  'personal_consumer',
  'consumer_org',
  'provider_org',
  'solo_provider',
] as const;

const ORGANIZATION_CATEGORIES = [
  'company',
  'school',
  'college',
  'clinic',
  'group_practice',
  'solo',
  'individual',
  'other',
] as const;

const ORGANIZATION_KIND_CHECK = 'organization_kind_check';
const ORGANIZATION_CATEGORY_CHECK = 'organization_category_check';

function quotedValues(values: readonly string[]) {
  return values.map((value) => `'${value}'`).join(', ');
}

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('Organization', (table) => {
    table.string('kind', 32).nullable();
    table.string('category', 32).nullable();
    table.boolean('isInternal').notNullable().defaultTo(false);
  });

  await knex('Organization')
    .where({ type: 'company' })
    .update({ kind: 'consumer_org', category: 'company' });

  await knex('Organization')
    .where({ type: 'clinic' })
    .update({ kind: 'provider_org', category: 'clinic' });

  await knex('Organization')
    .where({ type: 'solo' })
    .update({ kind: 'solo_provider', category: 'solo' });

  await knex('Organization')
    .whereNull('kind')
    .update({ kind: 'provider_org', category: 'other' });

  await knex.schema.alterTable('Organization', (table) => {
    table.string('kind', 32).notNullable().alter();
    table.string('category', 32).notNullable().alter();
  });

  await knex.schema.raw(
    `ALTER TABLE "Organization" ADD CONSTRAINT "${ORGANIZATION_KIND_CHECK}" CHECK ("kind" IN (${quotedValues(ORGANIZATION_KINDS)}))`
  );

  await knex.schema.raw(
    `ALTER TABLE "Organization" ADD CONSTRAINT "${ORGANIZATION_CATEGORY_CHECK}" CHECK ("category" IN (${quotedValues(ORGANIZATION_CATEGORIES)}))`
  );

  await knex.schema.alterTable('Organization', (table) => {
    table.index(['kind'], 'organization_kind_idx');
    table.index(['category'], 'organization_category_idx');
    table.index(['kind', 'category'], 'organization_kind_category_idx');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('Organization', (table) => {
    table.dropIndex(['kind', 'category'], 'organization_kind_category_idx');
    table.dropIndex(['category'], 'organization_category_idx');
    table.dropIndex(['kind'], 'organization_kind_idx');
  });

  await knex.schema.raw(
    `ALTER TABLE "Organization" DROP CONSTRAINT IF EXISTS "${ORGANIZATION_CATEGORY_CHECK}"`
  );

  await knex.schema.raw(
    `ALTER TABLE "Organization" DROP CONSTRAINT IF EXISTS "${ORGANIZATION_KIND_CHECK}"`
  );

  await knex.schema.alterTable('Organization', (table) => {
    table.dropColumn('isInternal');
    table.dropColumn('category');
    table.dropColumn('kind');
  });
}