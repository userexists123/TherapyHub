import type { Knex } from 'knex';
import { createUser, findUserByEmail } from '../../src/models/user.model';
import {
  bootstrapOrganizationForUser,
  bootstrapPersonalConsumerForUser,
  bootstrapSoloProviderForUser,
} from '../../src/services/onboarding.service';
import { registerUser } from '../../src/services/auth.service';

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

const mockedCreateUser = jest.mocked(createUser);
const mockedFindUserByEmail = jest.mocked(findUserByEmail);
const mockedBootstrapOrganizationForUser = jest.mocked(bootstrapOrganizationForUser);
const mockedBootstrapPersonalConsumerForUser = jest.mocked(
  bootstrapPersonalConsumerForUser
);
const mockedBootstrapSoloProviderForUser = jest.mocked(bootstrapSoloProviderForUser);

describe('registerUser', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedFindUserByEmail.mockResolvedValue(null);
    mockedCreateUser.mockImplementation(async (user) => user);
  });

  it('creates a hidden personal consumer context for individual registration', async () => {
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
    expect(mockedBootstrapOrganizationForUser).not.toHaveBeenCalled();
    expect(mockedBootstrapSoloProviderForUser).not.toHaveBeenCalled();
    expect(result.activeContext).toEqual({
      orgId: 'personal_org_1',
      membershipId: 'personal_membership_1',
      kind: 'personal_consumer',
      category: 'individual',
      roles: ['Member'],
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

  it('keeps organization registration on the organization bootstrap path', async () => {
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
});