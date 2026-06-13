import type { Knex } from 'knex';

const RESCHEDULE_STATUSES = ['requested', 'accepted', 'declined', 'cancelled'];

const STATUS_CHECK = 'appointment_reschedule_request_status_check';
const APPOINTMENT_FK = 'appointment_reschedule_request_appointment_fk';
const OLD_SLOT_FK = 'appointment_reschedule_request_old_slot_fk';
const REQUESTED_SLOT_FK = 'appointment_reschedule_request_requested_slot_fk';
const REQUESTED_BY_USER_FK = 'appointment_reschedule_request_requested_by_user_fk';
const REQUESTED_BY_MEMBERSHIP_FK =
  'appointment_reschedule_request_requested_by_membership_fk';
const RESPONDER_USER_FK = 'appointment_reschedule_request_responder_user_fk';
const RESPONDER_MEMBERSHIP_FK =
  'appointment_reschedule_request_responder_membership_fk';
const OPEN_REQUEST_INDEX =
  'appointment_reschedule_request_one_open_per_appointment_idx';
const APPOINTMENT_STATUS_INDEX =
  'appointment_reschedule_request_appointment_status_idx';
const REQUESTED_SLOT_INDEX =
  'appointment_reschedule_request_requested_slot_idx';
const REQUESTED_BY_INDEX =
  'appointment_reschedule_request_requested_by_membership_idx';

function quotedValues(values: readonly string[]) {
  return values.map((value) => `'${value}'`).join(', ');
}

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('AppointmentRescheduleRequest', (table) => {
    table.text('id').primary();
    table.text('orgId').notNullable();
    table.text('appointmentId').notNullable();
    table.text('oldAvailabilitySlotId').notNullable();
    table.text('requestedAvailabilitySlotId').notNullable();
    table.timestamp('oldStartsAt', { useTz: false }).notNullable();
    table.timestamp('oldEndsAt', { useTz: false }).notNullable();
    table.timestamp('requestedStartsAt', { useTz: false }).notNullable();
    table.timestamp('requestedEndsAt', { useTz: false }).notNullable();
    table.text('requestedSessionMode').notNullable();
    table.text('requestedByUserId').notNullable();
    table.text('requestedByMembershipId').notNullable();
    table.text('responderUserId').nullable();
    table.text('responderMembershipId').nullable();
    table.text('status').notNullable().defaultTo('requested');
    table.text('responseReason').nullable();
    table.timestamp('acceptedAt', { useTz: false }).nullable();
    table.timestamp('declinedAt', { useTz: false }).nullable();
    table.timestamp('cancelledAt', { useTz: false }).nullable();
    table.timestamp('createdAt', { useTz: false }).notNullable();
    table.timestamp('updatedAt', { useTz: false }).notNullable();

    table.unique(['id', 'orgId'], {
      indexName: 'appointment_reschedule_request_id_orgid_unique',
    });
  });

  await knex.raw(`
    ALTER TABLE "AppointmentRescheduleRequest"
    ADD CONSTRAINT "${STATUS_CHECK}"
    CHECK ("status" IN (${quotedValues(RESCHEDULE_STATUSES)}))
  `);

  await knex.raw(`
    ALTER TABLE "AppointmentRescheduleRequest"
    ADD CONSTRAINT "${APPOINTMENT_FK}"
    FOREIGN KEY ("appointmentId", "orgId")
    REFERENCES "Appointment"("id", "orgId")
    ON DELETE CASCADE
  `);

  await knex.raw(`
    ALTER TABLE "AppointmentRescheduleRequest"
    ADD CONSTRAINT "${OLD_SLOT_FK}"
    FOREIGN KEY ("oldAvailabilitySlotId")
    REFERENCES "AvailabilitySlot"("id")
    ON DELETE RESTRICT
  `);

  await knex.raw(`
    ALTER TABLE "AppointmentRescheduleRequest"
    ADD CONSTRAINT "${REQUESTED_SLOT_FK}"
    FOREIGN KEY ("requestedAvailabilitySlotId")
    REFERENCES "AvailabilitySlot"("id")
    ON DELETE RESTRICT
  `);

  await knex.raw(`
    ALTER TABLE "AppointmentRescheduleRequest"
    ADD CONSTRAINT "${REQUESTED_BY_USER_FK}"
    FOREIGN KEY ("requestedByUserId")
    REFERENCES "User"("id")
    ON DELETE RESTRICT
  `);

  await knex.raw(`
    ALTER TABLE "AppointmentRescheduleRequest"
    ADD CONSTRAINT "${REQUESTED_BY_MEMBERSHIP_FK}"
    FOREIGN KEY ("requestedByMembershipId")
    REFERENCES "OrgMembership"("id")
    ON DELETE RESTRICT
  `);

  await knex.raw(`
    ALTER TABLE "AppointmentRescheduleRequest"
    ADD CONSTRAINT "${RESPONDER_USER_FK}"
    FOREIGN KEY ("responderUserId")
    REFERENCES "User"("id")
    ON DELETE SET NULL
  `);

  await knex.raw(`
    ALTER TABLE "AppointmentRescheduleRequest"
    ADD CONSTRAINT "${RESPONDER_MEMBERSHIP_FK}"
    FOREIGN KEY ("responderMembershipId")
    REFERENCES "OrgMembership"("id")
    ON DELETE SET NULL
  `);

  await knex.raw(`
    CREATE UNIQUE INDEX "${OPEN_REQUEST_INDEX}"
    ON "AppointmentRescheduleRequest" ("appointmentId")
    WHERE "status" = 'requested'
  `);

  await knex.schema.alterTable('AppointmentRescheduleRequest', (table) => {
    table.index(['appointmentId', 'status'], APPOINTMENT_STATUS_INDEX);
    table.index(['requestedAvailabilitySlotId'], REQUESTED_SLOT_INDEX);
    table.index(['requestedByMembershipId'], REQUESTED_BY_INDEX);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('AppointmentRescheduleRequest', (table) => {
    table.dropIndex(['requestedByMembershipId'], REQUESTED_BY_INDEX);
    table.dropIndex(['requestedAvailabilitySlotId'], REQUESTED_SLOT_INDEX);
    table.dropIndex(['appointmentId', 'status'], APPOINTMENT_STATUS_INDEX);
  });

  await knex.raw(`DROP INDEX IF EXISTS "${OPEN_REQUEST_INDEX}"`);
  await knex.schema.dropTableIfExists('AppointmentRescheduleRequest');
}