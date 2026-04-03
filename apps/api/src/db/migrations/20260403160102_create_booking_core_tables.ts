import type { Knex } from 'knex';

const SESSION_MODES = ['in_person', 'virtual', 'hybrid'];
const APPOINTMENT_STATUSES = ['scheduled', 'completed', 'cancelled', 'no_show'];

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('OrgMembership', (table) => {
    table.unique(['id', 'orgId'], {
      indexName: 'orgmembership_id_orgid_unique',
    });
  });

  await knex.schema.createTable('Therapist', (table) => {
    table.text('id').primary();
    table.text('orgId').notNullable();
    table.text('membershipId').notNullable();
    table.string('fullName', 150).notNullable();
    table.text('bio').nullable();
    table.jsonb('specialties').notNullable().defaultTo(knex.raw("'[]'::jsonb"));
    table.jsonb('languages').notNullable().defaultTo(knex.raw("'[]'::jsonb"));

    table
      .enu('sessionMode', SESSION_MODES, {
        useNative: false,
        enumName: 'session_mode',
      })
      .notNullable()
      .defaultTo('hybrid');

    table.boolean('isActive').notNullable().defaultTo(true);
    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();

    table.unique(['membershipId'], { indexName: 'therapist_membershipid_unique' });
    table.unique(['id', 'orgId'], { indexName: 'therapist_id_orgid_unique' });

    table
      .foreign('orgId')
      .references('id')
      .inTable('Organization')
      .onDelete('CASCADE');

    table
      .foreign(['membershipId', 'orgId'], 'therapist_membership_org_fk')
      .references(['id', 'orgId'])
      .inTable('OrgMembership')
      .onDelete('CASCADE');

    table.index(['orgId']);
    table.index(['orgId', 'isActive']);
    table.index(['orgId', 'fullName']);
  });

  await knex.schema.createTable('AvailabilitySlot', (table) => {
    table.text('id').primary();
    table.text('orgId').notNullable();
    table.text('therapistId').notNullable();
    table.timestamp('startsAt', { useTz: false }).notNullable();
    table.timestamp('endsAt', { useTz: false }).notNullable();

    table
      .enu('sessionMode', SESSION_MODES, {
        useNative: false,
        enumName: 'session_mode',
      })
      .notNullable();

    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();

    table.unique(['id', 'therapistId', 'orgId'], {
      indexName: 'availabilityslot_id_therapistid_orgid_unique',
    });

    table.unique(['therapistId', 'startsAt', 'endsAt', 'sessionMode'], {
      indexName: 'availabilityslot_unique_exact_slot_per_mode',
    });

    table
      .foreign('orgId')
      .references('id')
      .inTable('Organization')
      .onDelete('CASCADE');

    table
      .foreign(['therapistId', 'orgId'], 'availabilityslot_therapist_org_fk')
      .references(['id', 'orgId'])
      .inTable('Therapist')
      .onDelete('CASCADE');

    table.index(['orgId']);
    table.index(['therapistId']);
    table.index(['orgId', 'therapistId', 'startsAt']);
  });

  await knex.raw(`
    ALTER TABLE "AvailabilitySlot"
    ADD CONSTRAINT availabilityslot_time_range_check
    CHECK ("endsAt" > "startsAt")
  `);

  await knex.schema.createTable('Appointment', (table) => {
    table.text('id').primary();
    table.text('orgId').notNullable();
    table.text('therapistId').notNullable();
    table.text('availabilitySlotId').notNullable();
    table.text('memberMembershipId').notNullable();

    table
      .enu('status', APPOINTMENT_STATUSES, {
        useNative: false,
        enumName: 'appointment_status',
      })
      .notNullable()
      .defaultTo('scheduled');

    table.timestamp('startsAt', { useTz: false }).notNullable();
    table.timestamp('endsAt', { useTz: false }).notNullable();

    table
      .enu('sessionMode', SESSION_MODES, {
        useNative: false,
        enumName: 'session_mode',
      })
      .notNullable();

    table.timestamp('bookedAt', { useTz: false }).notNullable();
    table.timestamp('cancelledAt', { useTz: false }).nullable();
    table.text('cancellationReason').nullable();
    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();

    table.unique(['id', 'orgId'], { indexName: 'appointment_id_orgid_unique' });

    table
      .foreign('orgId')
      .references('id')
      .inTable('Organization')
      .onDelete('CASCADE');

    table
      .foreign(['therapistId', 'orgId'], 'appointment_therapist_org_fk')
      .references(['id', 'orgId'])
      .inTable('Therapist')
      .onDelete('RESTRICT');

    table
      .foreign(
        ['availabilitySlotId', 'therapistId', 'orgId'],
        'appointment_slot_therapist_org_fk'
      )
      .references(['id', 'therapistId', 'orgId'])
      .inTable('AvailabilitySlot')
      .onDelete('RESTRICT');

    table
      .foreign(['memberMembershipId', 'orgId'], 'appointment_membermembership_org_fk')
      .references(['id', 'orgId'])
      .inTable('OrgMembership')
      .onDelete('RESTRICT');

    table.index(['orgId']);
    table.index(['orgId', 'status']);
    table.index(['therapistId', 'startsAt']);
    table.index(['memberMembershipId', 'startsAt']);
    table.index(['availabilitySlotId']);
  });

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT appointment_time_range_check
    CHECK ("endsAt" > "startsAt")
  `);

  await knex.raw(`
    CREATE UNIQUE INDEX appointment_one_active_booking_per_slot_idx
    ON "Appointment" ("availabilitySlotId")
    WHERE "status" IN ('scheduled', 'completed', 'no_show')
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS appointment_one_active_booking_per_slot_idx');

  await knex.schema.dropTableIfExists('Appointment');
  await knex.schema.dropTableIfExists('AvailabilitySlot');
  await knex.schema.dropTableIfExists('Therapist');

  await knex.schema.alterTable('OrgMembership', (table) => {
    table.dropUnique(['id', 'orgId'], 'orgmembership_id_orgid_unique');
  });
}