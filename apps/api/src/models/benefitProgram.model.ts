import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import { scopedToOrg } from '../utils/orgScope';
import type {
  BenefitProgram,
  BenefitProgramMetadata,
  BenefitQuotaPeriodUnit,
  BenefitRolloverPolicy,
} from '../types/benefits';

export interface CreateBenefitProgramInput {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  sessionsAllowed: number;
  priority: number;
  validFrom: Date;
  validUntil: Date;
  quotaPeriodUnit: BenefitQuotaPeriodUnit;
  quotaPeriodAnchorMonth: number | null;
  quotaPeriodAnchorDay: number | null;
  rolloverPolicy: BenefitRolloverPolicy;
  isActive: boolean;
  metadata: BenefitProgramMetadata;
  createdAt: Date;
  updatedAt: Date;
}

export interface BenefitProgramPatch {
  name?: string;
  description?: string | null;
  sessionsAllowed?: number;
  priority?: number;
  validFrom?: Date;
  validUntil?: Date;
  quotaPeriodUnit?: BenefitQuotaPeriodUnit;
  quotaPeriodAnchorMonth?: number | null;
  quotaPeriodAnchorDay?: number | null;
  rolloverPolicy?: BenefitRolloverPolicy;
  isActive?: boolean;
  metadata?: BenefitProgramMetadata;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

export async function createBenefitProgram(
  input: CreateBenefitProgramInput,
  trx?: Knex.Transaction
): Promise<BenefitProgram> {
  const db = getExecutor(trx);

  const [program] = await db<BenefitProgram>('BenefitProgram')
    .insert(input)
    .returning('*');

  return program;
}

export async function getBenefitProgramById(
  orgId: string,
  programId: string,
  trx?: Knex.Transaction
): Promise<BenefitProgram | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<BenefitProgram>(db, 'BenefitProgram', orgId)
      .andWhere({ id: programId })
      .first()) ?? null
  );
}

export async function listBenefitProgramsByOrg(
  orgId: string,
  trx?: Knex.Transaction
): Promise<BenefitProgram[]> {
  const db = getExecutor(trx);

  return scopedToOrg<BenefitProgram>(db, 'BenefitProgram', orgId).orderBy([
    { column: 'isActive', order: 'desc' },
    { column: 'priority', order: 'desc' },
    { column: 'validUntil', order: 'asc' },
    { column: 'validFrom', order: 'asc' },
    { column: 'createdAt', order: 'asc' },
  ]);
}

export async function updateBenefitProgram(
  orgId: string,
  programId: string,
  patch: BenefitProgramPatch,
  trx?: Knex.Transaction
): Promise<BenefitProgram | null> {
  const db = getExecutor(trx);

  await scopedToOrg<BenefitProgram>(db, 'BenefitProgram', orgId)
    .andWhere({ id: programId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getBenefitProgramById(orgId, programId, trx);
}