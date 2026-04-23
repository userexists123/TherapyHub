import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import { scopedToOrg } from '../utils/orgScope';
import type {
  BenefitEnrollmentSummary,
  EmployeeBenefitEnrollment,
} from '../types/benefits';

export interface CreateEmployeeBenefitEnrollmentInput {
  id: string;
  orgId: string;
  programId: string;
  memberMembershipId: string;
  sessionsAllowed: number;
  sessionsUsed: number;
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface EmployeeBenefitEnrollmentPatch {
  programId?: string;
  sessionsAllowed?: number;
  sessionsUsed?: number;
  validFrom?: Date;
  validUntil?: Date;
  isActive?: boolean;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function createEnrollmentSummaryBaseQuery(db: Knex | Knex.Transaction, orgId: string) {
  return db('EmployeeBenefitEnrollment as enrollment')
    .join('BenefitProgram as program', function joinProgram(this: Knex.JoinClause) {
      this.on('program.id', '=', 'enrollment.programId').andOn(
        'program.orgId',
        '=',
        'enrollment.orgId'
      );
    })
    .join('OrgMembership as membership', function joinMembership(this: Knex.JoinClause) {
      this.on('membership.id', '=', 'enrollment.memberMembershipId').andOn(
        'membership.orgId',
        '=',
        'enrollment.orgId'
      );
    })
    .join('User as user', 'user.id', 'membership.userId')
    .where('enrollment.orgId', orgId)
    .select(
      'enrollment.id',
      'enrollment.orgId',
      'enrollment.programId',
      'enrollment.memberMembershipId',
      'enrollment.sessionsAllowed',
      'enrollment.sessionsUsed',
      'enrollment.validFrom',
      'enrollment.validUntil',
      'enrollment.isActive',
      'enrollment.createdAt',
      'enrollment.updatedAt',
      'program.name as programName',
      'program.description as programDescription',
      'user.id as memberUserId',
      'user.email as memberEmail',
      'user.fullName as memberFullName'
    );
}

export async function createEmployeeBenefitEnrollment(
  input: CreateEmployeeBenefitEnrollmentInput,
  trx?: Knex.Transaction
): Promise<EmployeeBenefitEnrollment> {
  const db = getExecutor(trx);

  const [enrollment] = await db<EmployeeBenefitEnrollment>('EmployeeBenefitEnrollment')
    .insert(input)
    .returning('*');

  return enrollment;
}

export async function getEmployeeBenefitEnrollmentById(
  orgId: string,
  enrollmentId: string,
  trx?: Knex.Transaction
): Promise<EmployeeBenefitEnrollment | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<EmployeeBenefitEnrollment>(
      db,
      'EmployeeBenefitEnrollment',
      orgId
    )
      .andWhere({ id: enrollmentId })
      .first()) ?? null
  );
}

export async function getEmployeeBenefitEnrollmentByMemberMembershipId(
  orgId: string,
  memberMembershipId: string,
  trx?: Knex.Transaction
): Promise<EmployeeBenefitEnrollment | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<EmployeeBenefitEnrollment>(
      db,
      'EmployeeBenefitEnrollment',
      orgId
    )
      .andWhere({ memberMembershipId })
      .first()) ?? null
  );
}

export async function getEmployeeBenefitEnrollmentByMemberMembershipIdForUpdate(
  orgId: string,
  memberMembershipId: string,
  trx: Knex.Transaction
): Promise<EmployeeBenefitEnrollment | null> {
  return (
    (await trx<EmployeeBenefitEnrollment>('EmployeeBenefitEnrollment')
      .where({ orgId, memberMembershipId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function getBenefitEnrollmentSummaryById(
  orgId: string,
  enrollmentId: string,
  trx?: Knex.Transaction
): Promise<BenefitEnrollmentSummary | null> {
  const db = getExecutor(trx);

  return (
    (await createEnrollmentSummaryBaseQuery(db, orgId)
      .andWhere('enrollment.id', enrollmentId)
      .first()) ?? null
  );
}

export async function getBenefitEnrollmentSummaryByMemberMembershipId(
  orgId: string,
  memberMembershipId: string,
  trx?: Knex.Transaction
): Promise<BenefitEnrollmentSummary | null> {
  const db = getExecutor(trx);

  return (
    (await createEnrollmentSummaryBaseQuery(db, orgId)
      .andWhere('enrollment.memberMembershipId', memberMembershipId)
      .first()) ?? null
  );
}

export async function listBenefitEnrollmentSummariesByOrg(
  orgId: string,
  trx?: Knex.Transaction
): Promise<BenefitEnrollmentSummary[]> {
  const db = getExecutor(trx);

  return createEnrollmentSummaryBaseQuery(db, orgId).orderBy([
    { column: 'enrollment.createdAt', order: 'asc' },
  ]);
}

export async function updateEmployeeBenefitEnrollment(
  orgId: string,
  enrollmentId: string,
  patch: EmployeeBenefitEnrollmentPatch,
  trx?: Knex.Transaction
): Promise<EmployeeBenefitEnrollment | null> {
  const db = getExecutor(trx);

  await scopedToOrg<EmployeeBenefitEnrollment>(db, 'EmployeeBenefitEnrollment', orgId)
    .andWhere({ id: enrollmentId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getEmployeeBenefitEnrollmentById(orgId, enrollmentId, trx);
}

export async function deleteEmployeeBenefitEnrollment(
  orgId: string,
  enrollmentId: string,
  trx?: Knex.Transaction
): Promise<number> {
  const db = getExecutor(trx);

  return scopedToOrg<EmployeeBenefitEnrollment>(db, 'EmployeeBenefitEnrollment', orgId)
    .andWhere({ id: enrollmentId })
    .delete();
}