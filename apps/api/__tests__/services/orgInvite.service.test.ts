import type { Knex } from 'knex';
import { createInvite, acceptInvite } from '../../src/services/orgInvite.service';
import {
  createOrgInvite,
  findOrgInviteByTokenHash,
  findPendingInviteByOrgAndEmail,
  markInviteAccepted,
} from '../../src/models/orgInvite.model';
import { getOrganizationById } from '../../src/models/organization.model';
import { createUser, findUserByEmail } from '../../src/models/user.model';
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
  markInviteAccepted: jest.fn(),
}));

jest.mock('../../src/models/user.model', () => ({
  createUser: jest.fn(),
  findUserByEmail: jest.fn(),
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
const mockedMarkInviteAccepted = jest.mocked(markInviteAccepted);
const mockedGetOrganizationById = jest.mocked(getOrganizationById);
const mockedCreateUser = jest.mocked(createUser);
const mockedFindUserByEmail = jest.mocked(findUserByEmail);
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

describe('orgInvite.service roles array support', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockedGetOrganizationById.mockResolvedValue({
      id: 'org_1',
      name: 'Acme Care',
      slug: 'acme-care',
      type: 'company',
      kind: 'consumer_org',
      category: 'company',
      isInternal: false,
      createdAt: new Date('2026-05-01T00:00:00.000Z'),
      updatedAt: new Date('2026-05-01T00:00:00.000Z'),
    });

    mockedFindPendingInviteByOrgAndEmail.mockResolvedValue(null);
    mockedCreateOrgInvite.mockImplementation(async (invite) => invite);
    mockedWriteAuditLog.mockResolvedValue(makeAuditLogEntry());
  });

  it('creates an invite with a normalized roles array and writes the roles to the audit log', async () => {
    const result = await createInvite({
      orgId: 'org_1',
      invitedByUserId: 'admin_user_1',
      invitedByMembershipId: 'admin_membership_1',
      email: ' New.Admin@Example.com ',
      roles: ['OrgAdmin', 'Member', 'Member'],
    });

    expect(result.email).toBe('new.admin@example.com');
    expect(result.roles).toEqual(['OrgAdmin', 'Member']);

    expect(mockedCreateOrgInvite).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'new.admin@example.com',
        roles: ['OrgAdmin', 'Member'],
        status: 'pending',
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

  it('accepts an invite and creates membership with all invited roles', async () => {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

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
        kind: 'consumer_org',
        category: 'company',
        roles: ['OrgAdmin', 'Therapist'],
      })
    );

    expect(mockedWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'invite.accepted',
        metadata: expect.objectContaining({
          roles: ['OrgAdmin', 'Therapist'],
        }),
      }),
      expect.anything()
    );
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