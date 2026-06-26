import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import { scopedToOrg } from '../utils/orgScope';

export type AuditAction =
  | 'invite.created'
  | 'invite.accepted'
  | 'invite.resent'
  | 'invite.revoked'
  | 'invite.email_sent'
  | 'invite.email_failed'
  | 'therapist.created'
  | 'therapist.updated'
  | 'availability.created'
  | 'availability.updated'
  | 'availability.deleted'
  | 'availability_rule.created'
  | 'availability_rule.updated'
  | 'availability_rule.deleted'
  | 'availability_rule_exception.upserted'
  | 'appointment.created'
  | 'appointment.confirmed'
  | 'appointment.declined'
  | 'appointment.cancelled'
  | 'appointment.completed'
  | 'appointment_note.created'
  | 'appointment_outcome.created'
  | 'appointment_reschedule.requested'
  | 'appointment_reschedule.accepted'
  | 'appointment_reschedule.declined'
  | 'appointment_reschedule.cancelled'
  | 'benefit_program.created'
  | 'benefit_program.updated'
  | 'benefit_enrollment.assigned'
  | 'benefit_enrollment.selected'
  | 'benefit_enrollment.unassigned'
  | 'benefit_usage.consume'
  | 'benefit_usage.release'
  | 'benefit_usage.adjust'
  | 'benefit_usage.reset'
  | 'payment.order_created'
  | 'payment.checkout_created'
  | 'payment.authorized'
  | 'payment.captured'
  | 'payment.failed'
  | 'payment.refunded';

export type AuditTargetType =
  | 'OrgInvite'
  | 'Therapist'
  | 'AvailabilitySlot'
  | 'AvailabilityRule'
  | 'AvailabilityRuleException'
  | 'Appointment'
  | 'AppointmentNote'
  | 'AppointmentOutcome'
  | 'AppointmentRescheduleRequest'
  | 'BenefitProgram'
  | 'EmployeeBenefitEnrollment'
  | 'BenefitUsageLedger'
  | 'Invoice'
  | 'Payment'
  | 'Transaction'
  | 'WebhookEvent';

export type AuditLogMetadata = Record<string, unknown>;

export interface AuditLogEntry {
  id: string;
  orgId: string;
  actorUserId: string | null;
  actorMembershipId: string | null;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: string;
  metadata: AuditLogMetadata;
  createdAt: Date;
}

export interface CreateAuditLogInput {
  id: string;
  orgId: string;
  actorUserId: string | null;
  actorMembershipId: string | null;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: string;
  metadata: AuditLogMetadata;
  createdAt?: Date;
}

export interface AuditLogListFilters {
  limit?: number;
  action?: AuditAction;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createAuditLogEntry(
  input: CreateAuditLogInput,
  trx?: Knex.Transaction
): Promise<AuditLogEntry> {
  const db = getExecutor(trx);

  const [entry] = await db<AuditLogEntry>('AuditLog')
    .insert({
      id: input.id,
      orgId: input.orgId,
      actorUserId: input.actorUserId,
      actorMembershipId: input.actorMembershipId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      metadata: input.metadata ?? {},
      createdAt: input.createdAt ?? new Date(),
    })
    .returning('*');

  return entry;
}

export async function listAuditLogsForOrg(
  orgId: string,
  filters: AuditLogListFilters = {}
): Promise<AuditLogEntry[]> {
  const db = getDb();
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);

  let query = scopedToOrg<AuditLogEntry>(db, 'AuditLog', orgId);

  if (filters.action) {
    query = query.andWhere('action', filters.action);
  }

  return query.orderBy('createdAt', 'desc').limit(limit);
}

export async function countAuditLogsForOrg(orgId: string): Promise<number> {
  const db = getDb();

  const row = await scopedToOrg<AuditLogEntry>(db, 'AuditLog', orgId)
    .count<{ count: string }>({ count: '*' })
    .first();

  return Number(row?.count ?? 0);
}