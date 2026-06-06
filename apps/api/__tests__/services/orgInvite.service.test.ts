import type { Knex } from 'knex';
import {
  acceptInvite,
  acceptInviteForExistingUser,
  createInvite,
  getInvitesForOrg,
} from '../../src/services/orgInvite.service';
import {
  createOrgInvite,
  findOrgInviteByTokenHash,
  findPendingInviteByOrgAndEmail,
  listOrgInvites,
  markInviteAccepted,
} from '../../src/models/orgInvite.model';
import {
  getOrganizationById,
  type Organization,
} from '../../src/models/organization.model';
import { createUser, findUserByEmail, findUserById } from '../../src/models/user.model';
import {
  createMembership,
  findMembershipByUserAndOrg,
} from '../../src/models/membership.model';
import { writeAuditLog } from '../../src/services/auditLog.service';

jest.mock('../../src/db/knex', () => ({
  getDb: jest.fn(() => ({
    transaction: jest.fn(async (callback: (trx: Knex.Transaction) => Promise<void>) =>
      callback({} as Knex.Transaction)
    ),
  })),
}));

jest.mock('../../src/models/organization.model', () => ({
  getOrganizationById: jest.fn(),
}));

jest.mock('../../src/models/orgInvite.model', () => ({
  createOrgInvite: jest.fn(),
  findOrgInviteByTokenHash: jest.fn(),
  findPendingInviteByOrgAndEmail: jest.fn(),
  listOrgInvites: jest.fn(),
  markInviteAccepted: jest.fn(),
}));

jest.mock('../../src/models/user.model', () => ({
  createUser: jest.fn(),
  findUserByEmail: jest.fn(),
  findUserById: jest.fn(),
}));

jest.mock('../../src/models/membership.model', () => ({
  createMembership: jest.fn(),
  findMembershipByUserAndOrg: jest.fn(),
}));

jest.mock('../../src/utils/password', () => ({
  hashPassword: jest.fn(async () => 'hashed-password'),
}));

jest.mock('../../src/services/auditLog.service', () => ({
  writeAuditLog: jest.fn(),
}));

const mockedCreateOrgInvite = jest.mocked(createOrgInvite);
const mockedFindOrgInviteByTokenHash = jest.mocked(findOrgInviteByTokenHash);
const mockedFindPendingInviteByOrgAndEmail = jest.mocked(findPendingInviteByOrgAndEmail);
const mockedListOrgInvites = jest.mocked(listOrgInvites);
const mockedMarkInviteAccepted = jest.mocked(markInviteAccepted);
const mockedGetOrganizationById = jest.mocked(getOrganizationById);
const mockedCreateUser = jest.mocked(createUser);
const mockedFindUserByEmail = jest.mocked(findUserByEmail);
const mockedFindUserById = jest.mocked(findUserById);
const mockedCreateMembership = jest.mocked(createMembership);
const mockedFindMembershipByUserAndOrg = jest.mocked(findMembershipByUserAndOrg);
const mockedWriteAuditLog = jest.mocked(writeAuditLog);

function makeAuditLogEntry(): Awaited<ReturnType<typeof writeAuditLog>> {
  return {
    id: 'audit_1',
    orgId: 'org_1',
    actorUserId: 'admin_user_1',
    actorMembershipId: 'admin_membership_1',
    action: 'invite.created',
    targetType: 'OrgInvite',
    targetId: 'invite_1',
    metadata: {},
    createdAt: new Date('2026-05-27T00:00:00.000Z'),
  };
}

function makeOrganization(overrides: Partial<Organization> = {}): Organization {
  return {
    id: 'org_1',
    name: 'Acme Care',
    slug: 'acme-care',
    type: 'company',
    kind: 'consumer_org',
    category: 'company',
    isInternal: false,
    createdAt: new Date('2026-05-01T00:00:00.000Z'),
    updatedAt: new Date('2026-05-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('orgInvite.service role rules and lifecycle', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockedGetOrganizationById.mockResolvedValue(makeOrganization());
    mockedFindPendingInviteByOrgAndEmail.mockResolvedValue(null);
    mockedCreateOrgInvite.mockImplementation(async (invite) => invite);
    mockedWriteAuditLog.mockResolvedValue(makeAuditLogEntry());
  });

  it('creates a consumer org member invite', async () => {
    const result = await createInvite({
      orgId: 'org_1',
      invitedByUserId: 'admin_user_1',
      invitedByMembershipId: 'admin_membership_1',
      email: ' New.Member@Example.com ',
      roles: ['Member'],
    });

    expect(result.email).toBe('new.member@example.com');
    expect(result.roles).toEqual(['Member']);

    expect(mockedCreateOrgInvite).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'new.member@example.com',
        roles: ['Member'],
        status: 'pending',
      }),
      expect.anything()
    );
  });

  it('creates a consumer org admin plus member invite and normalizes role order', async () => {
    const result = await createInvite({
      orgId: 'org_1',
      invitedByUserId: 'admin_user_1',
      invitedByMembershipId: 'admin_membership_1',
      email: 'consumer.admin@example.com',
      roles: ['Member', 'OrgAdmin'],
    });

    expect(result.roles).toEqual(['OrgAdmin', 'Member']);

    expect(mockedCreateOrgInvite).toHaveBeenCalledWith(
      expect.objectContaining({
        roles: ['OrgAdmin', 'Member'],
      }),
      expect.anything()
    );

    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'invite.created',
        metadata: expect.objectContaining({
          roles: ['OrgAdmin', 'Member'],
        }),
      }),
      expect.anything()
    );
  });

  it('blocks invalid consumer org invite role combinations', async () => {
    await expect(
      createInvite({
        orgId: 'org_1',
        invitedByUserId: 'admin_user_1',
        email: 'bad@example.com',
        roles: ['Therapist'],
      })
    ).rejects.toThrow('INVALID_INVITE_ROLE_COMBINATION');

    expect(mockedCreateOrgInvite).not.toHaveBeenCalled();
  });

  it('creates provider org therapist, admin, and admin therapist invites', async () => {
    mockedGetOrganizationById.mockResolvedValue(
      makeOrganization({
        type: 'clinic',
        kind: 'provider_org',
        category: 'clinic',
      })
    );

    await expect(
      createInvite({
        orgId: 'org_1',
        invitedByUserId: 'admin_user_1',
        email: 'therapist@example.com',
        roles: ['Therapist'],
      })
    ).resolves.toEqual(expect.objectContaining({ roles: ['Therapist'] }));

    await expect(
      createInvite({
        orgId: 'org_1',
        invitedByUserId: 'admin_user_1',
        email: 'admin@example.com',
        roles: ['OrgAdmin'],
      })
    ).resolves.toEqual(expect.objectContaining({ roles: ['OrgAdmin'] }));

    await expect(
      createInvite({
        orgId: 'org_1',
        invitedByUserId: 'admin_user_1',
        email: 'admin.therapist@example.com',
        roles: ['Therapist', 'OrgAdmin'],
      })
    ).resolves.toEqual(expect.objectContaining({ roles: ['OrgAdmin', 'Therapist'] }));
  });

  it('blocks invites for personal consumer and solo provider contexts', async () => {
    mockedGetOrganizationById.mockResolvedValueOnce(
      makeOrganization({
        kind: 'personal_consumer',
        category: 'individual',
      })
    );

    await expect(
      createInvite({
        orgId: 'org_1',
        invitedByUserId: 'admin_user_1',
        email: 'personal@example.com',
        roles: ['Member'],
      })
    ).rejects.toThrow('INVITES_DISABLED_FOR_CONTEXT');

    mockedGetOrganizationById.mockResolvedValueOnce(
      makeOrganization({
        type: 'solo',
        kind: 'solo_provider',
        category: 'solo',
      })
    );

    await expect(
      createInvite({
        orgId: 'org_1',
        invitedByUserId: 'admin_user_1',
        email: 'solo@example.com',
        roles: ['Therapist'],
      })
    ).rejects.toThrow('INVITES_DISABLED_FOR_CONTEXT');
  });

  it('accepts an invite and creates membership with all invited roles', async () => {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    mockedGetOrganizationById.mockResolvedValue(
      makeOrganization({
        type: 'clinic',
        kind: 'provider_org',
        category: 'clinic',
      })
    );

    mockedFindOrgInviteByTokenHash.mockResolvedValue({
      id: 'invite_1',
      orgId: 'org_1',
      email: 'therapist.admin@example.com',
      roles: ['OrgAdmin', 'Therapist'],
      tokenHash: 'hash_1',
      invitedByUserId: 'admin_user_1',
      status: 'pending',
      expiresAt,
      acceptedAt: null,
      acceptedByUserId: null,
      createdAt: new Date('2026-05-27T00:00:00.000Z'),
      updatedAt: new Date('2026-05-27T00:00:00.000Z'),
    });

    mockedFindUserByEmail.mockResolvedValue(null);
    mockedCreateUser.mockImplementation(async (user) => user);
    mockedFindMembershipByUserAndOrg.mockResolvedValue(null);
    mockedCreateMembership.mockImplementation(async (membership) => membership);
    mockedMarkInviteAccepted.mockResolvedValue(undefined);

    const result = await acceptInvite({
      token: 'raw-token',
      password: 'password123',
      fullName: 'Therapist Admin',
    });

    expect(mockedCreateMembership).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'org_1',
        roles: ['OrgAdmin', 'Therapist'],
      }),
      expect.anything()
    );

    expect(result.activeContext).toEqual(
      expect.objectContaining({
        orgId: 'org_1',
        kind: 'provider_org',
        category: 'clinic',
        roles: ['OrgAdmin', 'Therapist'],
      })
    );
  });

  it('accepts an invite for a logged-in existing account with matching email', async () => {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const existingUser = {
      id: 'existing_user_1',
      email: 'existing.member@example.com',
      passwordHash: 'hashed-password',
      fullName: 'Existing Member',
      isPlatformAdmin: false,
      emailVerifiedAt: new Date('2026-06-01T00:00:00.000Z'),
      createdAt: new Date('2026-05-01T00:00:00.000Z'),
      updatedAt: new Date('2026-05-01T00:00:00.000Z'),
    };

    mockedFindOrgInviteByTokenHash.mockResolvedValue({
      id: 'invite_existing_1',
      orgId: 'org_1',
      email: 'existing.member@example.com',
      roles: ['Member'],
      tokenHash: 'hash_1',
      invitedByUserId: 'admin_user_1',
      status: 'pending',
      expiresAt,
      acceptedAt: null,
      acceptedByUserId: null,
      createdAt: new Date('2026-06-02T00:00:00.000Z'),
      updatedAt: new Date('2026-06-02T00:00:00.000Z'),
    });

    mockedFindUserById.mockResolvedValue(existingUser);
    mockedFindMembershipByUserAndOrg.mockResolvedValue(null);
    mockedCreateMembership.mockImplementation(async (membership) => membership);
    mockedMarkInviteAccepted.mockResolvedValue(undefined);

    const result = await acceptInviteForExistingUser({
      token: 'raw-token',
      userId: 'existing_user_1',
    });

    expect(mockedCreateUser).not.toHaveBeenCalled();
    expect(mockedCreateMembership).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'org_1',
        userId: 'existing_user_1',
        roles: ['Member'],
      }),
      expect.anything()
    );
    expect(mockedMarkInviteAccepted).toHaveBeenCalledWith(
      'invite_existing_1',
      'existing_user_1',
      expect.anything()
    );
    expect(result.acceptanceMode).toBe('existing_account');
    expect(result.activeContext).toEqual(
      expect.objectContaining({
        orgId: 'org_1',
        roles: ['Member'],
      })
    );
    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'invite.accepted',
        metadata: expect.objectContaining({
          acceptanceMode: 'existing_account',
        }),
      }),
      expect.anything()
    );
  });

  it('uses the existing membership roles when accepting an invite for an already joined account', async () => {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    mockedFindOrgInviteByTokenHash.mockResolvedValue({
      id: 'invite_existing_member_1',
      orgId: 'org_1',
      email: 'existing.member@example.com',
      roles: ['OrgAdmin', 'Member'],
      tokenHash: 'hash_existing_member',
      invitedByUserId: 'admin_user_1',
      status: 'pending',
      expiresAt,
      acceptedAt: null,
      acceptedByUserId: null,
      createdAt: new Date('2026-06-02T00:00:00.000Z'),
      updatedAt: new Date('2026-06-02T00:00:00.000Z'),
    });

    mockedFindUserById.mockResolvedValue({
      id: 'existing_user_1',
      email: 'existing.member@example.com',
      passwordHash: 'hashed-password',
      fullName: 'Existing Member',
      isPlatformAdmin: false,
      emailVerifiedAt: new Date('2026-06-01T00:00:00.000Z'),
      createdAt: new Date('2026-05-01T00:00:00.000Z'),
      updatedAt: new Date('2026-05-01T00:00:00.000Z'),
    });

    mockedFindMembershipByUserAndOrg.mockResolvedValue({
      id: 'existing_membership_1',
      orgId: 'org_1',
      userId: 'existing_user_1',
      roles: ['Member'],
      createdAt: new Date('2026-05-01T00:00:00.000Z'),
      updatedAt: new Date('2026-05-01T00:00:00.000Z'),
    });
    mockedMarkInviteAccepted.mockResolvedValue(undefined);

    const result = await acceptInviteForExistingUser({
      token: 'raw-token',
      userId: 'existing_user_1',
    });

    expect(mockedCreateMembership).not.toHaveBeenCalled();
    expect(result.activeContext).toEqual(
      expect.objectContaining({
        membershipId: 'existing_membership_1',
        roles: ['Member'],
      })
    );
  });

  it('rejects existing-account invite acceptance when the logged-in email differs', async () => {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    mockedFindOrgInviteByTokenHash.mockResolvedValue({
      id: 'invite_existing_2',
      orgId: 'org_1',
      email: 'invited@example.com',
      roles: ['Member'],
      tokenHash: 'hash_2',
      invitedByUserId: 'admin_user_1',
      status: 'pending',
      expiresAt,
      acceptedAt: null,
      acceptedByUserId: null,
      createdAt: new Date('2026-06-02T00:00:00.000Z'),
      updatedAt: new Date('2026-06-02T00:00:00.000Z'),
    });

    mockedFindUserById.mockResolvedValue({
      id: 'wrong_user_1',
      email: 'wrong@example.com',
      passwordHash: 'hashed-password',
      fullName: null,
      isPlatformAdmin: false,
      emailVerifiedAt: new Date('2026-06-01T00:00:00.000Z'),
      createdAt: new Date('2026-05-01T00:00:00.000Z'),
      updatedAt: new Date('2026-05-01T00:00:00.000Z'),
    });

    await expect(
      acceptInviteForExistingUser({
        token: 'raw-token',
        userId: 'wrong_user_1',
      })
    ).rejects.toThrow('INVITE_EMAIL_MISMATCH');

    expect(mockedCreateMembership).not.toHaveBeenCalled();
    expect(mockedMarkInviteAccepted).not.toHaveBeenCalled();
  });

  it('lists invites with lifecycle status and pagination', async () => {
    const now = Date.now();

    mockedListOrgInvites.mockResolvedValue({
      total: 3,
      invites: [
        {
          id: 'invite_pending',
          orgId: 'org_1',
          email: 'pending@example.com',
          roles: ['Member'],
          tokenHash: 'hash_pending',
          invitedByUserId: 'admin_user_1',
          status: 'pending',
          expiresAt: new Date(now + 24 * 60 * 60 * 1000),
          acceptedAt: null,
          acceptedByUserId: null,
          createdAt: new Date('2026-05-30T00:00:00.000Z'),
          updatedAt: new Date('2026-05-30T00:00:00.000Z'),
        },
        {
          id: 'invite_expired',
          orgId: 'org_1',
          email: 'expired@example.com',
          roles: ['Member'],
          tokenHash: 'hash_expired',
          invitedByUserId: 'admin_user_1',
          status: 'pending',
          expiresAt: new Date(now - 24 * 60 * 60 * 1000),
          acceptedAt: null,
          acceptedByUserId: null,
          createdAt: new Date('2026-05-29T00:00:00.000Z'),
          updatedAt: new Date('2026-05-29T00:00:00.000Z'),
        },
        {
          id: 'invite_accepted',
          orgId: 'org_1',
          email: 'accepted@example.com',
          roles: ['OrgAdmin', 'Member'],
          tokenHash: 'hash_accepted',
          invitedByUserId: 'admin_user_1',
          status: 'accepted',
          expiresAt: new Date(now + 24 * 60 * 60 * 1000),
          acceptedAt: new Date('2026-05-30T12:00:00.000Z'),
          acceptedByUserId: 'accepted_user_1',
          createdAt: new Date('2026-05-28T00:00:00.000Z'),
          updatedAt: new Date('2026-05-30T12:00:00.000Z'),
        },
      ],
    });

    const result = await getInvitesForOrg({
      orgId: 'org_1',
      page: 1,
      pageSize: 2,
    });

    expect(mockedListOrgInvites).toHaveBeenCalledWith({
      orgId: 'org_1',
      limit: 2,
      offset: 0,
    });

    expect(result.invites.map((invite) => invite.status)).toEqual([
      'pending',
      'expired',
      'accepted',
    ]);
    expect(result.pagination).toEqual({
      page: 1,
      pageSize: 2,
      total: 3,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });
  });

  it('rejects an empty or invalid roles payload', async () => {
    await expect(
      createInvite({
        orgId: 'org_1',
        invitedByUserId: 'admin_user_1',
        email: 'bad@example.com',
        roles: ['InvalidRole'],
      })
    ).rejects.toThrow('INVALID_ROLES');

    expect(mockedCreateOrgInvite).not.toHaveBeenCalled();
  });
});