import type { Appointment } from '../src/models/appointment.model';

const emitPlatformEvent = jest.fn();

jest.mock('../src/realtime/socket', () => ({
  createRealtimeEnvelope: jest.fn(
    (type: string, actor: unknown, payload: unknown) => ({
      id: 'event_1',
      type,
      occurredAt: '2026-07-13T10:00:00.000Z',
      actor,
      payload,
    })
  ),
  emitPlatformEvent: (event: unknown, rooms: string[]) =>
    emitPlatformEvent(event, rooms),
}));

import {
  publishAppointmentEvent,
  publishAvailabilityChanged,
  publishBenefitChanged,
  publishInviteChanged,
  publishNotification,
  publishPaymentChanged,
} from '../src/realtime/publishers';

describe('realtime publishers', () => {
  beforeEach(() => {
    emitPlatformEvent.mockClear();
  });

  it('publishes appointment events to appointment, provider, therapist, recipient, and sponsor rooms', () => {
    const appointment: Appointment = {
      id: 'appointment_1',
      orgId: 'provider_org_1',
      therapistId: 'therapist_1',
      availabilitySlotId: 'slot_1',
      memberMembershipId: 'member_membership_1',
      recipientMembershipId: 'member_membership_1',
      benefitEnrollmentId: 'benefit_enrollment_1',
      bookingFundingType: 'ORG_BENEFIT',
      sponsorOrgId: 'consumer_org_1',
      recipientUserId: 'user_1',
      paymentStatus: 'NOT_REQUIRED',
      status: 'confirmed',
      startsAt: new Date('2026-07-13T09:00:00.000Z'),
      endsAt: new Date('2026-07-13T10:00:00.000Z'),
      sessionMode: 'virtual',
      bookedAt: new Date('2026-07-12T09:00:00.000Z'),
      cancelledAt: null,
      cancellationReason: null,
      createdAt: new Date('2026-07-12T09:00:00.000Z'),
      updatedAt: new Date('2026-07-12T09:00:00.000Z'),
    };

    publishAppointmentEvent({
      type: 'appointment.confirmed',
      appointment,
      actor: {
        userId: 'therapist_user_1',
        membershipId: 'therapist_membership_1',
        orgId: 'provider_org_1',
      },
    });

    expect(emitPlatformEvent).toHaveBeenCalledTimes(1);
    expect(emitPlatformEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'appointment.confirmed',
        payload: expect.objectContaining({
          appointmentId: 'appointment_1',
          providerOrgId: 'provider_org_1',
          therapistId: 'therapist_1',
          recipientUserId: 'user_1',
          sponsorOrgId: 'consumer_org_1',
          status: 'confirmed',
        }),
      }),
      [
        'appointment:appointment_1',
        'provider:provider_org_1',
        'therapist:therapist_1',
        'user:user_1',
        'org:consumer_org_1',
      ]
    );
  });

  it('publishes availability changes to provider and therapist rooms', () => {
    publishAvailabilityChanged({
      providerOrgId: 'provider_org_1',
      therapistId: 'therapist_1',
      availabilitySlotId: 'slot_1',
      change: 'updated',
      actor: {
        membershipId: 'therapist_membership_1',
        orgId: 'provider_org_1',
      },
    });

    expect(emitPlatformEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'availability.changed',
        payload: expect.objectContaining({
          providerOrgId: 'provider_org_1',
          therapistId: 'therapist_1',
          availabilitySlotId: 'slot_1',
          change: 'updated',
        }),
      }),
      ['provider:provider_org_1', 'therapist:therapist_1']
    );
  });

  it('publishes benefit changes only to the consumer org room', () => {
    publishBenefitChanged({
      orgId: 'consumer_org_1',
      enrollmentId: 'enrollment_1',
      programId: 'program_1',
      memberMembershipId: 'member_membership_1',
      appointmentId: 'appointment_1',
      eventType: 'quota_consumed',
      actor: {
        membershipId: 'member_membership_1',
        orgId: 'consumer_org_1',
      },
    });

    expect(emitPlatformEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'benefit.changed',
        payload: expect.objectContaining({
          orgId: 'consumer_org_1',
          enrollmentId: 'enrollment_1',
          programId: 'program_1',
          memberMembershipId: 'member_membership_1',
          appointmentId: 'appointment_1',
          eventType: 'quota_consumed',
        }),
      }),
      ['org:consumer_org_1']
    );
  });

  it('publishes invite changes only to the org room', () => {
    publishInviteChanged({
      orgId: 'consumer_org_1',
      inviteId: 'invite_1',
      email: 'member@example.com',
      status: 'pending',
      roles: ['Member'],
      actor: {
        userId: 'admin_user_1',
        membershipId: 'admin_membership_1',
        orgId: 'consumer_org_1',
      },
    });

    expect(emitPlatformEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'invite.changed',
        payload: expect.objectContaining({
          orgId: 'consumer_org_1',
          inviteId: 'invite_1',
          email: 'member@example.com',
          status: 'pending',
          roles: ['Member'],
        }),
      }),
      ['org:consumer_org_1']
    );
  });

  it('publishes payment changes to only available scoped rooms', () => {
    publishPaymentChanged({
      appointmentId: 'appointment_1',
      paymentId: 'payment_1',
      orgId: 'provider_org_1',
      userId: 'user_1',
      status: 'paid',
      actor: {
        userId: 'user_1',
      },
    });

    expect(emitPlatformEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'payment.changed',
        payload: expect.objectContaining({
          appointmentId: 'appointment_1',
          paymentId: 'payment_1',
          orgId: 'provider_org_1',
          userId: 'user_1',
          status: 'paid',
        }),
      }),
      ['org:provider_org_1', 'user:user_1', 'appointment:appointment_1']
    );
  });

  it('publishes notifications to explicit target scopes', () => {
    publishNotification({
      userId: 'user_1',
      orgId: 'org_1',
      providerOrgId: 'provider_org_1',
      therapistId: 'therapist_1',
      appointmentId: 'appointment_1',
      title: 'Updated',
      message: 'Something changed.',
      tone: 'info',
      href: '/dashboard',
      actor: {
        userId: 'actor_user_1',
      },
    });

    expect(emitPlatformEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'notification.created',
        payload: expect.objectContaining({
          title: 'Updated',
          message: 'Something changed.',
          tone: 'info',
          href: '/dashboard',
        }),
      }),
      [
        'user:user_1',
        'org:org_1',
        'provider:provider_org_1',
        'therapist:therapist_1',
        'appointment:appointment_1',
      ]
    );
  });
});