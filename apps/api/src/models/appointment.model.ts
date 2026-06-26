import { getDb } from '../db/knex';
import type { Knex } from 'knex';
import { scopedToOrg } from '../utils/orgScope';
import {
  SLOT_BLOCKING_APPOINTMENT_STATUSES,
  type AppointmentStatus,
  type BookingFundingType,
  type PaymentStatus,
  type SessionMode,
} from '../types/booking';

export interface Appointment {
  id: string;
  orgId: string;
  therapistId: string;
  availabilitySlotId: string;
  memberMembershipId: string;
  recipientMembershipId: string;
  benefitEnrollmentId: string | null;
  bookingFundingType: BookingFundingType;
  sponsorOrgId: string | null;
  recipientUserId: string;
  paymentStatus: PaymentStatus;
  invoiceId?: string | null;
  paymentId?: string | null;
  paymentRequiredAt?: Date | null;
  paymentCompletedAt?: Date | null;
  paymentFailedAt?: Date | null;
  status: AppointmentStatus;
  startsAt: Date;
  endsAt: Date;
  sessionMode: SessionMode;
  bookedAt: Date;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AppointmentPatch {
  availabilitySlotId?: string;
  startsAt?: Date;
  endsAt?: Date;
  sessionMode?: SessionMode;
  recipientMembershipId?: string;
  benefitEnrollmentId?: string | null;
  bookingFundingType?: BookingFundingType;
  sponsorOrgId?: string | null;
  recipientUserId?: string;
  paymentStatus?: PaymentStatus;
  invoiceId?: string | null;
  paymentId?: string | null;
  paymentRequiredAt?: Date | null;
  paymentCompletedAt?: Date | null;
  paymentFailedAt?: Date | null;
  status?: AppointmentStatus;
  cancelledAt?: Date | null;
  cancellationReason?: string | null;
}

export type CreateAppointmentInput = {
  id: string;
  orgId: string;
  therapistId: string;
  availabilitySlotId: string;
  memberMembershipId: string;
  recipientMembershipId: string;
  benefitEnrollmentId: string | null;
  bookingFundingType: BookingFundingType;
  sponsorOrgId: string | null;
  recipientUserId: string;
  paymentStatus: PaymentStatus;
  invoiceId?: string | null;
  paymentId?: string | null;
  paymentRequiredAt?: Date | null;
  paymentCompletedAt?: Date | null;
  paymentFailedAt?: Date | null;
  status: AppointmentStatus;
  startsAt: Date;
  endsAt: Date;
  sessionMode: SessionMode;
  bookedAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type AppointmentDashboardItem = Appointment & {
  therapistName: string;
  memberName: string | null;
  memberEmail: string;
  providerOrgName: string;
  providerOrgType: string;
};

export type ProviderClientSummary = {
  memberMembershipId: string;
  memberUserId: string;
  memberName: string | null;
  memberEmail: string;
  firstBookedAt: Date;
  lastBookedAt: Date;
  totalAppointments: number;
  pendingAppointments: number;
  confirmedAppointments: number;
  completedAppointments: number;
};

export type ConsumerOrgAppointmentAggregateStats = {
  totalAppointments: number;
  pendingAppointments: number;
  confirmedAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  declinedAppointments: number;
  noShowAppointments: number;
  benefitBackedAppointments: number;
  uniqueMembersWithBookings: number;
  upcomingAppointments: number;
};

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function createAppointmentDashboardBaseQuery(db: Knex | Knex.Transaction) {
  return db('Appointment as appointment')
    .join('Therapist as therapist', function joinTherapist(this: Knex.JoinClause) {
      this.on('therapist.id', '=', 'appointment.therapistId').andOn(
        'therapist.orgId',
        '=',
        'appointment.orgId'
      );
    })
    .join('Organization as providerOrg', 'providerOrg.id', 'appointment.orgId')
    .join(
      'OrgMembership as memberMembership',
      'memberMembership.id',
      'appointment.recipientMembershipId'
    )
    .join('User as memberUser', 'memberUser.id', 'appointment.recipientUserId')
    .select(
      'appointment.id',
      'appointment.orgId',
      'appointment.therapistId',
      'appointment.availabilitySlotId',
      'appointment.memberMembershipId',
      'appointment.recipientMembershipId',
      'appointment.benefitEnrollmentId',
      'appointment.bookingFundingType',
      'appointment.sponsorOrgId',
      'appointment.recipientUserId',
      'appointment.paymentStatus',
      'appointment.invoiceId',
      'appointment.paymentId',
      'appointment.paymentRequiredAt',
      'appointment.paymentCompletedAt',
      'appointment.paymentFailedAt',
      'appointment.status',
      'appointment.startsAt',
      'appointment.endsAt',
      'appointment.sessionMode',
      'appointment.bookedAt',
      'appointment.cancelledAt',
      'appointment.cancellationReason',
      'appointment.createdAt',
      'appointment.updatedAt',
      'therapist.fullName as therapistName',
      'memberUser.fullName as memberName',
      'memberUser.email as memberEmail',
      'providerOrg.name as providerOrgName',
      'providerOrg.type as providerOrgType'
    );
}

export async function createAppointment(
  input: CreateAppointmentInput,
  trx?: Knex.Transaction
): Promise<Appointment> {
  const db = getExecutor(trx);

  const [appointment] = await db<Appointment>('Appointment')
    .insert(input)
    .returning('*');

  return appointment;
}

export async function getAppointmentById(
  orgId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<Appointment>(db, 'Appointment', orgId)
      .andWhere({ id: appointmentId })
      .first()) ?? null
  );
}

export async function getAppointmentByIdGlobal(
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  return (
    (await db<Appointment>('Appointment')
      .where({ id: appointmentId })
      .first()) ?? null
  );
}

export async function getAppointmentByIdGlobalForUpdate(
  appointmentId: string,
  trx: Knex.Transaction
): Promise<Appointment | null> {
  return (
    (await trx<Appointment>('Appointment')
      .where({ id: appointmentId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function getAppointmentByIdForUpdate(
  orgId: string,
  appointmentId: string,
  trx: Knex.Transaction
): Promise<Appointment | null> {
  return (
    (await scopedToOrg<Appointment>(trx, 'Appointment', orgId)
      .andWhere({ id: appointmentId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function getAppointmentByIdForMemberMembership(
  memberMembershipId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  return (
    (await db<Appointment>('Appointment')
      .where({ id: appointmentId, recipientMembershipId: memberMembershipId })
      .first()) ?? null
  );
}

export async function getAppointmentByIdForMemberMembershipForUpdate(
  memberMembershipId: string,
  appointmentId: string,
  trx: Knex.Transaction
): Promise<Appointment | null> {
  return (
    (await trx<Appointment>('Appointment')
      .where({ id: appointmentId, recipientMembershipId: memberMembershipId })
      .forUpdate()
      .first()) ?? null
  );
}

export async function getAppointmentDashboardItemById(
  orgId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentDashboardItem | null> {
  const db = getExecutor(trx);

  return (
    (await createAppointmentDashboardBaseQuery(db)
      .where('appointment.orgId', orgId)
      .andWhere('appointment.id', appointmentId)
      .first()) ?? null
  );
}

export async function getAppointmentDashboardItemByIdForMemberMembership(
  memberMembershipId: string,
  appointmentId: string,
  trx?: Knex.Transaction
): Promise<AppointmentDashboardItem | null> {
  const db = getExecutor(trx);

  return (
    (await createAppointmentDashboardBaseQuery(db)
      .where('appointment.recipientMembershipId', memberMembershipId)
      .andWhere('appointment.id', appointmentId)
      .first()) ?? null
  );
}

export async function findSlotBlockingAppointmentByAvailabilitySlotId(
  orgId: string,
  availabilitySlotId: string,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<Appointment>(db, 'Appointment', orgId)
      .andWhere({ availabilitySlotId })
      .whereIn('status', SLOT_BLOCKING_APPOINTMENT_STATUSES)
      .orderBy('createdAt', 'asc')
      .first()) ?? null
  );
}

export async function findSlotBlockingAppointmentByAvailabilitySlotIdExcludingAppointment(
  orgId: string,
  availabilitySlotId: string,
  excludedAppointmentId: string,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  return (
    (await scopedToOrg<Appointment>(db, 'Appointment', orgId)
      .andWhere({ availabilitySlotId })
      .andWhereNot({ id: excludedAppointmentId })
      .whereIn('status', SLOT_BLOCKING_APPOINTMENT_STATUSES)
      .orderBy('createdAt', 'asc')
      .first()) ?? null
  );
}

export async function findOverlappingBlockingAppointmentForTherapist(
  orgId: string,
  therapistId: string,
  startsAt: Date,
  endsAt: Date,
  trx?: Knex.Transaction,
  excludedAppointmentId?: string
): Promise<Appointment | null> {
  const db = getExecutor(trx);
  const query = scopedToOrg<Appointment>(db, 'Appointment', orgId)
    .andWhere({ therapistId })
    .andWhere('startsAt', '<', endsAt)
    .andWhere('endsAt', '>', startsAt)
    .whereIn('status', SLOT_BLOCKING_APPOINTMENT_STATUSES)
    .orderBy('startsAt', 'asc');

  if (excludedAppointmentId) {
    query.andWhereNot({ id: excludedAppointmentId });
  }

  return (await query.first()) ?? null;
}

export async function listAppointmentDashboardItemsForMemberMembership(
  memberMembershipId: string,
  trx?: Knex.Transaction
): Promise<AppointmentDashboardItem[]> {
  const db = getExecutor(trx);

  return createAppointmentDashboardBaseQuery(db)
    .where('appointment.recipientMembershipId', memberMembershipId)
    .orderBy('appointment.startsAt', 'asc');
}

export async function listAppointmentDashboardItemsForTherapist(
  orgId: string,
  therapistId: string,
  trx?: Knex.Transaction
): Promise<AppointmentDashboardItem[]> {
  const db = getExecutor(trx);

  return createAppointmentDashboardBaseQuery(db)
    .where('appointment.orgId', orgId)
    .andWhere('appointment.therapistId', therapistId)
    .orderBy('appointment.startsAt', 'asc');
}

export async function listAppointmentDashboardItemsForProviderOrg(
  orgId: string,
  trx?: Knex.Transaction
): Promise<AppointmentDashboardItem[]> {
  const db = getExecutor(trx);

  return createAppointmentDashboardBaseQuery(db)
    .where('appointment.orgId', orgId)
    .orderBy('appointment.startsAt', 'asc');
}

export async function listProviderClientsForBookedAppointments(
  orgId: string,
  trx?: Knex.Transaction
): Promise<ProviderClientSummary[]> {
  const db = getExecutor(trx);

  const rows = await db('Appointment as appointment')
    .join(
      'OrgMembership as memberMembership',
      'memberMembership.id',
      'appointment.recipientMembershipId'
    )
    .join('User as memberUser', 'memberUser.id', 'appointment.recipientUserId')
    .where('appointment.orgId', orgId)
    .groupBy(
      'appointment.recipientMembershipId',
      'appointment.recipientUserId',
      'memberUser.fullName',
      'memberUser.email'
    )
    .select(
      'appointment.recipientMembershipId as memberMembershipId',
      'appointment.recipientUserId as memberUserId',
      'memberUser.fullName as memberName',
      'memberUser.email as memberEmail'
    )
    .min('appointment.bookedAt as firstBookedAt')
    .max('appointment.bookedAt as lastBookedAt')
    .count({ totalAppointments: 'appointment.id' })
    .sum({
      pendingAppointments: db.raw(
        "case when appointment.status = 'pending' then 1 else 0 end"
      ),
      confirmedAppointments: db.raw(
        "case when appointment.status = 'confirmed' then 1 else 0 end"
      ),
      completedAppointments: db.raw(
        "case when appointment.status = 'completed' then 1 else 0 end"
      ),
    })
    .orderBy('lastBookedAt', 'desc');

  return rows.map((row) => ({
    memberMembershipId: row.memberMembershipId,
    memberUserId: row.memberUserId,
    memberName: row.memberName,
    memberEmail: row.memberEmail,
    firstBookedAt: row.firstBookedAt,
    lastBookedAt: row.lastBookedAt,
    totalAppointments: Number(row.totalAppointments ?? 0),
    pendingAppointments: Number(row.pendingAppointments ?? 0),
    confirmedAppointments: Number(row.confirmedAppointments ?? 0),
    completedAppointments: Number(row.completedAppointments ?? 0),
  }));
}

export async function getConsumerOrgAppointmentAggregateStats(
  consumerOrgId: string,
  trx?: Knex.Transaction
): Promise<ConsumerOrgAppointmentAggregateStats> {
  const db = getExecutor(trx);
  const now = new Date();

  const row = await db('Appointment as appointment')
    .where('appointment.sponsorOrgId', consumerOrgId)
    .first({
      totalAppointments: db.raw('count(appointment.id)'),
      pendingAppointments: db.raw(
        "sum(case when appointment.status = 'pending' then 1 else 0 end)"
      ),
      confirmedAppointments: db.raw(
        "sum(case when appointment.status = 'confirmed' then 1 else 0 end)"
      ),
      completedAppointments: db.raw(
        "sum(case when appointment.status = 'completed' then 1 else 0 end)"
      ),
      cancelledAppointments: db.raw(
        "sum(case when appointment.status = 'cancelled' then 1 else 0 end)"
      ),
      declinedAppointments: db.raw(
        "sum(case when appointment.status = 'declined' then 1 else 0 end)"
      ),
      noShowAppointments: db.raw(
        "sum(case when appointment.status = 'no_show' then 1 else 0 end)"
      ),
      benefitBackedAppointments: db.raw(
        "sum(case when appointment.\"bookingFundingType\" = 'ORG_BENEFIT' then 1 else 0 end)"
      ),
      uniqueMembersWithBookings: db.raw(
        'count(distinct appointment."recipientMembershipId")'
      ),
      upcomingAppointments: db.raw(
        `sum(
          case
            when appointment.status in ('pending', 'confirmed')
             and appointment."startsAt" >= ?
            then 1
            else 0
          end
        )`,
        [now]
      ),
    });

  return {
    totalAppointments: Number(row?.totalAppointments ?? 0),
    pendingAppointments: Number(row?.pendingAppointments ?? 0),
    confirmedAppointments: Number(row?.confirmedAppointments ?? 0),
    completedAppointments: Number(row?.completedAppointments ?? 0),
    cancelledAppointments: Number(row?.cancelledAppointments ?? 0),
    declinedAppointments: Number(row?.declinedAppointments ?? 0),
    noShowAppointments: Number(row?.noShowAppointments ?? 0),
    benefitBackedAppointments: Number(row?.benefitBackedAppointments ?? 0),
    uniqueMembersWithBookings: Number(row?.uniqueMembersWithBookings ?? 0),
    upcomingAppointments: Number(row?.upcomingAppointments ?? 0),
  };
}

export async function updateAppointment(
  orgId: string,
  appointmentId: string,
  patch: AppointmentPatch,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  await scopedToOrg<Appointment>(db, 'Appointment', orgId)
    .andWhere({ id: appointmentId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getAppointmentById(orgId, appointmentId, trx);
}

export async function updateAppointmentGlobal(
  appointmentId: string,
  patch: AppointmentPatch,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  await db<Appointment>('Appointment')
    .where({ id: appointmentId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getAppointmentByIdGlobal(appointmentId, trx);
}

export async function updateAppointmentForMemberMembership(
  memberMembershipId: string,
  appointmentId: string,
  patch: AppointmentPatch,
  trx?: Knex.Transaction
): Promise<Appointment | null> {
  const db = getExecutor(trx);

  await db<Appointment>('Appointment')
    .where({ id: appointmentId, recipientMembershipId: memberMembershipId })
    .update({
      ...patch,
      updatedAt: new Date(),
    });

  return getAppointmentByIdForMemberMembership(
    memberMembershipId,
    appointmentId,
    trx
  );
}