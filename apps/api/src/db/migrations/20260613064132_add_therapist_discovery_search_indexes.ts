import type { Knex } from 'knex';

const THERAPIST_FULL_NAME_SEARCH_INDEX = 'therapist_full_name_lower_search_idx';
const THERAPIST_SPECIALTIES_GIN_INDEX = 'therapist_specialties_gin_idx';
const THERAPIST_LANGUAGES_GIN_INDEX = 'therapist_languages_gin_idx';
const ORGANIZATION_NAME_SEARCH_INDEX = 'organization_name_lower_search_idx';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${THERAPIST_FULL_NAME_SEARCH_INDEX}"
    ON "Therapist" (lower("fullName") text_pattern_ops)
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${THERAPIST_SPECIALTIES_GIN_INDEX}"
    ON "Therapist" USING GIN ("specialties")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${THERAPIST_LANGUAGES_GIN_INDEX}"
    ON "Therapist" USING GIN ("languages")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${ORGANIZATION_NAME_SEARCH_INDEX}"
    ON "Organization" (lower("name") text_pattern_ops)
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP INDEX IF EXISTS "${ORGANIZATION_NAME_SEARCH_INDEX}"`);
  await knex.raw(`DROP INDEX IF EXISTS "${THERAPIST_LANGUAGES_GIN_INDEX}"`);
  await knex.raw(`DROP INDEX IF EXISTS "${THERAPIST_SPECIALTIES_GIN_INDEX}"`);
  await knex.raw(`DROP INDEX IF EXISTS "${THERAPIST_FULL_NAME_SEARCH_INDEX}"`);
}