import type { Knex } from 'knex';

const OLD_MEMBER_CONSTRAINT = 'appointment_membermembership_org_fk';
const NEW_MEMBER_CONSTRAINT = 'appointment_membermembership_fk';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE "Appointment"
    DROP CONSTRAINT IF EXISTS "${OLD_MEMBER_CONSTRAINT}"
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${NEW_MEMBER_CONSTRAINT}"
    FOREIGN KEY ("memberMembershipId")
    REFERENCES "OrgMembership"("id")
    ON DELETE RESTRICT
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE "Appointment"
    DROP CONSTRAINT IF EXISTS "${NEW_MEMBER_CONSTRAINT}"
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${OLD_MEMBER_CONSTRAINT}"
    FOREIGN KEY ("memberMembershipId", "orgId")
    REFERENCES "OrgMembership"("id", "orgId")
    ON DELETE RESTRICT
  `);
}