import type { Knex } from 'knex';

const NEXT_STATUSES = [
  'pending',
  'confirmed',
  'declined',
  'cancelled',
  'completed',
  'no_show',
];

const PREVIOUS_STATUSES = [
  'scheduled',
  'completed',
  'cancelled',
  'no_show',
];

async function dropStatusCheckConstraint(knex: Knex) {
  await knex.raw(`
    DO $$
    DECLARE constraint_name text;
    BEGIN
      SELECT con.conname
      INTO constraint_name
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
      WHERE rel.relname = 'Appointment'
        AND nsp.nspname = 'public'
        AND con.contype = 'c'
        AND pg_get_constraintdef(con.oid) ILIKE '%status%';

      IF constraint_name IS NOT NULL THEN
        EXECUTE format(
          'ALTER TABLE public."Appointment" DROP CONSTRAINT %I',
          constraint_name
        );
      END IF;
    END $$;
  `);
}

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    UPDATE public."Appointment"
    SET "status" = 'confirmed'
    WHERE "status" = 'scheduled'
  `);

  await knex.raw(`
    DROP INDEX IF EXISTS public.appointment_one_active_booking_per_slot_idx
  `);

  await dropStatusCheckConstraint(knex);

  await knex.raw(`
    ALTER TABLE public."Appointment"
    ALTER COLUMN "status" DROP DEFAULT
  `);

  await knex.raw(`
    ALTER TABLE public."Appointment"
    ADD CONSTRAINT appointment_status_check
    CHECK ("status" IN (${NEXT_STATUSES.map((status) => `'${status}'`).join(', ')}))
  `);

  await knex.raw(`
    ALTER TABLE public."Appointment"
    ALTER COLUMN "status" SET DEFAULT 'pending'
  `);

  await knex.raw(`
    CREATE UNIQUE INDEX appointment_one_active_booking_per_slot_idx
    ON public."Appointment" ("availabilitySlotId")
    WHERE "status" IN ('pending', 'confirmed', 'completed', 'no_show')
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    UPDATE public."Appointment"
    SET "status" = 'scheduled'
    WHERE "status" IN ('pending', 'confirmed')
  `);

  await knex.raw(`
    UPDATE public."Appointment"
    SET "status" = 'cancelled'
    WHERE "status" = 'declined'
  `);

  await knex.raw(`
    DROP INDEX IF EXISTS public.appointment_one_active_booking_per_slot_idx
  `);

  await dropStatusCheckConstraint(knex);

  await knex.raw(`
    ALTER TABLE public."Appointment"
    ALTER COLUMN "status" DROP DEFAULT
  `);

  await knex.raw(`
    ALTER TABLE public."Appointment"
    ADD CONSTRAINT appointment_status_check
    CHECK ("status" IN (${PREVIOUS_STATUSES.map((status) => `'${status}'`).join(', ')}))
  `);

  await knex.raw(`
    ALTER TABLE public."Appointment"
    ALTER COLUMN "status" SET DEFAULT 'scheduled'
  `);

  await knex.raw(`
    CREATE UNIQUE INDEX appointment_one_active_booking_per_slot_idx
    ON public."Appointment" ("availabilitySlotId")
    WHERE "status" IN ('scheduled', 'completed', 'no_show')
  `);
}