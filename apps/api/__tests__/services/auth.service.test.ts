import type { Knex } from 'knex';
import { createUser, findUserByEmail } from '../../src/models/user.model';
import {
  bootstrapOrganizationForUser,
  bootstrapPersonalConsumerForUser,
  bootstrapSoloProviderForUser,
} from '../../src/services/onboarding.service';
import { registerUser } from '../../src/services/auth.service';
import { issueEmailVerificationToken } from '../../src/services/emailVerification.service';
import { getMailService } from '../../src/services/mail';

jest.mock('../../src/db/knex', () => ({
  getDb: jest.fn(() => ({
    transaction: jest.fn(async (callback: (trx: Knex.Transaction) => Promise<void>) =>
      callback({} as Knex.Transaction)
    ),
  })),
}));

jest.mock('../../src/models/user.model', () => ({
  createUser: jest.fn(),
  findUserByEmail: jest.fn(),
}));

jest.mock('../../src/utils/password', () => ({
  hashPassword: jest.fn(async () => 'hashed-password'),
  verifyPassword: jest.fn(),
}));

jest.mock('../../src/services/onboarding.service', () => ({
  bootstrapOrganizationForUser: jest.fn(),
  bootstrapPersonalConsumerForUser: jest.fn(),
  bootstrapSoloProviderForUser: jest.fn(),
}));

jest.mock('../../src/services/emailVerification.service', () => ({
  issueEmailVerificationToken: jest.fn(),
}));

jest.mock('../../src/services/mail', () => ({
  getMailService: jest.fn(),
}));

const mockedCreateUser = jest.mocked(createUser);
const mockedFindUserByEmail = jest.mocked(findUserByEmail);
const mockedBootstrapOrganizationForUser = jest.mocked(bootstrapOrganizationForUser);
const mockedBootstrapPersonalConsumerForUser = jest.mocked(
  bootstrapPersonalConsumerForUser
);
const mockedBootstrapSoloProviderForUser = jest.mocked(bootstrapSoloProviderForUser);
const mockedIssueEmailVerificationToken = jest.mocked(issueEmailVerificationToken);
const mockedGetMailService = jest.mocked(getMailService);

describe('registerUser', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.APP_BASE_URL = 'https://www.therapyhut.in';

    mockedFindUserByEmail.mockResolvedValue(null);
    mockedCreateUser.mockImplementation(async (user) => user);

    mockedIssueEmailVerificationToken.mockResolvedValue({
      rawToken: 'raw-token-1',
      expiresAt: new Date('2026-05-21T00:00:00.000Z'),
      nextResendAllowedAt: new Date('2026-05-20T00:01:00.000Z'),
      record: {
        id: 'token_1',
        userId: 'user_1',
        email: 'person@example.com',
        tokenHash: 'hash',
        expiresAt: new Date('2026-05-21T00:00:00.000Z'),
        consumedAt: null,
        resendCount: 0,
        lastSentAt: new Date('2026-05-20T00:00:00.000Z'),
        lastResentAt: null,
        nextResendAllowedAt: new Date('2026-05-20T00:01:00.000Z'),
        resendWindowStartedAt: new Date('2026-05-20T00:00:00.000Z'),
        resendWindowCount: 0,
        createdAt: new Date('2026-05-20T00:00:00.000Z'),
        updatedAt: new Date('2026-05-20T00:00:00.000Z'),
      },
    });

    mockedGetMailService.mockReturnValue({
      sendVerificationEmail: jest.fn(async () => ({
        provider: 'aws_ses',
        messageId: 'message_1',
        acceptedAt: '2026-05-20T00:00:00.000Z',
      })),
      sendInviteEmail: jest.fn(),
      sendPasswordResetEmail: jest.fn(),
      sendNotificationEmail: jest.fn(),
    } as unknown as ReturnType<typeof getMailService>);
  });

  it('creates a hidden personal consumer context for individual registration and sends verification email', async () => {
    mockedBootstrapPersonalConsumerForUser.mockResolvedValue({
      orgId: 'personal_org_1',
      membershipId: 'personal_membership_1',
      kind: 'personal_consumer',
      category: 'individual',
      roles: ['Member'],
    });

    const result = await registerUser(
      ' PERSON@example.com ',
      'password123',
      'Pat Consumer'
    );

    expect(mockedCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'person@example.com',
        fullName: 'Pat Consumer',
        isPlatformAdmin: false,
        emailVerifiedAt: null,
      }),
      expect.anything()
    );

    expect(mockedBootstrapPersonalConsumerForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: expect.any(String),
        email: 'person@example.com',
        fullName: 'Pat Consumer',
      }),
      expect.anything()
    );

    expect(mockedIssueEmailVerificationToken).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: expect.any(String),
        email: 'person@example.com',
      })
    );

    const mailService = mockedGetMailService.mock.results[0]?.value;
    expect(mailService.sendVerificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: { email: 'person@example.com' },
        url: 'https://www.therapyhut.in/verify-email?token=raw-token-1',
        expiresInMinutes: 1440,
      })
    );

    expect(result.activeContext).toEqual({
      orgId: 'personal_org_1',
      membershipId: 'personal_membership_1',
      kind: 'personal_consumer',
      category: 'individual',
      roles: ['Member'],
    });

    expect(result.verification).toEqual({
      required: true,
      emailSent: true,
      nextResendAllowedAt: '2026-05-20T00:01:00.000Z',
    });
  });

  it('creates a hidden solo provider context without requiring an organization name', async () => {
    mockedBootstrapSoloProviderForUser.mockResolvedValue({
      orgId: 'solo_org_1',
      membershipId: 'solo_membership_1',
      kind: 'solo_provider',
      category: 'solo',
      roles: ['OrgAdmin', 'Therapist'],
    });

    const result = await registerUser('solo@example.com', 'password123', 'Sam Solo', {
      type: 'solo',
    });

    expect(mockedCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'solo@example.com',
        fullName: 'Sam Solo',
        isPlatformAdmin: false,
      }),
      expect.anything()
    );

    expect(mockedBootstrapSoloProviderForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: expect.any(String),
        email: 'solo@example.com',
        fullName: 'Sam Solo',
      }),
      expect.anything()
    );

    expect(mockedBootstrapOrganizationForUser).not.toHaveBeenCalled();
    expect(mockedBootstrapPersonalConsumerForUser).not.toHaveBeenCalled();

    expect(result.activeContext).toEqual({
      orgId: 'solo_org_1',
      membershipId: 'solo_membership_1',
      kind: 'solo_provider',
      category: 'solo',
      roles: ['OrgAdmin', 'Therapist'],
    });
  });

  it('creates consumer organization founders with OrgAdmin and Member roles', async () => {
    mockedBootstrapOrganizationForUser.mockResolvedValue({
      orgId: 'consumer_org_1',
      membershipId: 'consumer_membership_1',
      kind: 'consumer_org',
      category: 'company',
      roles: ['OrgAdmin', 'Member'],
    });

    const result = await registerUser(
      'founder@example.com',
      'password123',
      'Founder',
      {
        name: 'Acme Benefits',
        type: 'company',
      }
    );

    expect(mockedBootstrapOrganizationForUser).toHaveBeenCalledWith(
      {
        userId: expect.any(String),
        organizationName: 'Acme Benefits',
        organizationType: 'company',
        providerFounderIsTherapist: undefined,
      },
      expect.anything()
    );

    expect(result.activeContext).toEqual({
      orgId: 'consumer_org_1',
      membershipId: 'consumer_membership_1',
      kind: 'consumer_org',
      category: 'company',
      roles: ['OrgAdmin', 'Member'],
    });
  });

  it('keeps provider organization founders admin-only by default', async () => {
    mockedBootstrapOrganizationForUser.mockResolvedValue({
      orgId: 'provider_org_1',
      membershipId: 'provider_membership_1',
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin'],
    });

    const result = await registerUser('admin@example.com', 'password123', 'Admin', {
      name: 'Care Clinic',
      type: 'clinic',
    });

    expect(mockedBootstrapOrganizationForUser).toHaveBeenCalledWith(
      {
        userId: expect.any(String),
        organizationName: 'Care Clinic',
        organizationType: 'clinic',
        providerFounderIsTherapist: undefined,
      },
      expect.anything()
    );

    expect(mockedBootstrapPersonalConsumerForUser).not.toHaveBeenCalled();
    expect(mockedBootstrapSoloProviderForUser).not.toHaveBeenCalled();

    expect(result.activeContext).toEqual({
      orgId: 'provider_org_1',
      membershipId: 'provider_membership_1',
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin'],
    });
  });

  it('adds the optional Therapist role for provider founders who also provide services', async () => {
    mockedBootstrapOrganizationForUser.mockResolvedValue({
      orgId: 'provider_org_2',
      membershipId: 'provider_membership_2',
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin', 'Therapist'],
    });

    const result = await registerUser('owner@example.com', 'password123', 'Owner', {
      name: 'Care Group',
      type: 'clinic',
      providerFounderIsTherapist: true,
    });

    expect(mockedBootstrapOrganizationForUser).toHaveBeenCalledWith(
      {
        userId: expect.any(String),
        organizationName: 'Care Group',
        organizationType: 'clinic',
        providerFounderIsTherapist: true,
      },
      expect.anything()
    );

    expect(result.activeContext).toEqual({
      orgId: 'provider_org_2',
      membershipId: 'provider_membership_2',
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin', 'Therapist'],
    });
  });

  it('does not fail account creation if SES send fails after token creation', async () => {
    mockedBootstrapPersonalConsumerForUser.mockResolvedValue({
      orgId: 'personal_org_1',
      membershipId: 'personal_membership_1',
      kind: 'personal_consumer',
      category: 'individual',
      roles: ['Member'],
    });

    mockedGetMailService.mockReturnValueOnce({
      sendVerificationEmail: jest.fn(async () => {
        throw new Error('MAIL_PROVIDER_SEND_FAILED');
      }),
      sendInviteEmail: jest.fn(),
      sendPasswordResetEmail: jest.fn(),
      sendNotificationEmail: jest.fn(),
    } as unknown as ReturnType<typeof getMailService>);

    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    try {
      const result = await registerUser(
        'fail@example.com',
        'password123',
        'Fail Case'
      );

      expect(result.verification).toEqual({
        required: true,
        emailSent: false,
        nextResendAllowedAt: '2026-05-20T00:01:00.000Z',
      });

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'EMAIL_VERIFICATION_SEND_FAILED:',
        expect.any(Error)
      );
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});