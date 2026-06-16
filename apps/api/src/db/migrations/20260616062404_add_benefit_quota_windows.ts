import type { Knex } from 'knex';

const PROGRAM_QUOTA_PERIOD_UNIT_CHECK = 'benefitprogram_quota_period_unit_check';
const PROGRAM_ROLLOVER_POLICY_CHECK = 'benefitprogram_rollover_policy_check';
const PROGRAM_ANCHOR_MONTH_CHECK = 'benefitprogram_quota_anchor_month_check';
const PROGRAM_ANCHOR_DAY_CHECK = 'benefitprogram_quota_anchor_day_check';

const QUOTA_WINDOW_STATUS_CHECK = 'benefitquotawindow_status_check';
const QUOTA_WINDOW_SESSIONS_ALLOWED_CHECK =
  'benefitquotawindow_sessions_allowed_check';
const QUOTA_WINDOW_SESSIONS_USED_CHECK = 'benefitquotawindow_sessions_used_check';
const QUOTA_WINDOW_ROLLOVER_SESSIONS_CHECK =
  'benefitquotawindow_rollover_sessions_check';
const QUOTA_WINDOW_VALID_RANGE_CHECK = 'benefitquotawindow_valid_range_check';
const QUOTA_WINDOW_ENROLLMENT_ORG_FK = 'benefitquotawindow_enrollment_org_fk';
const QUOTA_WINDOW_PROGRAM_ORG_FK = 'benefitquotawindow_program_org_fk';
const QUOTA_WINDOW_MEMBER_ORG_FK = 'benefitquotawindow_member_org_fk';
const QUOTA_WINDOW_ROLLOVER_FK = 'benefitquotawindow_rollover_from_fk';
const QUOTA_WINDOW_UNIQUE = 'benefitquotawindow_enrollment_period_unique';
const QUOTA_WINDOW_ACTIVE_LOOKUP_INDEX = 'benefitquotawindow_active_lookup_idx';
const QUOTA_WINDOW_ENROLLMENT_INDEX = 'benefitquotawindow_enrollment_idx';
const QUOTA_WINDOW_PROGRAM_INDEX = 'benefitquotawindow_program_idx';
const LEDGER_QUOTA_WINDOW_FK = 'benefitusageledger_quota_window_fk';
const LEDGER_QUOTA_WINDOW_INDEX = 'benefitusageledger_quota_window_idx';

const QUOTA_PERIOD_UNITS = ['ANNUAL', 'MONTHLY', 'QUARTERLY'] as const;
const ROLLOVER_POLICIES = ['NO_ROLLOVER'] as const;
const WINDOW_STATUSES = ['ACTIVE', 'CLOSED'] as const;

function sqlStringList(values: readonly string[]) {
  return values.map((value) => `'${value}'`).join(', ');
}

async function addColumnIfMissing(
  knex: Knex,
  tableName: string,
  columnName: string,
  addColumn: (table: Knex.AlterTableBuilder) => void
) {
  const hasColumn = await knex.schema.hasColumn(tableName, columnName);

  if (!hasColumn) {
    await knex.schema.alterTable(tableName, addColumn);
  }
}

export async function up(knex: Knex): Promise<void> {
  await addColumnIfMissing(knex, 'BenefitProgram', 'quotaPeriodUnit', (table) => {
    table.text('quotaPeriodUnit').notNullable().defaultTo('ANNUAL');
  });

  await addColumnIfMissing(
    knex,
    'BenefitProgram',
    'quotaPeriodAnchorMonth',
    (table) => {
      table.integer('quotaPeriodAnchorMonth').nullable();
    }
  );

  await addColumnIfMissing(
    knex,
    'BenefitProgram',
    'quotaPeriodAnchorDay',
    (table) => {
      table.integer('quotaPeriodAnchorDay').nullable();
    }
  );

  await addColumnIfMissing(knex, 'BenefitProgram', 'rolloverPolicy', (table) => {
    table.text('rolloverPolicy').notNullable().defaultTo('NO_ROLLOVER');
  });

  await knex.raw(`
    UPDATE "BenefitProgram"
    SET
      "quotaPeriodUnit" = coalesce("quotaPeriodUnit", 'ANNUAL'),
      "quotaPeriodAnchorMonth" = coalesce("quotaPeriodAnchorMonth", extract(month from "validFrom")::int),
      "quotaPeriodAnchorDay" = coalesce("quotaPeriodAnchorDay", extract(day from "validFrom")::int),
      "rolloverPolicy" = coalesce("rolloverPolicy", 'NO_ROLLOVER')
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${PROGRAM_QUOTA_PERIOD_UNIT_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    ADD CONSTRAINT "${PROGRAM_QUOTA_PERIOD_UNIT_CHECK}"
    CHECK ("quotaPeriodUnit" IN (${sqlStringList(QUOTA_PERIOD_UNITS)}))
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${PROGRAM_ROLLOVER_POLICY_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    ADD CONSTRAINT "${PROGRAM_ROLLOVER_POLICY_CHECK}"
    CHECK ("rolloverPolicy" IN (${sqlStringList(ROLLOVER_POLICIES)}))
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${PROGRAM_ANCHOR_MONTH_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    ADD CONSTRAINT "${PROGRAM_ANCHOR_MONTH_CHECK}"
    CHECK ("quotaPeriodAnchorMonth" IS NULL OR ("quotaPeriodAnchorMonth" >= 1 AND "quotaPeriodAnchorMonth" <= 12))
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${PROGRAM_ANCHOR_DAY_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    ADD CONSTRAINT "${PROGRAM_ANCHOR_DAY_CHECK}"
    CHECK ("quotaPeriodAnchorDay" IS NULL OR ("quotaPeriodAnchorDay" >= 1 AND "quotaPeriodAnchorDay" <= 31))
  `);

  const hasQuotaWindowTable = await knex.schema.hasTable('BenefitQuotaWindow');

  if (!hasQuotaWindowTable) {
    await knex.schema.createTable('BenefitQuotaWindow', (table) => {
      table.text('id').primary();
      table.text('orgId').notNullable();
      table.text('programId').notNullable();
      table.text('enrollmentId').notNullable();
      table.text('memberMembershipId').notNullable();
      table.timestamp('windowStartsAt', { useTz: false }).notNullable();
      table.timestamp('windowEndsAt', { useTz: false }).notNullable();
      table.integer('sessionsAllowed').notNullable();
      table.integer('sessionsUsed').notNullable().defaultTo(0);
      table.text('rolloverPolicy').notNullable().defaultTo('NO_ROLLOVER');
      table.integer('rolloverSessions').notNullable().defaultTo(0);
      table.text('rolloverFromWindowId').nullable();
      table.text('status').notNullable().defaultTo('ACTIVE');
      table.timestamp('createdAt', { useTz: false }).notNullable();
      table.timestamp('updatedAt', { useTz: false }).notNullable();

      table.unique(['id', 'orgId'], {
        indexName: 'benefitquotawindow_id_orgid_unique',
      });

      table.unique(['enrollmentId', 'windowStartsAt', 'windowEndsAt'], {
        indexName: QUOTA_WINDOW_UNIQUE,
      });

      table
        .foreign(['enrollmentId', 'orgId'], QUOTA_WINDOW_ENROLLMENT_ORG_FK)
        .references(['id', 'orgId'])
        .inTable('EmployeeBenefitEnrollment')
        .onDelete('CASCADE');

      table
        .foreign(['programId', 'orgId'], QUOTA_WINDOW_PROGRAM_ORG_FK)
        .references(['id', 'orgId'])
        .inTable('BenefitProgram')
        .onDelete('CASCADE');

      table
        .foreign(['memberMembershipId', 'orgId'], QUOTA_WINDOW_MEMBER_ORG_FK)
        .references(['id', 'orgId'])
        .inTable('OrgMembership')
        .onDelete('CASCADE');

      table
        .foreign('rolloverFromWindowId', QUOTA_WINDOW_ROLLOVER_FK)
        .references('id')
        .inTable('BenefitQuotaWindow')
        .onDelete('SET NULL');

      table.index(
        ['orgId', 'memberMembershipId', 'status', 'windowStartsAt', 'windowEndsAt'],
        QUOTA_WINDOW_ACTIVE_LOOKUP_INDEX
      );
      table.index(['enrollmentId', 'windowStartsAt'], QUOTA_WINDOW_ENROLLMENT_INDEX);
      table.index(['programId', 'windowStartsAt'], QUOTA_WINDOW_PROGRAM_INDEX);
    });
  }

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    DROP CONSTRAINT IF EXISTS "${QUOTA_WINDOW_STATUS_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    ADD CONSTRAINT "${QUOTA_WINDOW_STATUS_CHECK}"
    CHECK ("status" IN (${sqlStringList(WINDOW_STATUSES)}))
  `);

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    DROP CONSTRAINT IF EXISTS "${QUOTA_WINDOW_SESSIONS_ALLOWED_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    ADD CONSTRAINT "${QUOTA_WINDOW_SESSIONS_ALLOWED_CHECK}"
    CHECK ("sessionsAllowed" > 0)
  `);

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    DROP CONSTRAINT IF EXISTS "${QUOTA_WINDOW_SESSIONS_USED_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    ADD CONSTRAINT "${QUOTA_WINDOW_SESSIONS_USED_CHECK}"
    CHECK ("sessionsUsed" >= 0 AND "sessionsUsed" <= "sessionsAllowed")
  `);

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    DROP CONSTRAINT IF EXISTS "${QUOTA_WINDOW_ROLLOVER_SESSIONS_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    ADD CONSTRAINT "${QUOTA_WINDOW_ROLLOVER_SESSIONS_CHECK}"
    CHECK ("rolloverSessions" >= 0)
  `);

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    DROP CONSTRAINT IF EXISTS "${QUOTA_WINDOW_VALID_RANGE_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitQuotaWindow"
    ADD CONSTRAINT "${QUOTA_WINDOW_VALID_RANGE_CHECK}"
    CHECK ("windowEndsAt" > "windowStartsAt")
  `);

  await knex.raw(`
    INSERT INTO "BenefitQuotaWindow" (
      "id",
      "orgId",
      "programId",
      "enrollmentId",
      "memberMembershipId",
      "windowStartsAt",
      "windowEndsAt",
      "sessionsAllowed",
      "sessionsUsed",
      "rolloverPolicy",
      "rolloverSessions",
      "rolloverFromWindowId",
      "status",
      "createdAt",
      "updatedAt"
    )
    SELECT
      gen_random_uuid()::text,
      enrollment."orgId",
      enrollment."programId",
      enrollment."id",
      enrollment."memberMembershipId",
      enrollment."validFrom",
      enrollment."validUntil",
      enrollment."sessionsAllowed",
      enrollment."sessionsUsed",
      coalesce(program."rolloverPolicy", 'NO_ROLLOVER'),
      0,
      NULL,
      CASE
        WHEN enrollment."isActive" = true
         AND enrollment."validFrom" <= now()
         AND enrollment."validUntil" >= now()
        THEN 'ACTIVE'
        ELSE 'CLOSED'
      END,
      enrollment."createdAt",
      enrollment."updatedAt"
    FROM "EmployeeBenefitEnrollment" enrollment
    JOIN "BenefitProgram" program
      ON program."id" = enrollment."programId"
     AND program."orgId" = enrollment."orgId"
    WHERE NOT EXISTS (
      SELECT 1
      FROM "BenefitQuotaWindow" window
      WHERE window."enrollmentId" = enrollment."id"
        AND window."windowStartsAt" = enrollment."validFrom"
        AND window."windowEndsAt" = enrollment."validUntil"
    )
  `);

  await addColumnIfMissing(knex, 'BenefitUsageLedger', 'quotaWindowId', (table) => {
    table.text('quotaWindowId').nullable();
  });

  await knex.raw(`
    UPDATE "BenefitUsageLedger" ledger
    SET "quotaWindowId" = window."id"
    FROM "BenefitQuotaWindow" window
    WHERE ledger."quotaWindowId" IS NULL
      AND window."enrollmentId" = ledger."enrollmentId"
      AND window."orgId" = ledger."orgId"
      AND ledger."createdAt" >= window."windowStartsAt"
      AND ledger."createdAt" <= window."windowEndsAt"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitUsageLedger"
    DROP CONSTRAINT IF EXISTS "${LEDGER_QUOTA_WINDOW_FK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitUsageLedger"
    ADD CONSTRAINT "${LEDGER_QUOTA_WINDOW_FK}"
    FOREIGN KEY ("quotaWindowId")
    REFERENCES "BenefitQuotaWindow" ("id")
    ON DELETE SET NULL
  `);

  const hasLedgerQuotaWindowIndex = await knex.schema.hasTable('BenefitUsageLedger');

  if (hasLedgerQuotaWindowIndex) {
    await knex.raw(`
      CREATE INDEX IF NOT EXISTS "${LEDGER_QUOTA_WINDOW_INDEX}"
      ON "BenefitUsageLedger" ("quotaWindowId")
    `);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS "${LEDGER_QUOTA_WINDOW_INDEX}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitUsageLedger"
    DROP CONSTRAINT IF EXISTS "${LEDGER_QUOTA_WINDOW_FK}"
  `);

  const hasLedgerQuotaWindowId = await knex.schema.hasColumn(
    'BenefitUsageLedger',
    'quotaWindowId'
  );

  if (hasLedgerQuotaWindowId) {
    await knex.schema.alterTable('BenefitUsageLedger', (table) => {
      table.dropColumn('quotaWindowId');
    });
  }

  await knex.schema.dropTableIfExists('BenefitQuotaWindow');

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${PROGRAM_QUOTA_PERIOD_UNIT_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${PROGRAM_ROLLOVER_POLICY_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${PROGRAM_ANCHOR_MONTH_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${PROGRAM_ANCHOR_DAY_CHECK}"
  `);

  for (const columnName of [
    'quotaPeriodUnit',
    'quotaPeriodAnchorMonth',
    'quotaPeriodAnchorDay',
    'rolloverPolicy',
  ]) {
    const hasColumn = await knex.schema.hasColumn('BenefitProgram', columnName);

    if (hasColumn) {
      await knex.schema.alterTable('BenefitProgram', (table) => {
        table.dropColumn(columnName);
      });
    }
  }
}