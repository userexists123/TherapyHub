import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('AuditLog', (table) => {
    table.text('id').primary();
    table.text('orgId').notNullable();
    table.text('actorUserId').nullable();
    table.text('actorMembershipId').nullable();
    table.string('action', 100).notNullable();
    table.string('targetType', 100).notNullable();
    table.text('targetId').notNullable();
    table.jsonb('metadata').notNullable().defaultTo('{}');
    table.timestamp('createdAt', { useTz: false }).notNullable().defaultTo(knex.fn.now());

    table
      .foreign('orgId', 'auditlog_org_fk')
      .references('id')
      .inTable('Organization')
      .onDelete('CASCADE');

    table
      .foreign('actorUserId', 'auditlog_actor_user_fk')
      .references('id')
      .inTable('User')
      .onDelete('SET NULL');

    table
      .foreign('actorMembershipId', 'auditlog_actor_membership_fk')
      .references('id')
      .inTable('OrgMembership')
      .onDelete('SET NULL');

    table.index(['orgId', 'createdAt'], 'auditlog_org_created_idx');
    table.index(['orgId', 'action', 'createdAt'], 'auditlog_org_action_created_idx');
    table.index(['targetType', 'targetId'], 'auditlog_target_idx');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('AuditLog');
}