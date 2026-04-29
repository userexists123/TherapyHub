import { randomUUID } from 'crypto';
import type { Knex } from 'knex';
import {
  createAuditLogEntry,
  listAuditLogsForOrg,
  type AuditAction,
  type AuditLogEntry,
  type AuditLogListFilters,
  type AuditLogMetadata,
  type AuditTargetType,
} from '../models/auditLog.model';

export type {
  AuditAction,
  AuditLogEntry,
  AuditLogListFilters,
  AuditLogMetadata,
  AuditTargetType,
};

export type AuditActor = {
  userId: string | null;
  membershipId: string | null;
};

export type WriteAuditLogInput = {
  orgId: string;
  actor?: Partial<AuditActor> | null;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: string;
  metadata?: AuditLogMetadata;
};

export async function writeAuditLog(
  input: WriteAuditLogInput,
  trx?: Knex.Transaction
): Promise<AuditLogEntry> {
  return createAuditLogEntry(
    {
      id: randomUUID(),
      orgId: input.orgId,
      actorUserId: input.actor?.userId ?? null,
      actorMembershipId: input.actor?.membershipId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      metadata: input.metadata ?? {},
    },
    trx
  );
}

export async function getAuditLogsForOrg(
  orgId: string,
  filters: AuditLogListFilters = {}
): Promise<AuditLogEntry[]> {
  return listAuditLogsForOrg(orgId, filters);
}

export function buildAuditActor(input: {
  userId?: string | null;
  membershipId?: string | null;
}): AuditActor {
  return {
    userId: input.userId ?? null,
    membershipId: input.membershipId ?? null,
  };
}

export function serializeAuditMetadata(metadata: AuditLogMetadata = {}) {
  return Object.fromEntries(
    Object.entries(metadata).map(([key, value]) => {
      if (value instanceof Date) {
        return [key, value.toISOString()];
      }

      return [key, value];
    })
  );
}