import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import type { BenefitQuotaWindow, BenefitRolloverPolicy } from '../types/benefits';

export interface CreateBenefitQuotaWindowInput {
  id: string;
  orgId: string;
  programId: string;
  enrollmentId: string;
  memberMembershipId: string;
  windowStartsAt: Date;
  windowEndsAt: Date;
  sessionsAllowed: number;
  sessionsUsed: number;
  rolloverPolicy: BenefitRolloverPolicy;
  rolloverSessions: number;
  rolloverFromWindowId: string | null;
  status: BenefitQuotaWindow['status'];
  createdAt: Date;
  updatedAt: Date;
}

export interface BenefitQuotaWindowPatch {
  sessionsAllowed?: number;
  sessionsUsed?: number;
  rolloverPolicy?: BenefitRolloverPolicy;
  rolloverSessions?: number;
  rolloverFromWindowId?: string | null;
  status?: BenefitQuotaWindow['status'];
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createBenefitQuotaWindow(
  input: CreateBenefitQuotaWindowInput,
  trx?: Knex.Transaction
): Promise<BenefitQuotaWindow> {
  const db = getExecutor(trx);

  const [window] = await db<BenefitQuotaWindow>('BenefitQuotaWindow')
    .insert(input)
    .returning('*');

  return window;
}

export async function getBenefitQuotaWindowById(
  orgId: string,
  quotaWindowId: string,
  trx?: Knex.Transaction
): Promise<BenefitQuotaWindow | null> {
  const db = getExecutor(trx);

  return (
    (await db<BenefitQuotaWindow>('BenefitQuotaWindow')
      .where({ orgId, id: quotaWindowId })
      .first()) ?? null
  );
}

export async function findBenefitQuotaWindowForEnrollmentPeriod(
  orgId: string,
  enrollmentId: string,
  windowStartsAt: Date,
  windowEndsAt: Date,
  trx?: Knex.Transaction
): Promise<BenefitQuotaWindow | null> {
  const db = getExecutor(trx);

  return (
    (await db<BenefitQuotaWindow>('BenefitQuotaWindow')
      .where({ orgId, enrollmentId, windowStartsAt, windowEndsAt })
      .first()) ?? null
  );
}

export async function findBenefitQuotaWindowForEnrollmentPeriodForUpdate(
  orgId: string,
  enrollmentId: string,
  windowStartsAt: Date,
  windowEndsAt: Date,
  trx: Knex.Transaction
): Promise<BenefitQuotaWindow | null> {
  return (
    (await trx<BenefitQuotaWindow>('BenefitQuotaWindow')
      .where({ orgId, enrollmentId, windowStartsAt, windowEndsAt })
      .forUpdate()
      .first()) ?? null
  );
}

export async function getActiveBenefitQuotaWindowForEnrollmentForUpdate(
  orgId: string,
  enrollmentId: string,
  at: Date,
  trx: Knex.Transaction
): Promise<BenefitQuotaWindow | null> {
  return (
    (await trx<BenefitQuotaWindow>('BenefitQuotaWindow')
      .where({ orgId, enrollmentId, status: 'ACTIVE' })
      .andWhere('windowStartsAt', '<=', at)
      .andWhere('windowEndsAt', '>=', at)
      .orderBy('windowStartsAt', 'desc')
      .forUpdate()
      .first()) ?? null
  );
}

export async function listBenefitQuotaWindowsForEnrollment(
  orgId: string,
  enrollmentId: string,
  trx?: Knex.Transaction
): Promise<BenefitQuotaWindow[]> {
  const db = getExecutor(trx);

  return db<BenefitQuotaWindow>('BenefitQuotaWindow')
    .where({ orgId, enrollmentId })
    .orderBy('windowStartsAt', 'desc')
    .orderBy('createdAt', 'desc');
}

export async function updateBenefitQuotaWindow(
  orgId: string,
  quotaWindowId: string,
  patch: BenefitQuotaWindowPatch,
  trx?: Knex.Transaction
): Promise<BenefitQuotaWindow | null> {
  const db = getExecutor(trx);

  await db<BenefitQuotaWindow>('BenefitQuotaWindow')
    .where({ orgId, id: quotaWindowId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getBenefitQuotaWindowById(orgId, quotaWindowId, trx);
}