import type { Knex } from 'knex';
import { getDb } from '../db/knex';
import { scopedToOrg } from '../utils/orgScope';
import type {
  BenefitEnrollmentSummary,
  BenefitProgramSelectionStrategy,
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
  selectedAt: Date | null;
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
  selectedAt?: Date | null;
}

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function createEnrollmentSummaryBaseQuery(
  db: Knex | Knex.Transaction,
  orgId: string
) {
  return db('EmployeeBenefitEnrollment as enrollment')
    .join('BenefitProgram as program', function joinProgram(
      this: Knex.JoinClause
    ) {
      this.on('program.id', '=', 'enrollment.programId').andOn(
        'program.orgId',
        '=',
        'enrollment.orgId'
      );
    })
    .join('OrgMembership as membership', function joinMembership(
      this: Knex.JoinClause
    ) {
      this.on('membership.id', '=', 'enrollment.memberMembershipId').andOn(
        'membership.orgId',
        '=',
        'enrollment.orgId'
      );
    })
    .join('User as user', 'user.id', 'membership.userId')
    .leftJoin(
      'BenefitQuotaWindow as currentWindow',
      function joinCurrentWindow(this: Knex.JoinClause) {
        this.on('currentWindow.enrollmentId', '=', 'enrollment.id')
          .andOn('currentWindow.orgId', '=', 'enrollment.orgId')
          .andOn('currentWindow.status', '=', db.raw('?', ['ACTIVE']))
          .andOn('currentWindow.windowStartsAt', '<=', db.raw('now()'))
          .andOn('currentWindow.windowEndsAt', '>=', db.raw('now()'));
      }
    )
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
      'enrollment.selectedAt',
      'enrollment.createdAt',
      'enrollment.updatedAt',
      'program.name as programName',
      'program.description as programDescription',
      'program.priority as programPriority',
      'program.quotaPeriodUnit as quotaPeriodUnit',
      'program.quotaPeriodAnchorMonth as quotaPeriodAnchorMonth',
      'program.quotaPeriodAnchorDay as quotaPeriodAnchorDay',
      'program.rolloverPolicy as rolloverPolicy',
      'currentWindow.id as currentQuotaWindowId',
      'currentWindow.windowStartsAt as currentWindowStartsAt',
      'currentWindow.windowEndsAt as currentWindowEndsAt',
      'currentWindow.sessionsAllowed as currentWindowSessionsAllowed',
      'currentWindow.sessionsUsed as currentWindowSessionsUsed',
      db.raw(
        `case
          when "currentWindow"."id" is null then null
          else greatest(
            "currentWindow"."sessionsAllowed" -
            "currentWindow"."sessionsUsed",
            0
          )
        end as "currentWindowSessionsRemaining"`
      ),
      'user.id as memberUserId',
      'user.email as memberEmail',
      'user.fullName as memberFullName',
      db.raw(
        'greatest(enrollment."sessionsAllowed" - enrollment."sessionsUsed", 0) as "sessionsRemaining"'
      ),
      db.raw(
        `case
          when enrollment."isActive" = true
           and enrollment."validFrom" <= now()
           and enrollment."validUntil" >= now()
           and program."isActive" = true
           and "currentWindow"."id" is not null
           and "currentWindow"."sessionsUsed" < "currentWindow"."sessionsAllowed"
          then true
          else false
        end as "isCurrentlyActive"`
      )
    );
}

function orderEnrollmentSelection(
  query: Knex.QueryBuilder,
  strategy: BenefitProgramSelectionStrategy
) {
  if (strategy === 'USER_SELECTED') {
    return query.orderBy([
      { column: 'enrollment.selectedAt', order: 'desc', nulls: 'last' },
      { column: 'program.priority', order: 'desc' },
      { column: 'enrollment.validUntil', order: 'asc' },
      { column: 'enrollment.createdAt', order: 'asc' },
    ]);
  }

  if (strategy === 'SOONEST_EXPIRY') {
    return query.orderBy([
      { column: 'enrollment.validUntil', order: 'asc' },
      { column: 'program.priority', order: 'desc' },
      { column: 'enrollment.selectedAt', order: 'desc', nulls: 'last' },
      { column: 'enrollment.createdAt', order: 'asc' },
    ]);
  }

  return query.orderBy([
    { column: 'program.priority', order: 'desc' },
    { column: 'enrollment.validUntil', order: 'asc' },
    { column: 'enrollment.selectedAt', order: 'desc', nulls: 'last' },
    { column: 'enrollment.createdAt', order: 'asc' },
  ]);
}

export async function createEmployeeBenefitEnrollment(
  input: CreateEmployeeBenefitEnrollmentInput,
  trx?: Knex.Transaction
): Promise<EmployeeBenefitEnrollment> {
  const db = getExecutor(trx);

  const [enrollment] = await db<EmployeeBenefitEnrollment>(
    'EmployeeBenefitEnrollment'
  )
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

export async function getEmployeeBenefitEnrollmentByIdForUpdate(
  orgId: string,
  enrollmentId: string,
  trx: Knex.Transaction
): Promise<EmployeeBenefitEnrollment | null> {
  return (
    (await trx<EmployeeBenefitEnrollment>('EmployeeBenefitEnrollment')
      .where({ orgId, id: enrollmentId })
      .forUpdate()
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
      .orderBy('selectedAt', 'desc', 'last')
      .orderBy('createdAt', 'asc')
      .first()) ?? null
  );
}

export async function getEmployeeBenefitEnrollmentByMemberAndProgram(
  orgId: string,
  memberMembershipId: string,
  programId: string,
  trx?: Knex.Transaction
): Promise<EmployeeBenefitEnrollment | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<EmployeeBenefitEnrollment>(
      db,
      'EmployeeBenefitEnrollment',
      orgId
    )
      .andWhere({ memberMembershipId, programId })
      .first()) ?? null
  );
}

export async function getSelectedBookableEmployeeBenefitEnrollmentForUpdate(
  orgId: string,
  memberMembershipId: string,
  strategy: BenefitProgramSelectionStrategy,
  trx: Knex.Transaction
): Promise<EmployeeBenefitEnrollment | null> {
  const now = new Date();

  const query = trx<EmployeeBenefitEnrollment>(
    'EmployeeBenefitEnrollment as enrollment'
  )
    .join('BenefitProgram as program', function joinProgram(
      this: Knex.JoinClause
    ) {
      this.on('program.id', '=', 'enrollment.programId').andOn(
        'program.orgId',
        '=',
        'enrollment.orgId'
      );
    })
    .join('BenefitQuotaWindow as currentWindow', function joinQuotaWindow(
      this: Knex.JoinClause
    ) {
      this.on('currentWindow.enrollmentId', '=', 'enrollment.id').andOn(
        'currentWindow.orgId',
        '=',
        'enrollment.orgId'
      );
    })
    .where('enrollment.orgId', orgId)
    .andWhere('enrollment.memberMembershipId', memberMembershipId)
    .andWhere('enrollment.isActive', true)
    .andWhere('program.isActive', true)
    .andWhere('enrollment.validFrom', '<=', now)
    .andWhere('enrollment.validUntil', '>=', now)
    .andWhere('currentWindow.status', 'ACTIVE')
    .andWhere('currentWindow.windowStartsAt', '<=', now)
    .andWhere('currentWindow.windowEndsAt', '>=', now)
    // Keep the quoted camelCase alias quoted in raw SQL.
    .andWhereRaw(
      '"currentWindow"."sessionsUsed" < "currentWindow"."sessionsAllowed"'
    )
    .select('enrollment.*')
    .forUpdate('enrollment');

  return (await orderEnrollmentSelection(query, strategy).first()) ?? null;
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
      .orderBy('currentWindow.windowStartsAt', 'desc')
      .first()) ?? null
  );
}

export async function getBenefitEnrollmentSummaryByMemberMembershipId(
  orgId: string,
  memberMembershipId: string,
  trx?: Knex.Transaction
): Promise<BenefitEnrollmentSummary | null> {
  const db = getExecutor(trx);

  const query = createEnrollmentSummaryBaseQuery(db, orgId).andWhere(
    'enrollment.memberMembershipId',
    memberMembershipId
  );

  return (await orderEnrollmentSelection(query, 'USER_SELECTED').first()) ?? null;
}

export async function listBenefitEnrollmentSummariesByOrg(
  orgId: string,
  trx?: Knex.Transaction
): Promise<BenefitEnrollmentSummary[]> {
  const db = getExecutor(trx);

  return createEnrollmentSummaryBaseQuery(db, orgId).orderBy([
    { column: 'enrollment.createdAt', order: 'asc' },
    { column: 'currentWindow.windowStartsAt', order: 'desc' },
  ]);
}

export async function listBenefitEnrollmentSummariesByMemberMembershipId(
  orgId: string,
  memberMembershipId: string,
  trx?: Knex.Transaction
): Promise<BenefitEnrollmentSummary[]> {
  const db = getExecutor(trx);

  return createEnrollmentSummaryBaseQuery(db, orgId)
    .andWhere('enrollment.memberMembershipId', memberMembershipId)
    .orderBy([
      { column: 'enrollment.selectedAt', order: 'desc', nulls: 'last' },
      { column: 'program.priority', order: 'desc' },
      { column: 'enrollment.validUntil', order: 'asc' },
      { column: 'enrollment.createdAt', order: 'asc' },
      { column: 'currentWindow.windowStartsAt', order: 'desc' },
    ]);
}

export async function updateEmployeeBenefitEnrollment(
  orgId: string,
  enrollmentId: string,
  patch: EmployeeBenefitEnrollmentPatch,
  trx?: Knex.Transaction
): Promise<EmployeeBenefitEnrollment | null> {
  const db = getExecutor(trx);

  await scopedToOrg<EmployeeBenefitEnrollment>(
    db,
    'EmployeeBenefitEnrollment',
    orgId
  )
    .andWhere({ id: enrollmentId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getEmployeeBenefitEnrollmentById(orgId, enrollmentId, trx);
}

export async function clearSelectedBenefitEnrollmentsForMember(
  orgId: string,
  memberMembershipId: string,
  trx?: Knex.Transaction
): Promise<void> {
  const db = getExecutor(trx);

  await scopedToOrg<EmployeeBenefitEnrollment>(
    db,
    'EmployeeBenefitEnrollment',
    orgId
  )
    .andWhere({ memberMembershipId })
    .update({
      selectedAt: null,
      updatedAt: new Date(),
    });
}

export async function deleteEmployeeBenefitEnrollment(
  orgId: string,
  enrollmentId: string,
  trx?: Knex.Transaction
): Promise<number> {
  const db = getExecutor(trx);

  return scopedToOrg<EmployeeBenefitEnrollment>(
    db,
    'EmployeeBenefitEnrollment',
    orgId
  )
    .andWhere({ id: enrollmentId })
    .delete();
}