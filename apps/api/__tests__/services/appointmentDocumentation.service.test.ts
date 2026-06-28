import type { Knex } from 'knex';

jest.mock('crypto', () => ({
  randomUUID: jest.fn(() => 'note_1'),
}));

jest.mock('../../src/db/knex', () => ({
  getDb: jest.fn(),
}));

jest.mock('../../src/models/appointment.model', () => ({
  getAppointmentById: jest.fn(),
  updateAppointment: jest.fn(),
}));

jest.mock('../../src/models/appointmentDocumentation.model', () => ({
  createAppointmentNote: jest.fn(),
  createAppointmentOutcome: jest.fn(),
  isAppointmentNoteVisibility: jest.fn((value: unknown) =>
    ['PRIVATE_PROVIDER', 'PROVIDER_ORG'].includes(String(value))
  ),
  isAppointmentOutcomeVisibility: jest.fn((value: unknown) =>
    ['PRIVATE_PROVIDER', 'PROVIDER_ORG', 'MEMBER_SUMMARY'].includes(String(value))
  ),
  listAppointmentNotesForTherapistAppointment: jest.fn(),
  listAppointmentOutcomesForTherapistAppointment: jest.fn(),
  listMemberVisibleAppointmentOutcomes: jest.fn(),
  listProviderOrgVisibleAppointmentNotes: jest.fn(),
  listProviderOrgVisibleAppointmentOutcomes: jest.fn(),
}));

jest.mock('../../src/models/therapist.model', () => ({
  getTherapistByMembershipId: jest.fn(),
}));

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: jest.fn(),
}));

jest.mock('../../src/services/therapist.service', () => ({
  invalidateTherapistDiscoveryCache: jest.fn(),
}));

jest.mock('../../src/realtime/publishers', () => ({
  publishAppointmentEvent: jest.fn(),
}));

import { randomUUID } from 'crypto';
import { getDb } from '../../src/db/knex';
import {
  getAppointmentById,
  updateAppointment,
  type Appointment,
} from '../../src/models/appointment.model';
import {
  createAppointmentNote,
  createAppointmentOutcome,
  listAppointmentNotesForTherapistAppointment,
  listAppointmentOutcomesForTherapistAppointment,
  listMemberVisibleAppointmentOutcomes,
  listProviderOrgVisibleAppointmentNotes,
  listProviderOrgVisibleAppointmentOutcomes,
} from '../../src/models/appointmentDocumentation.model';
import { getTherapistByMembershipId } from '../../src/models/therapist.model';
import { writeAuditLog } from '../../src/services/auditLog.service';
import { invalidateTherapistDiscoveryCache } from '../../src/services/therapist.service';
import { publishAppointmentEvent } from '../../src/realtime/publishers';
import {
  completeCurrentTherapistAppointment,
  createTherapistAppointmentNote,
  createTherapistAppointmentOutcome,
  listCurrentMemberAppointmentOutcomes,
  listCurrentProviderOrgAppointmentNotes,
  listCurrentProviderOrgAppointmentOutcomes,
  listCurrentTherapistAppointmentNotes,
  listCurrentTherapistAppointmentOutcomes,
} from '../../src/services/appointmentDocumentation.service';

const mockedRandomUUID = jest.mocked(randomUUID);
const mockedGetDb = jest.mocked(getDb);
const mockedGetAppointmentById = jest.mocked(getAppointmentById);
const mockedUpdateAppointment = jest.mocked(updateAppointment);
const mockedCreateAppointmentNote = jest.mocked(createAppointmentNote);
const mockedCreateAppointmentOutcome = jest.mocked(createAppointmentOutcome);
const mockedListAppointmentNotesForTherapistAppointment = jest.mocked(
  listAppointmentNotesForTherapistAppointment
);
const mockedListAppointmentOutcomesForTherapistAppointment = jest.mocked(
  listAppointmentOutcomesForTherapistAppointment
);
const mockedListMemberVisibleAppointmentOutcomes = jest.mocked(
  listMemberVisibleAppointmentOutcomes
);
const mockedListProviderOrgVisibleAppointmentNotes = jest.mocked(
  listProviderOrgVisibleAppointmentNotes
);
const mockedListProviderOrgVisibleAppointmentOutcomes = jest.mocked(
  listProviderOrgVisibleAppointmentOutcomes
);
const mockedGetTherapistByMembershipId = jest.mocked(getTherapistByMembershipId);
const mockedWriteAuditLog = jest.mocked(writeAuditLog);
const mockedInvalidateTherapistDiscoveryCache = jest.mocked(
  invalidateTherapistDiscoveryCache
);
const mockedPublishAppointmentEvent = jest.mocked(publishAppointmentEvent);

const trx = {} as Knex.Transaction;

const therapist = {
  id: 'therapist_1',
  orgId: 'provider_org_1',
  membershipId: 'therapist_membership_1',
  fullName: 'Dr Provider',
  bio: null,
  specialties: [],
  languages: [],
  sessionMode: 'virtual' as const,
  city: null,
  location: null,
  isActive: true,
  createdAt: new Date('2026-07-01T00:00:00.000Z'),
  updatedAt: new Date('2026-07-01T00:00:00.000Z'),
};

const completedAppointment: Appointment = {
  id: 'appointment_1',
  orgId: 'provider_org_1',
  therapistId: 'therapist_1',
  availabilitySlotId: 'slot_1',
  memberMembershipId: 'member_membership_1',
  recipientMembershipId: 'member_membership_1',
  benefitEnrollmentId: null,
  bookingFundingType: 'PERSONAL',
  sponsorOrgId: null,
  recipientUserId: 'member_user_1',
  paymentStatus: 'PAID',
  invoiceId: 'invoice_1',
  paymentId: 'payment_1',
  paymentRequiredAt: new Date('2026-07-01T00:00:00.000Z'),
  paymentCompletedAt: new Date('2026-07-01T00:05:00.000Z'),
  paymentFailedAt: null,
  status: 'completed',
  startsAt: new Date('2026-07-19T10:00:00.000Z'),
  endsAt: new Date('2026-07-19T11:00:00.000Z'),
  sessionMode: 'virtual',
  bookedAt: new Date('2026-07-18T10:00:00.000Z'),
  cancelledAt: null,
  cancellationReason: null,
  createdAt: new Date('2026-07-18T10:00:00.000Z'),
  updatedAt: new Date('2026-07-18T10:00:00.000Z'),
};

const confirmedAppointment: Appointment = {
  ...completedAppointment,
  status: 'confirmed',
};

function setupTransaction() {
  mockedGetDb.mockReturnValue({
    transaction: jest.fn(async (callback: (tx: Knex.Transaction) => unknown) =>
      callback(trx)
    ),
  } as unknown as ReturnType<typeof getDb>);
}

describe('appointment documentation service privacy', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedRandomUUID.mockReturnValue('note_1' as ReturnType<typeof randomUUID>);
    setupTransaction();
    mockedGetTherapistByMembershipId.mockResolvedValue(therapist);
    mockedGetAppointmentById.mockResolvedValue(completedAppointment);
  });

  it('lets the assigned therapist create a private provider note only after completion', async () => {
    const createdNote = {
      id: 'note_1',
      appointmentId: 'appointment_1',
      providerOrgId: 'provider_org_1',
      therapistId: 'therapist_1',
      authorUserId: 'therapist_user_1',
      authorMembershipId: 'therapist_membership_1',
      visibility: 'PRIVATE_PROVIDER' as const,
      content: 'Clinical note',
      createdAt: expect.any(Date) as Date,
      updatedAt: expect.any(Date) as Date,
    };

    mockedCreateAppointmentNote.mockResolvedValue(createdNote);

    const result = await createTherapistAppointmentNote({
      providerOrgId: 'provider_org_1',
      therapistMembershipId: 'therapist_membership_1',
      authorUserId: 'therapist_user_1',
      appointmentId: 'appointment_1',
      content: '  Clinical note  ',
    });

    expect(result).toBe(createdNote);
    expect(mockedCreateAppointmentNote).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentId: 'appointment_1',
        providerOrgId: 'provider_org_1',
        therapistId: 'therapist_1',
        authorUserId: 'therapist_user_1',
        authorMembershipId: 'therapist_membership_1',
        visibility: 'PRIVATE_PROVIDER',
        content: 'Clinical note',
      }),
      trx
    );
    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'provider_org_1',
        action: 'appointment_note.created',
        targetType: 'AppointmentNote',
        targetId: 'note_1',
      }),
      trx
    );
  });

  it('blocks notes for non-completed appointments', async () => {
    mockedGetAppointmentById.mockResolvedValue(confirmedAppointment);

    await expect(
      createTherapistAppointmentNote({
        providerOrgId: 'provider_org_1',
        therapistMembershipId: 'therapist_membership_1',
        authorUserId: 'therapist_user_1',
        appointmentId: 'appointment_1',
        content: 'Draft note',
      })
    ).rejects.toThrow('APPOINTMENT_NOT_COMPLETED');

    expect(mockedCreateAppointmentNote).not.toHaveBeenCalled();
  });

  it('blocks documentation when the therapist does not own the appointment', async () => {
    mockedGetAppointmentById.mockResolvedValue({
      ...completedAppointment,
      therapistId: 'therapist_2',
    });

    await expect(
      createTherapistAppointmentOutcome({
        providerOrgId: 'provider_org_1',
        therapistMembershipId: 'therapist_membership_1',
        authorUserId: 'therapist_user_1',
        appointmentId: 'appointment_1',
        summary: 'Summary',
      })
    ).rejects.toThrow('FORBIDDEN');

    expect(mockedCreateAppointmentOutcome).not.toHaveBeenCalled();
  });

  it('creates member-safe outcomes only when explicitly marked MEMBER_SUMMARY', async () => {
    const createdOutcome = {
      id: 'outcome_1',
      appointmentId: 'appointment_1',
      providerOrgId: 'provider_org_1',
      therapistId: 'therapist_1',
      authorUserId: 'therapist_user_1',
      authorMembershipId: 'therapist_membership_1',
      visibility: 'MEMBER_SUMMARY' as const,
      summary: 'Member-safe summary',
      recommendation: 'Follow up next month',
      createdAt: expect.any(Date) as Date,
      updatedAt: expect.any(Date) as Date,
    };

    mockedRandomUUID.mockReturnValue('outcome_1' as ReturnType<typeof randomUUID>);
    mockedCreateAppointmentOutcome.mockResolvedValue(createdOutcome);

    const result = await createTherapistAppointmentOutcome({
      providerOrgId: 'provider_org_1',
      therapistMembershipId: 'therapist_membership_1',
      authorUserId: 'therapist_user_1',
      appointmentId: 'appointment_1',
      visibility: 'MEMBER_SUMMARY',
      summary: '  Member-safe summary  ',
      recommendation: '  Follow up next month  ',
    });

    expect(result).toBe(createdOutcome);
    expect(mockedCreateAppointmentOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        visibility: 'MEMBER_SUMMARY',
        summary: 'Member-safe summary',
        recommendation: 'Follow up next month',
      }),
      trx
    );
  });

  it('keeps member outcome reads scoped to member-visible summaries', async () => {
    mockedListMemberVisibleAppointmentOutcomes.mockResolvedValue([
      {
        id: 'outcome_1',
        appointmentId: 'appointment_1',
        providerOrgId: 'provider_org_1',
        therapistId: 'therapist_1',
        authorUserId: 'therapist_user_1',
        authorMembershipId: 'therapist_membership_1',
        visibility: 'MEMBER_SUMMARY',
        summary: 'Member summary',
        recommendation: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    await expect(
      listCurrentMemberAppointmentOutcomes(
        'member_membership_1',
        'appointment_1'
      )
    ).resolves.toHaveLength(1);

    expect(mockedListMemberVisibleAppointmentOutcomes).toHaveBeenCalledWith(
      'member_membership_1',
      'appointment_1'
    );
  });

  it('keeps provider org and therapist reads on provider-scoped model helpers', async () => {
    mockedListProviderOrgVisibleAppointmentNotes.mockResolvedValue([]);
    mockedListProviderOrgVisibleAppointmentOutcomes.mockResolvedValue([]);
    mockedListAppointmentNotesForTherapistAppointment.mockResolvedValue([]);
    mockedListAppointmentOutcomesForTherapistAppointment.mockResolvedValue([]);

    await listCurrentProviderOrgAppointmentNotes('provider_org_1', 'appointment_1');
    await listCurrentProviderOrgAppointmentOutcomes('provider_org_1', 'appointment_1');
    await listCurrentTherapistAppointmentNotes(
      'provider_org_1',
      'therapist_membership_1',
      'appointment_1'
    );
    await listCurrentTherapistAppointmentOutcomes(
      'provider_org_1',
      'therapist_membership_1',
      'appointment_1'
    );

    expect(mockedListProviderOrgVisibleAppointmentNotes).toHaveBeenCalledWith(
      'provider_org_1',
      'appointment_1'
    );
    expect(mockedListProviderOrgVisibleAppointmentOutcomes).toHaveBeenCalledWith(
      'provider_org_1',
      'appointment_1'
    );
    expect(mockedListAppointmentNotesForTherapistAppointment).toHaveBeenCalledWith(
      'provider_org_1',
      'therapist_1',
      'appointment_1'
    );
    expect(mockedListAppointmentOutcomesForTherapistAppointment).toHaveBeenCalledWith(
      'provider_org_1',
      'therapist_1',
      'appointment_1'
    );
  });

  it('marks a confirmed appointment complete and emits a realtime event', async () => {
    mockedGetAppointmentById.mockResolvedValue(confirmedAppointment);
    mockedUpdateAppointment.mockResolvedValue(completedAppointment);

    const result = await completeCurrentTherapistAppointment(
      'provider_org_1',
      'therapist_membership_1',
      'therapist_user_1',
      'appointment_1'
    );

    expect(result.status).toBe('completed');
    expect(mockedUpdateAppointment).toHaveBeenCalledWith(
      'provider_org_1',
      'appointment_1',
      { status: 'completed' },
      trx
    );
    expect(mockedInvalidateTherapistDiscoveryCache).toHaveBeenCalled();
    expect(mockedPublishAppointmentEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'appointment.completed',
        appointment: completedAppointment,
      })
    );
  });
});