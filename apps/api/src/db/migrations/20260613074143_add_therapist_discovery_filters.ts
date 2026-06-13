import type { Knex } from "knex";

const THERAPIST_CITY_SEARCH_INDEX = "therapist_city_lower_search_idx";
const THERAPIST_LOCATION_SEARCH_INDEX = "therapist_location_lower_search_idx";
const THERAPIST_SESSION_MODE_ACTIVE_INDEX = "therapist_session_mode_active_idx";
const AVAILABILITY_DISCOVERY_WINDOW_INDEX =
  "availabilityslot_discovery_window_idx";
const ORGANIZATION_KIND_DISCOVERY_INDEX = "organization_kind_discovery_idx";
const ORGANIZATION_TYPE_DISCOVERY_INDEX = "organization_type_discovery_idx";

export async function up(knex: Knex): Promise<void> {
  const hasCity = await knex.schema.hasColumn("Therapist", "city");
  const hasLocation = await knex.schema.hasColumn("Therapist", "location");

  if (!hasCity || !hasLocation) {
    await knex.schema.alterTable("Therapist", (table) => {
      if (!hasCity) {
        table.string("city", 80).nullable();
      }

      if (!hasLocation) {
        table.string("location", 120).nullable();
      }
    });
  }

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${THERAPIST_CITY_SEARCH_INDEX}"
    ON "Therapist" (lower(coalesce("city", '')) text_pattern_ops)
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${THERAPIST_LOCATION_SEARCH_INDEX}"
    ON "Therapist" (lower(coalesce("location", '')) text_pattern_ops)
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${THERAPIST_SESSION_MODE_ACTIVE_INDEX}"
    ON "Therapist" ("sessionMode", "isActive")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${AVAILABILITY_DISCOVERY_WINDOW_INDEX}"
    ON "AvailabilitySlot" ("therapistId", "startsAt", "endsAt", "sessionMode")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${ORGANIZATION_KIND_DISCOVERY_INDEX}"
    ON "Organization" ("kind")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "${ORGANIZATION_TYPE_DISCOVERY_INDEX}"
    ON "Organization" ("type")
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP INDEX IF EXISTS "${ORGANIZATION_TYPE_DISCOVERY_INDEX}"`);
  await knex.raw(`DROP INDEX IF EXISTS "${ORGANIZATION_KIND_DISCOVERY_INDEX}"`);
  await knex.raw(
    `DROP INDEX IF EXISTS "${AVAILABILITY_DISCOVERY_WINDOW_INDEX}"`,
  );
  await knex.raw(
    `DROP INDEX IF EXISTS "${THERAPIST_SESSION_MODE_ACTIVE_INDEX}"`,
  );
  await knex.raw(`DROP INDEX IF EXISTS "${THERAPIST_LOCATION_SEARCH_INDEX}"`);
  await knex.raw(`DROP INDEX IF EXISTS "${THERAPIST_CITY_SEARCH_INDEX}"`);

  const hasCity = await knex.schema.hasColumn("Therapist", "city");
  const hasLocation = await knex.schema.hasColumn("Therapist", "location");

  if (hasCity || hasLocation) {
    await knex.schema.alterTable("Therapist", (table) => {
      if (hasLocation) {
        table.dropColumn("location");
      }

      if (hasCity) {
        table.dropColumn("city");
      }
    });
  }
}