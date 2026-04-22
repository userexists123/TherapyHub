import type { Knex } from 'knex';

const CONSTRAINT_NAME = 'appointment_benefitenrollmentid_fk';
const INDEX_NAME = 'appointment_orgid_benefitenrollmentid_idx';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('Appointment', (table) => {
    table.text('benefitEnrollmentId').nullable();
    table.index(['orgId', 'benefitEnrollmentId'], INDEX_NAME);
  });

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${CONSTRAINT_NAME}"
    FOREIGN KEY ("benefitEnrollmentId")
    REFERENCES "EmployeeBenefitEnrollment"("id")
    ON DELETE SET NULL
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE "Appointment"
    DROP CONSTRAINT IF EXISTS "${CONSTRAINT_NAME}"
  `);

  await knex.schema.alterTable('Appointment', (table) => {
    table.dropIndex(['orgId', 'benefitEnrollmentId'], INDEX_NAME);
    table.dropColumn('benefitEnrollmentId');
  });
}