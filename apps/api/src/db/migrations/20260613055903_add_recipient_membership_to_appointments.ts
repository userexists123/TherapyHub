import type { Knex } from 'knex';

const RECIPIENT_MEMBERSHIP_FK = 'appointment_recipient_membership_fk';
const RECIPIENT_MEMBERSHIP_INDEX = 'appointment_recipient_membership_idx';

export async function up(knex: Knex): Promise<void> {
  const hasColumn = await knex.schema.hasColumn(
    'Appointment',
    'recipientMembershipId'
  );

  if (!hasColumn) {
    await knex.schema.alterTable('Appointment', (table) => {
      table.text('recipientMembershipId').nullable();
    });
  }

  await knex.raw(`
    UPDATE "Appointment"
    SET "recipientMembershipId" = COALESCE("recipientMembershipId", "memberMembershipId")
    WHERE "recipientMembershipId" IS NULL
  `);

  await knex.schema.alterTable('Appointment', (table) => {
    table.text('recipientMembershipId').notNullable().alter();
  });

  await knex.raw(`
    ALTER TABLE "Appointment"
    DROP CONSTRAINT IF EXISTS "${RECIPIENT_MEMBERSHIP_FK}"
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${RECIPIENT_MEMBERSHIP_FK}"
    FOREIGN KEY ("recipientMembershipId")
    REFERENCES "OrgMembership"("id")
    ON DELETE RESTRICT
  `);

  await knex.schema.alterTable('Appointment', (table) => {
    table.index(['recipientMembershipId', 'startsAt'], RECIPIENT_MEMBERSHIP_INDEX);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('Appointment', (table) => {
    table.dropIndex(['recipientMembershipId', 'startsAt'], RECIPIENT_MEMBERSHIP_INDEX);
  });

  await knex.raw(`
    ALTER TABLE "Appointment"
    DROP CONSTRAINT IF EXISTS "${RECIPIENT_MEMBERSHIP_FK}"
  `);

  const hasColumn = await knex.schema.hasColumn(
    'Appointment',
    'recipientMembershipId'
  );

  if (hasColumn) {
    await knex.schema.alterTable('Appointment', (table) => {
      table.dropColumn('recipientMembershipId');
    });
  }
}