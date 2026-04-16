import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('BenefitProgram', (table) => {
    table.text('id').primary();
    table.text('orgId').notNullable();
    table.string('name', 150).notNullable();
    table.text('description').nullable();
    table.integer('sessionsAllowed').notNullable();
    table.timestamp('validFrom', { useTz: false }).notNullable();
    table.timestamp('validUntil', { useTz: false }).notNullable();
    table.boolean('isActive').notNullable().defaultTo(true);
    table.jsonb('metadata').notNullable().defaultTo(knex.raw("'{}'::jsonb"));
    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();

    table.unique(['id', 'orgId'], {
      indexName: 'benefitprogram_id_orgid_unique',
    });

    table
      .foreign('orgId')
      .references('id')
      .inTable('Organization')
      .onDelete('CASCADE');

    table.index(['orgId']);
    table.index(['orgId', 'isActive']);
    table.index(['orgId', 'validFrom']);
    table.index(['orgId', 'validUntil']);
  });

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    ADD CONSTRAINT benefitprogram_sessions_allowed_check
    CHECK ("sessionsAllowed" > 0)
  `);

  await knex.raw(`
    ALTER TABLE "BenefitProgram"
    ADD CONSTRAINT benefitprogram_valid_window_check
    CHECK ("validUntil" > "validFrom")
  `);

  await knex.schema.createTable('EmployeeBenefitEnrollment', (table) => {
    table.text('id').primary();
    table.text('orgId').notNullable();
    table.text('programId').notNullable();
    table.text('memberMembershipId').notNullable();
    table.integer('sessionsAllowed').notNullable();
    table.integer('sessionsUsed').notNullable().defaultTo(0);
    table.timestamp('validFrom', { useTz: false }).notNullable();
    table.timestamp('validUntil', { useTz: false }).notNullable();
    table.boolean('isActive').notNullable().defaultTo(true);
    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();

    table.unique(['id', 'orgId'], {
      indexName: 'employeebenefitenrollment_id_orgid_unique',
    });

    table.unique(['memberMembershipId', 'orgId'], {
      indexName: 'employeebenefitenrollment_member_org_unique',
    });

    table
      .foreign('orgId')
      .references('id')
      .inTable('Organization')
      .onDelete('CASCADE');

    table
      .foreign(['programId', 'orgId'], 'benefitenrollment_program_org_fk')
      .references(['id', 'orgId'])
      .inTable('BenefitProgram')
      .onDelete('CASCADE');

    table
      .foreign(['memberMembershipId', 'orgId'], 'benefitenrollment_member_org_fk')
      .references(['id', 'orgId'])
      .inTable('OrgMembership')
      .onDelete('CASCADE');

    table.index(['orgId']);
    table.index(['programId']);
    table.index(['memberMembershipId']);
    table.index(['orgId', 'isActive']);
  });

  await knex.raw(`
    ALTER TABLE "EmployeeBenefitEnrollment"
    ADD CONSTRAINT benefitenrollment_sessions_allowed_check
    CHECK ("sessionsAllowed" > 0)
  `);

  await knex.raw(`
    ALTER TABLE "EmployeeBenefitEnrollment"
    ADD CONSTRAINT benefitenrollment_sessions_used_check
    CHECK ("sessionsUsed" >= 0 AND "sessionsUsed" <= "sessionsAllowed")
  `);

  await knex.raw(`
    ALTER TABLE "EmployeeBenefitEnrollment"
    ADD CONSTRAINT benefitenrollment_valid_window_check
    CHECK ("validUntil" > "validFrom")
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('EmployeeBenefitEnrollment');
  await knex.schema.dropTableIfExists('BenefitProgram');
}