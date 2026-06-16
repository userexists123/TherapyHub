import type { Knex } from 'knex';

const OLD_MEMBER_ORG_UNIQUE = 'employeebenefitenrollment_member_org_unique';
const MEMBER_PROGRAM_UNIQUE = 'employeebenefitenrollment_member_program_unique';
const BENEFIT_PROGRAM_PRIORITY_CHECK = 'benefitprogram_priority_check';
const BENEFIT_PROGRAM_PRIORITY_INDEX = 'benefitprogram_priority_idx';
const ENROLLMENT_MEMBER_ACTIVE_WINDOW_INDEX =
  'benefitenrollment_member_active_window_idx';
const ENROLLMENT_MEMBER_SELECTED_INDEX = 'benefitenrollment_member_selected_idx';

const LEDGER_EVENT_TYPE_CHECK = 'benefitusageledger_event_type_check';
const LEDGER_QUANTITY_CHECK = 'benefitusageledger_quantity_check';
const LEDGER_BALANCE_AFTER_CHECK = 'benefitusageledger_balance_after_check';
const LEDGER_ENROLLMENT_ORG_FK = 'benefitusageledger_enrollment_org_fk';
const LEDGER_PROGRAM_ORG_FK = 'benefitusageledger_program_org_fk';
const LEDGER_MEMBER_ORG_FK = 'benefitusageledger_member_org_fk';
const LEDGER_APPOINTMENT_FK = 'benefitusageledger_appointment_fk';
const LEDGER_CREATED_BY_USER_FK = 'benefitusageledger_created_by_user_fk';
const LEDGER_CREATED_BY_MEMBERSHIP_FK =
  'benefitusageledger_created_by_membership_fk';
const LEDGER_ORG_CREATED_INDEX = 'benefitusageledger_org_created_idx';
const LEDGER_ENROLLMENT_CREATED_INDEX =
  'benefitusageledger_enrollment_created_idx';
const LEDGER_APPOINTMENT_INDEX = 'benefitusageledger_appointment_idx';

const LEDGER_EVENT_TYPES = ['CONSUME', 'RELEASE', 'ADJUST', 'RESET'] as const;

function sqlStringList(values: readonly string[]) {
  return values.map((value) => `'${value}'`).join(', ');
}

export async function up(knex: Knex): Promise<void> {
  const hasBenefitProgramPriority = await knex.schema.hasColumn(
    'BenefitProgram',
    'priority'
  );

  if (!hasBenefitProgramPriority) {
    await knex.schema.alterTable('BenefitProgram', (table) => {
      table.integer('priority').notNullable().defaultTo(0);
    });
  }

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${BENEFIT_PROGRAM_PRIORITY_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    ADD CONSTRAINT "${BENEFIT_PROGRAM_PRIORITY_CHECK}"
    CHECK ("priority" >= 0)
  `);

  await knex.schema.alterTable('BenefitProgram', (table) => {
    table.index(['orgId', 'isActive', 'priority'], BENEFIT_PROGRAM_PRIORITY_INDEX);
  });

  const hasSelectedAt = await knex.schema.hasColumn(
    'EmployeeBenefitEnrollment',
    'selectedAt'
  );

  if (!hasSelectedAt) {
    await knex.schema.alterTable('EmployeeBenefitEnrollment', (table) => {
      table.timestamp('selectedAt', { useTz: false }).nullable();
    });
  }

  await knex.raw(`
    ALTER TABLE "EmployeeBenefitEnrollment"
    DROP CONSTRAINT IF EXISTS "${OLD_MEMBER_ORG_UNIQUE}"
  `);

  await knex.raw(`
    ALTER TABLE "EmployeeBenefitEnrollment"
    DROP CONSTRAINT IF EXISTS "${MEMBER_PROGRAM_UNIQUE}"
  `);

  await knex.schema.alterTable('EmployeeBenefitEnrollment', (table) => {
    table.unique(['memberMembershipId', 'programId', 'orgId'], {
      indexName: MEMBER_PROGRAM_UNIQUE,
    });

    table.index(
      ['orgId', 'memberMembershipId', 'isActive', 'validFrom', 'validUntil'],
      ENROLLMENT_MEMBER_ACTIVE_WINDOW_INDEX
    );

    table.index(
      ['orgId', 'memberMembershipId', 'selectedAt'],
      ENROLLMENT_MEMBER_SELECTED_INDEX
    );
  });

  const hasLedgerTable = await knex.schema.hasTable('BenefitUsageLedger');

  if (!hasLedgerTable) {
    await knex.schema.createTable('BenefitUsageLedger', (table) => {
      table.text('id').primary();
      table.text('orgId').notNullable();
      table.text('enrollmentId').notNullable();
      table.text('programId').notNullable();
      table.text('memberMembershipId').notNullable();
      table.text('appointmentId').nullable();
      table.text('eventType').notNullable();
      table.integer('quantity').notNullable();
      table.integer('balanceAfter').notNullable();
      table.text('reason').nullable();
      table.jsonb('metadata').notNullable().defaultTo(knex.raw("'{}'::jsonb"));
      table.timestamp('createdAt', { useTz: false }).notNullable();
      table.text('createdByUserId').nullable();
      table.text('createdByMembershipId').nullable();

      table
        .foreign(['enrollmentId', 'orgId'], LEDGER_ENROLLMENT_ORG_FK)
        .references(['id', 'orgId'])
        .inTable('EmployeeBenefitEnrollment')
        .onDelete('CASCADE');

      table
        .foreign(['programId', 'orgId'], LEDGER_PROGRAM_ORG_FK)
        .references(['id', 'orgId'])
        .inTable('BenefitProgram')
        .onDelete('CASCADE');

      table
        .foreign(['memberMembershipId', 'orgId'], LEDGER_MEMBER_ORG_FK)
        .references(['id', 'orgId'])
        .inTable('OrgMembership')
        .onDelete('CASCADE');

      table
        .foreign('appointmentId', LEDGER_APPOINTMENT_FK)
        .references('id')
        .inTable('Appointment')
        .onDelete('SET NULL');

      table
        .foreign('createdByUserId', LEDGER_CREATED_BY_USER_FK)
        .references('id')
        .inTable('User')
        .onDelete('SET NULL');

      table
        .foreign('createdByMembershipId', LEDGER_CREATED_BY_MEMBERSHIP_FK)
        .references('id')
        .inTable('OrgMembership')
        .onDelete('SET NULL');

      table.index(['orgId', 'createdAt'], LEDGER_ORG_CREATED_INDEX);
      table.index(['enrollmentId', 'createdAt'], LEDGER_ENROLLMENT_CREATED_INDEX);
      table.index(['appointmentId'], LEDGER_APPOINTMENT_INDEX);
    });
  }

  await knex.raw(`
    ALTER TABLE "BenefitUsageLedger"
    DROP CONSTRAINT IF EXISTS "${LEDGER_EVENT_TYPE_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitUsageLedger"
    ADD CONSTRAINT "${LEDGER_EVENT_TYPE_CHECK}"
    CHECK ("eventType" IN (${sqlStringList(LEDGER_EVENT_TYPES)}))
  `);

  await knex.raw(`
    ALTER TABLE "BenefitUsageLedger"
    DROP CONSTRAINT IF EXISTS "${LEDGER_QUANTITY_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitUsageLedger"
    ADD CONSTRAINT "${LEDGER_QUANTITY_CHECK}"
    CHECK (
      ("eventType" IN ('CONSUME', 'ADJUST') AND "quantity" > 0)
      OR ("eventType" = 'RELEASE' AND "quantity" < 0)
      OR ("eventType" = 'RESET')
    )
  `);

  await knex.raw(`
    ALTER TABLE "BenefitUsageLedger"
    DROP CONSTRAINT IF EXISTS "${LEDGER_BALANCE_AFTER_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "BenefitUsageLedger"
    ADD CONSTRAINT "${LEDGER_BALANCE_AFTER_CHECK}"
    CHECK ("balanceAfter" >= 0)
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('BenefitUsageLedger');

  await knex.schema.alterTable('EmployeeBenefitEnrollment', (table) => {
    table.dropIndex(
      ['orgId', 'memberMembershipId', 'selectedAt'],
      ENROLLMENT_MEMBER_SELECTED_INDEX
    );

    table.dropIndex(
      ['orgId', 'memberMembershipId', 'isActive', 'validFrom', 'validUntil'],
      ENROLLMENT_MEMBER_ACTIVE_WINDOW_INDEX
    );
  });

  await knex.raw(`
    ALTER TABLE "EmployeeBenefitEnrollment"
    DROP CONSTRAINT IF EXISTS "${MEMBER_PROGRAM_UNIQUE}"
  `);

  await knex.schema.alterTable('EmployeeBenefitEnrollment', (table) => {
    table.unique(['memberMembershipId', 'orgId'], {
      indexName: OLD_MEMBER_ORG_UNIQUE,
    });
  });

  const hasSelectedAt = await knex.schema.hasColumn(
    'EmployeeBenefitEnrollment',
    'selectedAt'
  );

  if (hasSelectedAt) {
    await knex.schema.alterTable('EmployeeBenefitEnrollment', (table) => {
      table.dropColumn('selectedAt');
    });
  }

  await knex.schema.alterTable('BenefitProgram', (table) => {
    table.dropIndex(['orgId', 'isActive', 'priority'], BENEFIT_PROGRAM_PRIORITY_INDEX);
  });

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    DROP CONSTRAINT IF EXISTS "${BENEFIT_PROGRAM_PRIORITY_CHECK}"
  `);

  const hasBenefitProgramPriority = await knex.schema.hasColumn(
    'BenefitProgram',
    'priority'
  );

  if (hasBenefitProgramPriority) {
    await knex.schema.alterTable('BenefitProgram', (table) => {
      table.dropColumn('priority');
    });
  }
}