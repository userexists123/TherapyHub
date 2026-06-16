import type { Knex } from 'knex';

const NOTE_VISIBILITY_CHECK = 'appointmentnote_visibility_check';
const OUTCOME_VISIBILITY_CHECK = 'appointmentoutcome_visibility_check';
const NOTE_APPOINTMENT_FK = 'appointmentnote_appointment_provider_fk';
const OUTCOME_APPOINTMENT_FK = 'appointmentoutcome_appointment_provider_fk';
const NOTE_THERAPIST_FK = 'appointmentnote_therapist_provider_fk';
const OUTCOME_THERAPIST_FK = 'appointmentoutcome_therapist_provider_fk';
const NOTE_AUTHOR_USER_FK = 'appointmentnote_author_user_fk';
const OUTCOME_AUTHOR_USER_FK = 'appointmentoutcome_author_user_fk';
const NOTE_AUTHOR_MEMBERSHIP_FK = 'appointmentnote_author_membership_fk';
const OUTCOME_AUTHOR_MEMBERSHIP_FK = 'appointmentoutcome_author_membership_fk';
const NOTE_APPOINTMENT_INDEX = 'appointmentnote_appointment_idx';
const NOTE_THERAPIST_INDEX = 'appointmentnote_therapist_idx';
const OUTCOME_APPOINTMENT_INDEX = 'appointmentoutcome_appointment_idx';
const OUTCOME_THERAPIST_INDEX = 'appointmentoutcome_therapist_idx';

const NOTE_VISIBILITIES = ['PRIVATE_PROVIDER', 'PROVIDER_ORG'] as const;
const OUTCOME_VISIBILITIES = [
  'PRIVATE_PROVIDER',
  'PROVIDER_ORG',
  'MEMBER_SUMMARY',
] as const;

function sqlStringList(values: readonly string[]) {
  return values.map((value) => `'${value}'`).join(', ');
}

export async function up(knex: Knex): Promise<void> {
  const hasAppointmentNoteTable = await knex.schema.hasTable('AppointmentNote');

  if (!hasAppointmentNoteTable) {
    await knex.schema.createTable('AppointmentNote', (table) => {
      table.text('id').primary();
      table.text('appointmentId').notNullable();
      table.text('providerOrgId').notNullable();
      table.text('therapistId').notNullable();
      table.text('authorUserId').notNullable();
      table.text('authorMembershipId').notNullable();
      table.text('visibility').notNullable().defaultTo('PRIVATE_PROVIDER');
      table.text('content').notNullable();
      table.timestamp('createdAt', { useTz: false }).notNullable();
      table.timestamp('updatedAt', { useTz: false }).notNullable();

      table
        .foreign(['appointmentId', 'providerOrgId'], NOTE_APPOINTMENT_FK)
        .references(['id', 'orgId'])
        .inTable('Appointment')
        .onDelete('CASCADE');

      table
        .foreign(['therapistId', 'providerOrgId'], NOTE_THERAPIST_FK)
        .references(['id', 'orgId'])
        .inTable('Therapist')
        .onDelete('CASCADE');

      table
        .foreign('authorUserId', NOTE_AUTHOR_USER_FK)
        .references('id')
        .inTable('User')
        .onDelete('RESTRICT');

      table
        .foreign(['authorMembershipId', 'providerOrgId'], NOTE_AUTHOR_MEMBERSHIP_FK)
        .references(['id', 'orgId'])
        .inTable('OrgMembership')
        .onDelete('RESTRICT');

      table.index(['providerOrgId', 'appointmentId', 'createdAt'], NOTE_APPOINTMENT_INDEX);
      table.index(['providerOrgId', 'therapistId', 'createdAt'], NOTE_THERAPIST_INDEX);
    });
  }

  await knex.raw(`
    ALTER TABLE "AppointmentNote"
    DROP CONSTRAINT IF EXISTS "${NOTE_VISIBILITY_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "AppointmentNote"
    ADD CONSTRAINT "${NOTE_VISIBILITY_CHECK}"
    CHECK ("visibility" IN (${sqlStringList(NOTE_VISIBILITIES)}))
  `);

  const hasAppointmentOutcomeTable = await knex.schema.hasTable('AppointmentOutcome');

  if (!hasAppointmentOutcomeTable) {
    await knex.schema.createTable('AppointmentOutcome', (table) => {
      table.text('id').primary();
      table.text('appointmentId').notNullable();
      table.text('providerOrgId').notNullable();
      table.text('therapistId').notNullable();
      table.text('authorUserId').notNullable();
      table.text('authorMembershipId').notNullable();
      table.text('visibility').notNullable().defaultTo('PROVIDER_ORG');
      table.text('summary').notNullable();
      table.text('recommendation').nullable();
      table.timestamp('createdAt', { useTz: false }).notNullable();
      table.timestamp('updatedAt', { useTz: false }).notNullable();

      table
        .foreign(['appointmentId', 'providerOrgId'], OUTCOME_APPOINTMENT_FK)
        .references(['id', 'orgId'])
        .inTable('Appointment')
        .onDelete('CASCADE');

      table
        .foreign(['therapistId', 'providerOrgId'], OUTCOME_THERAPIST_FK)
        .references(['id', 'orgId'])
        .inTable('Therapist')
        .onDelete('CASCADE');

      table
        .foreign('authorUserId', OUTCOME_AUTHOR_USER_FK)
        .references('id')
        .inTable('User')
        .onDelete('RESTRICT');

      table
        .foreign(['authorMembershipId', 'providerOrgId'], OUTCOME_AUTHOR_MEMBERSHIP_FK)
        .references(['id', 'orgId'])
        .inTable('OrgMembership')
        .onDelete('RESTRICT');

      table.index(['providerOrgId', 'appointmentId', 'createdAt'], OUTCOME_APPOINTMENT_INDEX);
      table.index(['providerOrgId', 'therapistId', 'createdAt'], OUTCOME_THERAPIST_INDEX);
    });
  }

  await knex.raw(`
    ALTER TABLE "AppointmentOutcome"
    DROP CONSTRAINT IF EXISTS "${OUTCOME_VISIBILITY_CHECK}"
  `);

  await knex.raw(`
    ALTER TABLE "AppointmentOutcome"
    ADD CONSTRAINT "${OUTCOME_VISIBILITY_CHECK}"
    CHECK ("visibility" IN (${sqlStringList(OUTCOME_VISIBILITIES)}))
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('AppointmentOutcome');
  await knex.schema.dropTableIfExists('AppointmentNote');
}