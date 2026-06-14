import type { Knex } from 'knex';

const AVAILABILITY_EXCEPTION_TYPES = ['cancelled', 'edited'] as const;

const RULE_TIME_RANGE_CHECK = 'availability_rule_time_range_check';
const RULE_WEEKDAYS_CHECK = 'availability_rule_weekdays_check';
const RULE_VALID_RANGE_CHECK = 'availability_rule_valid_range_check';
const RULE_THERAPIST_ORG_FK = 'availability_rule_therapist_org_fk';
const EXCEPTION_TYPE_CHECK = 'availability_rule_exception_type_check';
const EXCEPTION_EDITED_RANGE_CHECK = 'availability_rule_exception_edited_range_check';
const EXCEPTION_RULE_FK = 'availability_rule_exception_rule_fk';
const EXCEPTION_REPLACEMENT_SLOT_FK = 'availability_rule_exception_replacement_slot_fk';
const RULE_THERAPIST_ACTIVE_INDEX = 'availability_rule_therapist_active_window_idx';
const EXCEPTION_RULE_DATE_UNIQUE = 'availability_rule_exception_rule_date_unique';

function quotedValues(values: readonly string[]) {
  return values.map((value) => `'${value}'`).join(', ');
}

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('AvailabilityRule', (table) => {
    table.text('id').primary();
    table.text('orgId').notNullable();
    table.text('therapistId').notNullable();
    table.specificType('weekdays', 'integer[]').notNullable();
    table.text('startTime').notNullable();
    table.text('endTime').notNullable();
    table.text('timezone').notNullable();
    table.date('validFrom').notNullable();
    table.date('validUntil').nullable();
    table.text('sessionMode').notNullable();
    table.boolean('isActive').notNullable().defaultTo(true);
    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();

    table.unique(['id', 'orgId'], {
      indexName: 'availability_rule_id_orgid_unique',
    });
  });

  await knex.raw(`
    ALTER TABLE "AvailabilityRule"
    ADD CONSTRAINT "${RULE_THERAPIST_ORG_FK}"
    FOREIGN KEY ("therapistId", "orgId")
    REFERENCES "Therapist"("id", "orgId")
    ON DELETE CASCADE
  `);

  await knex.raw(`
    ALTER TABLE "AvailabilityRule"
    ADD CONSTRAINT "${RULE_TIME_RANGE_CHECK}"
    CHECK (
      "startTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      AND "endTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      AND "endTime" > "startTime"
    )
  `);

  await knex.raw(`
    ALTER TABLE "AvailabilityRule"
    ADD CONSTRAINT "${RULE_WEEKDAYS_CHECK}"
    CHECK (
      cardinality("weekdays") BETWEEN 1 AND 7
      AND "weekdays" <@ ARRAY[0,1,2,3,4,5,6]
    )
  `);

  await knex.raw(`
    ALTER TABLE "AvailabilityRule"
    ADD CONSTRAINT "${RULE_VALID_RANGE_CHECK}"
    CHECK ("validUntil" IS NULL OR "validUntil" >= "validFrom")
  `);

  await knex.schema.alterTable('AvailabilityRule', (table) => {
    table.index(['orgId', 'therapistId', 'isActive', 'validFrom'], RULE_THERAPIST_ACTIVE_INDEX);
  });

  await knex.schema.createTable('AvailabilityRuleException', (table) => {
    table.text('id').primary();
    table.text('ruleId').notNullable();
    table.text('orgId').notNullable();
    table.text('therapistId').notNullable();
    table.date('occurrenceDate').notNullable();
    table.text('exceptionType').notNullable();
    table.timestamp('replacementStartsAt', { useTz: false }).nullable();
    table.timestamp('replacementEndsAt', { useTz: false }).nullable();
    table.text('replacementSessionMode').nullable();
    table.text('replacementAvailabilitySlotId').nullable();
    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();
  });

  await knex.raw(`
    ALTER TABLE "AvailabilityRuleException"
    ADD CONSTRAINT "${EXCEPTION_TYPE_CHECK}"
    CHECK ("exceptionType" IN (${quotedValues(AVAILABILITY_EXCEPTION_TYPES)}))
  `);

  await knex.raw(`
    ALTER TABLE "AvailabilityRuleException"
    ADD CONSTRAINT "${EXCEPTION_EDITED_RANGE_CHECK}"
    CHECK (
      (
        "exceptionType" = 'cancelled'
        AND "replacementStartsAt" IS NULL
        AND "replacementEndsAt" IS NULL
        AND "replacementSessionMode" IS NULL
      )
      OR
      (
        "exceptionType" = 'edited'
        AND "replacementStartsAt" IS NOT NULL
        AND "replacementEndsAt" IS NOT NULL
        AND "replacementSessionMode" IS NOT NULL
        AND "replacementEndsAt" > "replacementStartsAt"
      )
    )
  `);

  await knex.raw(`
    ALTER TABLE "AvailabilityRuleException"
    ADD CONSTRAINT "${EXCEPTION_RULE_FK}"
    FOREIGN KEY ("ruleId", "orgId")
    REFERENCES "AvailabilityRule"("id", "orgId")
    ON DELETE CASCADE
  `);

  await knex.raw(`
    ALTER TABLE "AvailabilityRuleException"
    ADD CONSTRAINT "${EXCEPTION_REPLACEMENT_SLOT_FK}"
    FOREIGN KEY ("replacementAvailabilitySlotId", "therapistId", "orgId")
    REFERENCES "AvailabilitySlot"("id", "therapistId", "orgId")
    ON DELETE SET NULL
  `);

  await knex.schema.alterTable('AvailabilityRuleException', (table) => {
    table.unique(['ruleId', 'occurrenceDate'], EXCEPTION_RULE_DATE_UNIQUE);
    table.index(['orgId', 'therapistId', 'occurrenceDate'], 'availability_rule_exception_therapist_date_idx');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('AvailabilityRuleException', (table) => {
    table.dropIndex(['orgId', 'therapistId', 'occurrenceDate'], 'availability_rule_exception_therapist_date_idx');
    table.dropUnique(['ruleId', 'occurrenceDate'], EXCEPTION_RULE_DATE_UNIQUE);
  });

  await knex.schema.dropTableIfExists('AvailabilityRuleException');

  await knex.schema.alterTable('AvailabilityRule', (table) => {
    table.dropIndex(['orgId', 'therapistId', 'isActive', 'validFrom'], RULE_THERAPIST_ACTIVE_INDEX);
  });

  await knex.schema.dropTableIfExists('AvailabilityRule');
}