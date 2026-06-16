import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import type {
  BenefitUsageLedger,
  BenefitUsageLedgerEventType,
} from '../types/benefits';

export interface CreateBenefitUsageLedgerInput {
  id: string;
  orgId: string;
  enrollmentId: string;
  quotaWindowId: string | null;
  programId: string;
  memberMembershipId: string;
  appointmentId: string | null;
  eventType: BenefitUsageLedgerEventType;
  quantity: number;
  balanceAfter: number;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  createdByUserId: string | null;
  createdByMembershipId: string | null;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createBenefitUsageLedgerEntry(
  input: CreateBenefitUsageLedgerInput,
  trx?: Knex.Transaction
): Promise<BenefitUsageLedger> {
  const db = getExecutor(trx);

  const [entry] = await db<BenefitUsageLedger>('BenefitUsageLedger')
    .insert(input)
    .returning('*');

  return entry;
}

export async function listBenefitUsageLedgerEntriesForEnrollment(
  orgId: string,
  enrollmentId: string,
  trx?: Knex.Transaction
): Promise<BenefitUsageLedger[]> {
  const db = getExecutor(trx);

  return db<BenefitUsageLedger>('BenefitUsageLedger')
    .where({ orgId, enrollmentId })
    .orderBy('createdAt', 'desc')
    .orderBy('id', 'desc');
}