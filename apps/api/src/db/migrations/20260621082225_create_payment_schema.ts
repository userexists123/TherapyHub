import type { Knex } from 'knex';

const PAYMENT_GATEWAY_PROVIDERS = ['razorpay_test', 'razorpay_live'] as const;

const INVOICE_TYPES = ['SELF_PAY', 'ORG_INVOICE'] as const;

const INVOICE_STATUSES = [
  'DRAFT',
  'OPEN',
  'PAID',
  'VOID',
  'UNCOLLECTIBLE',
] as const;

const PAYMENT_RECORD_STATUSES = [
  'REQUIRES_CHECKOUT',
  'CHECKOUT_CREATED',
  'AUTHORIZED',
  'CAPTURED',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'REFUNDED',
] as const;

const TRANSACTION_TYPES = [
  'ORDER_CREATED',
  'CHECKOUT_OPENED',
  'PAYMENT_AUTHORIZED',
  'PAYMENT_CAPTURED',
  'PAYMENT_FAILED',
  'PAYMENT_CANCELLED',
  'REFUND_CREATED',
  'REFUND_PROCESSED',
] as const;

const TRANSACTION_STATUSES = [
  'PENDING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
] as const;

const WEBHOOK_EVENT_STATUSES = [
  'RECEIVED',
  'PROCESSING',
  'PROCESSED',
  'FAILED',
  'IGNORED',
] as const;

const INVOICE_TYPE_CHECK = 'invoice_type_check';
const INVOICE_STATUS_CHECK = 'invoice_status_check';
const INVOICE_AMOUNT_CHECK = 'invoice_amount_check';
const INVOICE_CURRENCY_CHECK = 'invoice_currency_check';
const INVOICE_CUSTOMER_CHECK = 'invoice_customer_check';

const PAYMENT_PROVIDER_CHECK = 'payment_provider_check';
const PAYMENT_STATUS_CHECK = 'payment_record_status_check';
const PAYMENT_AMOUNT_CHECK = 'payment_amount_check';
const PAYMENT_CURRENCY_CHECK = 'payment_currency_check';
const PAYMENT_RAZORPAY_PROVIDER_CHECK = 'payment_razorpay_provider_check';

const TRANSACTION_PROVIDER_CHECK = 'transaction_provider_check';
const TRANSACTION_TYPE_CHECK = 'transaction_type_check';
const TRANSACTION_STATUS_CHECK = 'transaction_status_check';
const TRANSACTION_AMOUNT_CHECK = 'transaction_amount_check';
const TRANSACTION_CURRENCY_CHECK = 'transaction_currency_check';

const WEBHOOK_PROVIDER_CHECK = 'webhook_event_provider_check';
const WEBHOOK_STATUS_CHECK = 'webhook_event_status_check';

const APPOINTMENT_INVOICE_FK = 'appointment_invoice_fk';
const APPOINTMENT_PAYMENT_FK = 'appointment_payment_fk';
const APPOINTMENT_PERSONAL_PAYMENT_CHECK = 'appointment_personal_payment_state_check';
const APPOINTMENT_BENEFIT_PAYMENT_CHECK = 'appointment_benefit_payment_state_check';
const APPOINTMENT_PAID_LINKAGE_CHECK = 'appointment_paid_payment_linkage_check';

function quotedValues(values: readonly string[]) {
  return values.map((value) => `'${value}'`).join(', ');
}

async function dropConstraintIfExists(
  knex: Knex,
  tableName: string,
  constraintName: string
) {
  await knex.raw(`
    ALTER TABLE "${tableName}"
    DROP CONSTRAINT IF EXISTS "${constraintName}"
  `);
}

async function addColumnIfMissing(
  knex: Knex,
  tableName: string,
  columnName: string,
  ddl: string
) {
  const hasColumn = await knex.schema.hasColumn(tableName, columnName);

  if (!hasColumn) {
    await knex.raw(`ALTER TABLE "${tableName}" ADD COLUMN ${ddl}`);
  }
}

export async function up(knex: Knex): Promise<void> {
  const hasInvoiceTable = await knex.schema.hasTable('Invoice');

  if (!hasInvoiceTable) {
    await knex.schema.createTable('Invoice', (table) => {
      table.text('id').primary();
      table.text('invoiceNumber').notNullable();
      table.text('providerOrgId').notNullable();
      table.text('appointmentId').nullable();

      table.text('customerUserId').nullable();
      table.text('customerMembershipId').nullable();
      table.text('customerOrgId').nullable();
      table.text('sponsorOrgId').nullable();

      table.text('type').notNullable();
      table.text('status').notNullable().defaultTo('DRAFT');

      table.string('currency', 3).notNullable();
      table.integer('subtotalAmountMinor').notNullable();
      table.integer('discountAmountMinor').notNullable().defaultTo(0);
      table.integer('taxAmountMinor').notNullable().defaultTo(0);
      table.integer('totalAmountMinor').notNullable();
      table.integer('amountPaidMinor').notNullable().defaultTo(0);

      table.timestamp('dueAt', { useTz: false }).nullable();
      table.timestamp('paidAt', { useTz: false }).nullable();
      table.timestamp('voidedAt', { useTz: false }).nullable();

      table.jsonb('metadata').notNullable().defaultTo(knex.raw("'{}'::jsonb"));
      table.timestamp('createdAt', { useTz: false }).notNullable();
      table.timestamp('updatedAt', { useTz: false }).notNullable();

      table.unique(['invoiceNumber'], {
        indexName: 'invoice_number_unique',
      });

      table.unique(['appointmentId'], {
        indexName: 'invoice_appointment_unique',
      });

      table
        .foreign('providerOrgId', 'invoice_provider_org_fk')
        .references('id')
        .inTable('Organization')
        .onDelete('RESTRICT');

      table
        .foreign('appointmentId', 'invoice_appointment_fk')
        .references('id')
        .inTable('Appointment')
        .onDelete('RESTRICT');

      table
        .foreign('customerUserId', 'invoice_customer_user_fk')
        .references('id')
        .inTable('User')
        .onDelete('RESTRICT');

      table
        .foreign('customerMembershipId', 'invoice_customer_membership_fk')
        .references('id')
        .inTable('OrgMembership')
        .onDelete('RESTRICT');

      table
        .foreign('customerOrgId', 'invoice_customer_org_fk')
        .references('id')
        .inTable('Organization')
        .onDelete('RESTRICT');

      table
        .foreign('sponsorOrgId', 'invoice_sponsor_org_fk')
        .references('id')
        .inTable('Organization')
        .onDelete('RESTRICT');

      table.index(['providerOrgId', 'createdAt'], 'invoice_provider_org_created_idx');
      table.index(['customerUserId', 'createdAt'], 'invoice_customer_user_created_idx');
      table.index(['customerMembershipId', 'createdAt'], 'invoice_customer_membership_created_idx');
      table.index(['customerOrgId', 'createdAt'], 'invoice_customer_org_created_idx');
      table.index(['sponsorOrgId', 'createdAt'], 'invoice_sponsor_org_created_idx');
      table.index(['status', 'createdAt'], 'invoice_status_created_idx');
    });
  }

  await dropConstraintIfExists(knex, 'Invoice', INVOICE_TYPE_CHECK);
  await dropConstraintIfExists(knex, 'Invoice', INVOICE_STATUS_CHECK);
  await dropConstraintIfExists(knex, 'Invoice', INVOICE_CURRENCY_CHECK);
  await dropConstraintIfExists(knex, 'Invoice', INVOICE_AMOUNT_CHECK);
  await dropConstraintIfExists(knex, 'Invoice', INVOICE_CUSTOMER_CHECK);

  await knex.raw(`
    ALTER TABLE "Invoice"
    ADD CONSTRAINT "${INVOICE_TYPE_CHECK}"
    CHECK ("type" IN (${quotedValues(INVOICE_TYPES)}))
  `);

  await knex.raw(`
    ALTER TABLE "Invoice"
    ADD CONSTRAINT "${INVOICE_STATUS_CHECK}"
    CHECK ("status" IN (${quotedValues(INVOICE_STATUSES)}))
  `);

  await knex.raw(`
    ALTER TABLE "Invoice"
    ADD CONSTRAINT "${INVOICE_CURRENCY_CHECK}"
    CHECK ("currency" ~ '^[A-Z]{3}$')
  `);

  await knex.raw(`
    ALTER TABLE "Invoice"
    ADD CONSTRAINT "${INVOICE_AMOUNT_CHECK}"
    CHECK (
      "subtotalAmountMinor" >= 0
      AND "discountAmountMinor" >= 0
      AND "taxAmountMinor" >= 0
      AND "totalAmountMinor" >= 0
      AND "amountPaidMinor" >= 0
      AND "amountPaidMinor" <= "totalAmountMinor"
      AND "totalAmountMinor" = "subtotalAmountMinor" - "discountAmountMinor" + "taxAmountMinor"
    )
  `);

  await knex.raw(`
    ALTER TABLE "Invoice"
    ADD CONSTRAINT "${INVOICE_CUSTOMER_CHECK}"
    CHECK (
      (
        "type" = 'SELF_PAY'
        AND "appointmentId" IS NOT NULL
        AND "customerUserId" IS NOT NULL
        AND "customerMembershipId" IS NOT NULL
        AND "customerOrgId" IS NULL
      )
      OR (
        "type" = 'ORG_INVOICE'
        AND "customerOrgId" IS NOT NULL
      )
    )
  `);

  const hasPaymentTable = await knex.schema.hasTable('Payment');

  if (!hasPaymentTable) {
    await knex.schema.createTable('Payment', (table) => {
      table.text('id').primary();

      table.text('invoiceId').notNullable();
      table.text('appointmentId').notNullable();
      table.text('providerOrgId').notNullable();
      table.text('recipientUserId').notNullable();
      table.text('recipientMembershipId').notNullable();

      table.text('provider').notNullable();
      table.text('status').notNullable().defaultTo('REQUIRES_CHECKOUT');

      table.integer('amountMinor').notNullable();
      table.string('currency', 3).notNullable();

      table.text('razorpayOrderId').nullable();
      table.text('razorpayPaymentId').nullable();
      table.text('razorpaySignature').nullable();

      table.text('checkoutUrl').nullable();
      table.timestamp('checkoutExpiresAt', { useTz: false }).nullable();

      table.timestamp('authorizedAt', { useTz: false }).nullable();
      table.timestamp('capturedAt', { useTz: false }).nullable();
      table.timestamp('paidAt', { useTz: false }).nullable();
      table.timestamp('failedAt', { useTz: false }).nullable();
      table.timestamp('cancelledAt', { useTz: false }).nullable();
      table.timestamp('refundedAt', { useTz: false }).nullable();

      table.text('failureCode').nullable();
      table.text('failureMessage').nullable();

      table.jsonb('metadata').notNullable().defaultTo(knex.raw("'{}'::jsonb"));
      table.timestamp('createdAt', { useTz: false }).notNullable();
      table.timestamp('updatedAt', { useTz: false }).notNullable();

      table.unique(['appointmentId'], {
        indexName: 'payment_appointment_unique',
      });

      table.unique(['razorpayOrderId'], {
        indexName: 'payment_razorpay_order_unique',
      });

      table.unique(['razorpayPaymentId'], {
        indexName: 'payment_razorpay_payment_unique',
      });

      table
        .foreign('invoiceId', 'payment_invoice_fk')
        .references('id')
        .inTable('Invoice')
        .onDelete('RESTRICT');

      table
        .foreign('appointmentId', 'payment_appointment_fk')
        .references('id')
        .inTable('Appointment')
        .onDelete('RESTRICT');

      table
        .foreign('providerOrgId', 'payment_provider_org_fk')
        .references('id')
        .inTable('Organization')
        .onDelete('RESTRICT');

      table
        .foreign('recipientUserId', 'payment_recipient_user_fk')
        .references('id')
        .inTable('User')
        .onDelete('RESTRICT');

      table
        .foreign('recipientMembershipId', 'payment_recipient_membership_fk')
        .references('id')
        .inTable('OrgMembership')
        .onDelete('RESTRICT');

      table.index(['providerOrgId', 'createdAt'], 'payment_provider_org_created_idx');
      table.index(['recipientUserId', 'createdAt'], 'payment_recipient_user_created_idx');
      table.index(['recipientMembershipId', 'createdAt'], 'payment_recipient_membership_created_idx');
      table.index(['status', 'createdAt'], 'payment_status_created_idx');
    });
  }

  await dropConstraintIfExists(knex, 'Payment', PAYMENT_PROVIDER_CHECK);
  await dropConstraintIfExists(knex, 'Payment', PAYMENT_STATUS_CHECK);
  await dropConstraintIfExists(knex, 'Payment', PAYMENT_CURRENCY_CHECK);
  await dropConstraintIfExists(knex, 'Payment', PAYMENT_AMOUNT_CHECK);
  await dropConstraintIfExists(knex, 'Payment', PAYMENT_RAZORPAY_PROVIDER_CHECK);

  await knex.raw(`
    ALTER TABLE "Payment"
    ADD CONSTRAINT "${PAYMENT_PROVIDER_CHECK}"
    CHECK ("provider" IN (${quotedValues(PAYMENT_GATEWAY_PROVIDERS)}))
  `);

  await knex.raw(`
    ALTER TABLE "Payment"
    ADD CONSTRAINT "${PAYMENT_STATUS_CHECK}"
    CHECK ("status" IN (${quotedValues(PAYMENT_RECORD_STATUSES)}))
  `);

  await knex.raw(`
    ALTER TABLE "Payment"
    ADD CONSTRAINT "${PAYMENT_CURRENCY_CHECK}"
    CHECK ("currency" ~ '^[A-Z]{3}$')
  `);

  await knex.raw(`
    ALTER TABLE "Payment"
    ADD CONSTRAINT "${PAYMENT_AMOUNT_CHECK}"
    CHECK ("amountMinor" > 0)
  `);

  await knex.raw(`
    ALTER TABLE "Payment"
    ADD CONSTRAINT "${PAYMENT_RAZORPAY_PROVIDER_CHECK}"
    CHECK (
      ("provider" = 'razorpay_test' AND "razorpayOrderId" IS NULL)
      OR ("provider" = 'razorpay_live' AND "razorpayOrderId" IS NULL)
      OR ("provider" = 'razorpay_test' AND "razorpayOrderId" LIKE 'order_%')
      OR ("provider" = 'razorpay_live' AND "razorpayOrderId" LIKE 'order_%')
    )
  `);

  const hasTransactionTable = await knex.schema.hasTable('Transaction');

  if (!hasTransactionTable) {
    await knex.schema.createTable('Transaction', (table) => {
      table.text('id').primary();

      table.text('paymentId').notNullable();
      table.text('invoiceId').notNullable();
      table.text('appointmentId').notNullable();

      table.text('provider').notNullable();
      table.text('type').notNullable();
      table.text('status').notNullable();

      table.text('razorpayOrderId').nullable();
      table.text('razorpayPaymentId').nullable();
      table.text('razorpayRefundId').nullable();
      table.text('providerTransactionId').nullable();

      table.integer('amountMinor').notNullable();
      table.string('currency', 3).notNullable();

      table.timestamp('processedAt', { useTz: false }).nullable();

      table.text('failureCode').nullable();
      table.text('failureMessage').nullable();

      table.jsonb('rawPayload').notNullable().defaultTo(knex.raw("'{}'::jsonb"));
      table.timestamp('createdAt', { useTz: false }).notNullable();
      table.timestamp('updatedAt', { useTz: false }).notNullable();

      table
        .foreign('paymentId', 'transaction_payment_fk')
        .references('id')
        .inTable('Payment')
        .onDelete('RESTRICT');

      table
        .foreign('invoiceId', 'transaction_invoice_fk')
        .references('id')
        .inTable('Invoice')
        .onDelete('RESTRICT');

      table
        .foreign('appointmentId', 'transaction_appointment_fk')
        .references('id')
        .inTable('Appointment')
        .onDelete('RESTRICT');

      table.index(['paymentId', 'createdAt'], 'transaction_payment_created_idx');
      table.index(['appointmentId', 'createdAt'], 'transaction_appointment_created_idx');
      table.index(['invoiceId', 'createdAt'], 'transaction_invoice_created_idx');
      table.index(['providerTransactionId'], 'transaction_provider_transaction_idx');
      table.index(['razorpayOrderId'], 'transaction_razorpay_order_idx');
      table.index(['razorpayPaymentId'], 'transaction_razorpay_payment_idx');
      table.index(['razorpayRefundId'], 'transaction_razorpay_refund_idx');
    });
  }

  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_PROVIDER_CHECK);
  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_TYPE_CHECK);
  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_STATUS_CHECK);
  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_CURRENCY_CHECK);
  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_AMOUNT_CHECK);

  await knex.raw(`
    ALTER TABLE "Transaction"
    ADD CONSTRAINT "${TRANSACTION_PROVIDER_CHECK}"
    CHECK ("provider" IN (${quotedValues(PAYMENT_GATEWAY_PROVIDERS)}))
  `);

  await knex.raw(`
    ALTER TABLE "Transaction"
    ADD CONSTRAINT "${TRANSACTION_TYPE_CHECK}"
    CHECK ("type" IN (${quotedValues(TRANSACTION_TYPES)}))
  `);

  await knex.raw(`
    ALTER TABLE "Transaction"
    ADD CONSTRAINT "${TRANSACTION_STATUS_CHECK}"
    CHECK ("status" IN (${quotedValues(TRANSACTION_STATUSES)}))
  `);

  await knex.raw(`
    ALTER TABLE "Transaction"
    ADD CONSTRAINT "${TRANSACTION_CURRENCY_CHECK}"
    CHECK ("currency" ~ '^[A-Z]{3}$')
  `);

  await knex.raw(`
    ALTER TABLE "Transaction"
    ADD CONSTRAINT "${TRANSACTION_AMOUNT_CHECK}"
    CHECK ("amountMinor" >= 0)
  `);

  const hasWebhookEventTable = await knex.schema.hasTable('WebhookEvent');

  if (!hasWebhookEventTable) {
    await knex.schema.createTable('WebhookEvent', (table) => {
      table.text('id').primary();

      table.text('provider').notNullable();
      table.text('eventId').nullable();
      table.text('eventType').notNullable();
      table.text('status').notNullable().defaultTo('RECEIVED');

      table.text('signatureHeader').nullable();
      table.text('razorpayOrderId').nullable();
      table.text('razorpayPaymentId').nullable();
      table.text('razorpayRefundId').nullable();

      table.jsonb('payload').notNullable();

      table.timestamp('receivedAt', { useTz: false }).notNullable();
      table.timestamp('processedAt', { useTz: false }).nullable();
      table.text('processingError').nullable();

      table.timestamp('createdAt', { useTz: false }).notNullable();
      table.timestamp('updatedAt', { useTz: false }).notNullable();

      table.index(['provider', 'eventType', 'receivedAt'], 'webhook_provider_type_received_idx');
      table.index(['status', 'receivedAt'], 'webhook_status_received_idx');
      table.index(['razorpayOrderId'], 'webhook_razorpay_order_idx');
      table.index(['razorpayPaymentId'], 'webhook_razorpay_payment_idx');
      table.index(['razorpayRefundId'], 'webhook_razorpay_refund_idx');
    });

    await knex.raw(`
      CREATE UNIQUE INDEX "webhook_event_provider_event_unique"
      ON "WebhookEvent" ("provider", "eventId")
      WHERE "eventId" IS NOT NULL
    `);
  }

  await dropConstraintIfExists(knex, 'WebhookEvent', WEBHOOK_PROVIDER_CHECK);
  await dropConstraintIfExists(knex, 'WebhookEvent', WEBHOOK_STATUS_CHECK);

  await knex.raw(`
    ALTER TABLE "WebhookEvent"
    ADD CONSTRAINT "${WEBHOOK_PROVIDER_CHECK}"
    CHECK ("provider" IN (${quotedValues(PAYMENT_GATEWAY_PROVIDERS)}))
  `);

  await knex.raw(`
    ALTER TABLE "WebhookEvent"
    ADD CONSTRAINT "${WEBHOOK_STATUS_CHECK}"
    CHECK ("status" IN (${quotedValues(WEBHOOK_EVENT_STATUSES)}))
  `);

  await addColumnIfMissing(
    knex,
    'Appointment',
    'invoiceId',
    '"invoiceId" text NULL'
  );

  await addColumnIfMissing(
    knex,
    'Appointment',
    'paymentId',
    '"paymentId" text NULL'
  );

  await addColumnIfMissing(
    knex,
    'Appointment',
    'paymentRequiredAt',
    '"paymentRequiredAt" timestamp NULL'
  );

  await addColumnIfMissing(
    knex,
    'Appointment',
    'paymentCompletedAt',
    '"paymentCompletedAt" timestamp NULL'
  );

  await addColumnIfMissing(
    knex,
    'Appointment',
    'paymentFailedAt',
    '"paymentFailedAt" timestamp NULL'
  );

  await knex.raw(`
    UPDATE "Appointment"
    SET "paymentRequiredAt" = COALESCE("paymentRequiredAt", "bookedAt", "createdAt")
    WHERE "bookingFundingType" = 'PERSONAL'
      AND "paymentStatus" IN ('PENDING', 'FAILED')
      AND "paymentRequiredAt" IS NULL
  `);

  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_INVOICE_FK);
  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_PAYMENT_FK);
  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_PERSONAL_PAYMENT_CHECK);
  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_BENEFIT_PAYMENT_CHECK);
  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_PAID_LINKAGE_CHECK);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${APPOINTMENT_INVOICE_FK}"
    FOREIGN KEY ("invoiceId")
    REFERENCES "Invoice"("id")
    ON DELETE SET NULL
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${APPOINTMENT_PAYMENT_FK}"
    FOREIGN KEY ("paymentId")
    REFERENCES "Payment"("id")
    ON DELETE SET NULL
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${APPOINTMENT_PERSONAL_PAYMENT_CHECK}"
    CHECK (
      "bookingFundingType" <> 'PERSONAL'
      OR "paymentStatus" IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED')
    )
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${APPOINTMENT_BENEFIT_PAYMENT_CHECK}"
    CHECK (
      "bookingFundingType" <> 'ORG_BENEFIT'
      OR (
        "paymentStatus" = 'NOT_REQUIRED'
        AND "invoiceId" IS NULL
        AND "paymentId" IS NULL
        AND "paymentRequiredAt" IS NULL
        AND "paymentCompletedAt" IS NULL
        AND "paymentFailedAt" IS NULL
      )
    )
  `);

  await knex.raw(`
    ALTER TABLE "Appointment"
    ADD CONSTRAINT "${APPOINTMENT_PAID_LINKAGE_CHECK}"
    CHECK (
      "paymentStatus" <> 'PAID'
      OR (
        "invoiceId" IS NOT NULL
        AND "paymentId" IS NOT NULL
        AND "paymentCompletedAt" IS NOT NULL
      )
    )
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "appointment_invoice_idx"
    ON "Appointment" ("invoiceId")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "appointment_payment_idx"
    ON "Appointment" ("paymentId")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "appointment_payment_required_at_idx"
    ON "Appointment" ("paymentRequiredAt")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "appointment_payment_completed_at_idx"
    ON "Appointment" ("paymentCompletedAt")
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "appointment_payment_failed_at_idx"
    ON "Appointment" ("paymentFailedAt")
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS "appointment_payment_failed_at_idx"');
  await knex.raw('DROP INDEX IF EXISTS "appointment_payment_completed_at_idx"');
  await knex.raw('DROP INDEX IF EXISTS "appointment_payment_required_at_idx"');
  await knex.raw('DROP INDEX IF EXISTS "appointment_payment_idx"');
  await knex.raw('DROP INDEX IF EXISTS "appointment_invoice_idx"');

  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_PAID_LINKAGE_CHECK);
  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_BENEFIT_PAYMENT_CHECK);
  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_PERSONAL_PAYMENT_CHECK);
  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_PAYMENT_FK);
  await dropConstraintIfExists(knex, 'Appointment', APPOINTMENT_INVOICE_FK);

  const appointmentPaymentFailedAtColumn = await knex.schema.hasColumn(
    'Appointment',
    'paymentFailedAt'
  );

  if (appointmentPaymentFailedAtColumn) {
    await knex.schema.alterTable('Appointment', (table) => {
      table.dropColumn('paymentFailedAt');
    });
  }

  const appointmentPaymentCompletedAtColumn = await knex.schema.hasColumn(
    'Appointment',
    'paymentCompletedAt'
  );

  if (appointmentPaymentCompletedAtColumn) {
    await knex.schema.alterTable('Appointment', (table) => {
      table.dropColumn('paymentCompletedAt');
    });
  }

  const appointmentPaymentRequiredAtColumn = await knex.schema.hasColumn(
    'Appointment',
    'paymentRequiredAt'
  );

  if (appointmentPaymentRequiredAtColumn) {
    await knex.schema.alterTable('Appointment', (table) => {
      table.dropColumn('paymentRequiredAt');
    });
  }

  const appointmentPaymentIdColumn = await knex.schema.hasColumn(
    'Appointment',
    'paymentId'
  );

  if (appointmentPaymentIdColumn) {
    await knex.schema.alterTable('Appointment', (table) => {
      table.dropColumn('paymentId');
    });
  }

  const appointmentInvoiceIdColumn = await knex.schema.hasColumn(
    'Appointment',
    'invoiceId'
  );

  if (appointmentInvoiceIdColumn) {
    await knex.schema.alterTable('Appointment', (table) => {
      table.dropColumn('invoiceId');
    });
  }

  await dropConstraintIfExists(knex, 'WebhookEvent', WEBHOOK_STATUS_CHECK);
  await dropConstraintIfExists(knex, 'WebhookEvent', WEBHOOK_PROVIDER_CHECK);
  await knex.raw('DROP INDEX IF EXISTS "webhook_event_provider_event_unique"');
  await knex.schema.dropTableIfExists('WebhookEvent');

  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_AMOUNT_CHECK);
  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_CURRENCY_CHECK);
  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_STATUS_CHECK);
  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_TYPE_CHECK);
  await dropConstraintIfExists(knex, 'Transaction', TRANSACTION_PROVIDER_CHECK);
  await knex.schema.dropTableIfExists('Transaction');

  await dropConstraintIfExists(knex, 'Payment', PAYMENT_RAZORPAY_PROVIDER_CHECK);
  await dropConstraintIfExists(knex, 'Payment', PAYMENT_AMOUNT_CHECK);
  await dropConstraintIfExists(knex, 'Payment', PAYMENT_CURRENCY_CHECK);
  await dropConstraintIfExists(knex, 'Payment', PAYMENT_STATUS_CHECK);
  await dropConstraintIfExists(knex, 'Payment', PAYMENT_PROVIDER_CHECK);
  await knex.schema.dropTableIfExists('Payment');

  await dropConstraintIfExists(knex, 'Invoice', INVOICE_CUSTOMER_CHECK);
  await dropConstraintIfExists(knex, 'Invoice', INVOICE_AMOUNT_CHECK);
  await dropConstraintIfExists(knex, 'Invoice', INVOICE_CURRENCY_CHECK);
  await dropConstraintIfExists(knex, 'Invoice', INVOICE_STATUS_CHECK);
  await dropConstraintIfExists(knex, 'Invoice', INVOICE_TYPE_CHECK);
  await knex.schema.dropTableIfExists('Invoice');
}