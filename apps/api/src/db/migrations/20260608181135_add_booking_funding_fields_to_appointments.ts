import type { Knex } from 'knex';

const BOOKING_FUNDING_TYPES = ['ORG_BENEFIT', 'PERSONAL'];
const PAYMENT_STATUSES = [
  'NOT_REQUIRED',
  'PENDING',
  'PAID',
  'FAILED',
  'CANCELLED',
  'REFUNDED',
];

const FUNDING_TYPE_CHECK = 'appointment_booking_funding_type_check';
const PAYMENT_STATUS_CHECK = 'appointment_payment_status_check';
const SPONSOR_ORG_FK = 'appointment_sponsor_org_fk';
const RECIPIENT_USER_FK = 'appointment_recipient_user_fk';
const BENEFIT_SPONSOR_CHECK = 'appointment_benefit_sponsor_check';
const PERSONAL_BENEFIT_CHECK = 'appointment_personal_benefit_check';
const SPONSOR_INDEX = 'appointment_sponsor_org_idx';
const RECIPIENT_INDEX = 'appointment_recipient_user_idx';
const FUNDING_INDEX = 'appointment_booking_funding_type_idx';
const PAYMENT_INDEX = 'appointment_payment_status_idx';

function quotedValues(values: readonly string[]) {
  return values.map((value) => `'${value}'`).join(', ');
}

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('Appointment', (table) => {
    table.text('bookingFundingType').nullable();
    table.text('sponsorOrgId').nullable();
    table.text('recipientUserId').nullable();
    table.text('paymentStatus').nullable();
  });

  await knex.raw(`
    WITH appointment_backfill AS (
      SELECT
        appointment."id" AS "appointmentId",
        member_user."id" AS "recipientUserId",
        enrollment."orgId" AS "sponsorOrgId",
        CASE
          WHEN appointment."benefitEnrollmentId" IS NOT NULL THEN 'ORG_BENEFIT'
          ELSE 'PERSONAL'
        END AS "bookingFundingType",
        CASE
          WHEN appointment."benefitEnrollmentId" IS NOT NULL THEN 'NOT_REQUIRED'
          ELSE 'PENDING'
        END AS "paymentStatus"
      FROM "Appointment" AS appointment
      JOIN "OrgMembership" AS member_membership
        ON member_membership."id" = appointment."memberMembershipId"
      JOIN "User" AS member_user
        ON member_user."id" = member_membership."userId"
      LEFT JOIN "EmployeeBenefitEnrollment" AS enrollment
        ON enrollment."id" = appointment."benefitEnrollmentId"
    )
    UPDATE "Appointment" AS appointment
    SET
      "bookingFundingType" = appointment_backfill."bookingFundingType",
      "sponsorOrgId" = appointment_backfill."sponsorOrgId",
      "recipientUserId" = appointment_backfill."recipientUserId",
      "paymentStatus" = appointment_backfill."paymentStatus"
    FROM appointment_backfill
    WHERE appointment_backfill."appointmentId" = appointment."id"
  `);

  await knex.raw(`
    UPDATE "Appointment"
    SET
      "bookingFundingType" = COALESCE("bookingFundingType", 'PERSONAL'),
      "paymentStatus" = COALESCE("paymentStatus", 'PENDING')
  `);

  await knex.schema.alterTable('Appointment', (table) => {
    table.text('bookingFundingType').notNullable().alter();
    table.text('recipientUserId').notNullable().alter();
    table.text('paymentStatus').notNullable().alter();
  });

  await knex.raw(`
    ALTER TABLE "Appointment"
    ALTER COLUMN "bookingFundingType" SET DEFAULT 'PERSONAL',
    ALTER COLUMN "paymentStatus" SET DEFAULT 'PENDING'
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${FUNDING_TYPE_CHECK}"
    CHECK ("bookingFundingType" IN (${quotedValues(BOOKING_FUNDING_TYPES)}))
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${PAYMENT_STATUS_CHECK}"
    CHECK ("paymentStatus" IN (${quotedValues(PAYMENT_STATUSES)}))
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${SPONSOR_ORG_FK}"
    FOREIGN KEY ("sponsorOrgId")
    REFERENCES "Organization"("id")
    ON DELETE SET NULL
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${RECIPIENT_USER_FK}"
    FOREIGN KEY ("recipientUserId")
    REFERENCES "User"("id")
    ON DELETE RESTRICT
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${BENEFIT_SPONSOR_CHECK}"
    CHECK (
      "bookingFundingType" <> 'ORG_BENEFIT'
      OR (
        "benefitEnrollmentId" IS NOT NULL
        AND "sponsorOrgId" IS NOT NULL
      )
    )
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${PERSONAL_BENEFIT_CHECK}"
    CHECK (
      "bookingFundingType" <> 'PERSONAL'
      OR "benefitEnrollmentId" IS NULL
    )
  `);

  await knex.schema.alterTable('Appointment', (table) => {
    table.index(['sponsorOrgId', 'startsAt'], SPONSOR_INDEX);
    table.index(['recipientUserId', 'startsAt'], RECIPIENT_INDEX);
    table.index(['bookingFundingType'], FUNDING_INDEX);
    table.index(['paymentStatus'], PAYMENT_INDEX);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('Appointment', (table) => {
    table.dropIndex(['paymentStatus'], PAYMENT_INDEX);
    table.dropIndex(['bookingFundingType'], FUNDING_INDEX);
    table.dropIndex(['recipientUserId', 'startsAt'], RECIPIENT_INDEX);
    table.dropIndex(['sponsorOrgId', 'startsAt'], SPONSOR_INDEX);
  });

  await knex.raw(
    `ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "${PERSONAL_BENEFIT_CHECK}"`
  );
  await knex.raw(
    `ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "${BENEFIT_SPONSOR_CHECK}"`
  );
  await knex.raw(
    `ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "${RECIPIENT_USER_FK}"`
  );
  await knex.raw(
    `ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "${SPONSOR_ORG_FK}"`
  );
  await knex.raw(
    `ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "${PAYMENT_STATUS_CHECK}"`
  );
  await knex.raw(
    `ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "${FUNDING_TYPE_CHECK}"`
  );

  await knex.schema.alterTable('Appointment', (table) => {
    table.dropColumn('paymentStatus');
    table.dropColumn('recipientUserId');
    table.dropColumn('sponsorOrgId');
    table.dropColumn('bookingFundingType');
  });
}