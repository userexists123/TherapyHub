import crypto, { randomUUID } from 'crypto';
import { getDb } from '../db/knex';
import type { OrgRole } from '../auth/roles';
import { normalizeOrgRoles } from '../auth/roles';
import {
  getOrganizationById,
  type OrganizationCategory,
  type OrganizationKind,
} from '../models/organization.model';
import {
  createOrgInvite,
  findOrgInviteByTokenHash,
  findPendingInviteByOrgAndEmail,
  markInviteAccepted,
  type OrgInvite,
} from '../models/orgInvite.model';
import { findUserByEmail, createUser } from '../models/user.model';
import {
  createMembership,
  findMembershipByUserAndOrg,
} from '../models/membership.model';
import { hashPassword } from '../utils/password';
import type { User } from '../types/user';
import { writeAuditLog } from './auditLog.service';

type InviteableRole = Extract<OrgRole, 'OrgAdmin' | 'Therapist' | 'Member'>;

export type InvitePreview = {
  email: string;
  roles: InviteableRole[];
  orgId: string;
  orgName: string;
  status: 'valid' | 'expired' | 'used' | 'revoked' | 'invalid';
  expiresAt: Date | null;
};

export type AcceptedInviteUser = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  activeContext: {
    orgId: string;
    membershipId: string;
    kind: OrganizationKind;
    category: OrganizationCategory;
    roles: OrgRole[];
  } | null;
};

const INVITE_TTL_DAYS = 7;
const ALLOWED_INVITE_ROLES: InviteableRole[] = ['OrgAdmin', 'Therapist', 'Member'];

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashInviteToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateInviteToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function normalizeInviteableRoles(value: unknown): InviteableRole[] {
  const rawRoles =
    Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];

  const roles = normalizeOrgRoles(rawRoles).filter((role): role is InviteableRole =>
    ALLOWED_INVITE_ROLES.includes(role as InviteableRole)
  );

  if (!roles.length) {
    throw new Error('INVALID_ROLES');
  }

  return roles;
}

function deriveInviteState(invite: OrgInvite | null): InvitePreview['status'] {
  if (!invite) return 'invalid';
  if (invite.status === 'revoked') return 'revoked';
  if (invite.status === 'accepted') return 'used';
  if (invite.expiresAt.getTime() < Date.now()) return 'expired';
  return 'valid';
}

export async function createInvite(input: {
  orgId: string;
  invitedByUserId: string;
  invitedByMembershipId?: string | null;
  email: string;
  roles?: unknown;
  role?: unknown;
}) {
  const normalizedEmail = normalizeEmail(input.email);
  const roles = normalizeInviteableRoles(input.roles ?? input.role);

  const org = await getOrganizationById(input.orgId);
  if (!org) {
    throw new Error('ORG_NOT_FOUND');
  }

  const existing = await findPendingInviteByOrgAndEmail(input.orgId, normalizedEmail);
  if (existing && existing.expiresAt.getTime() >= Date.now()) {
    throw new Error('INVITE_ALREADY_EXISTS');
  }

  const rawToken = generateInviteToken();
  const tokenHash = hashInviteToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

  const invite: OrgInvite = {
    id: randomUUID(),
    orgId: input.orgId,
    email: normalizedEmail,
    roles,
    tokenHash,
    invitedByUserId: input.invitedByUserId,
    status: 'pending',
    expiresAt,
    acceptedAt: null,
    acceptedByUserId: null,
    createdAt: now,
    updatedAt: now,
  };

  await getDb().transaction(async (trx) => {
    await createOrgInvite(invite, trx);

    await writeAuditLog(
      {
        orgId: invite.orgId,
        actor: {
          userId: input.invitedByUserId,
          membershipId: input.invitedByMembershipId ?? null,
        },
        action: 'invite.created',
        targetType: 'OrgInvite',
        targetId: invite.id,
        metadata: {
          email: invite.email,
          roles: invite.roles,
          expiresAt: invite.expiresAt.toISOString(),
        },
      },
      trx
    );
  });

  return {
    inviteId: invite.id,
    email: invite.email,
    roles: invite.roles,
    expiresAt: invite.expiresAt,
    inviteToken: rawToken,
  };
}

export async function getInvitePreviewByToken(token: string): Promise<InvitePreview> {
  const tokenHash = hashInviteToken(token);
  const invite = await findOrgInviteByTokenHash(tokenHash);

  if (!invite) {
    return {
      email: '',
      roles: ['Member'],
      orgId: '',
      orgName: '',
      status: 'invalid',
      expiresAt: null,
    };
  }

  const org = await getOrganizationById(invite.orgId);
  const status = deriveInviteState(invite);

  return {
    email: invite.email,
    roles: invite.roles as InviteableRole[],
    orgId: invite.orgId,
    orgName: org?.name ?? 'Organization',
    status,
    expiresAt: invite.expiresAt,
  };
}

export async function acceptInvite(input: {
  token: string;
  password: string;
  fullName?: string;
}): Promise<AcceptedInviteUser> {
  const tokenHash = hashInviteToken(input.token);
  const invite = await findOrgInviteByTokenHash(tokenHash);

  if (!invite) {
    throw new Error('INVITE_INVALID');
  }

  if (invite.status === 'accepted') {
    throw new Error('INVITE_USED');
  }

  if (invite.status === 'revoked') {
    throw new Error('INVITE_REVOKED');
  }

  if (invite.expiresAt.getTime() < Date.now()) {
    throw new Error('INVITE_EXPIRED');
  }

  const existingUser = await findUserByEmail(invite.email);
  if (existingUser) {
    throw new Error('INVITE_EMAIL_ALREADY_REGISTERED');
  }

  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  const user: User = {
    id: randomUUID(),
    email: invite.email,
    passwordHash,
    fullName: input.fullName?.trim() || null,
    isPlatformAdmin: false,
    createdAt: now,
    updatedAt: now,
  };

  let membershipId: string | null = null;

  await getDb().transaction(async (trx) => {
    await createUser(user, trx);

    const existingMembership = await findMembershipByUserAndOrg(
      user.id,
      invite.orgId,
      trx
    );

    if (!existingMembership) {
      const membership = {
        id: randomUUID(),
        orgId: invite.orgId,
        userId: user.id,
        roles: invite.roles,
        createdAt: now,
        updatedAt: now,
      };

      await createMembership(membership, trx);
      membershipId = membership.id;
    } else {
      membershipId = existingMembership.id;
    }

    await markInviteAccepted(invite.id, user.id, trx);

    await writeAuditLog(
      {
        orgId: invite.orgId,
        actor: {
          userId: user.id,
          membershipId,
        },
        action: 'invite.accepted',
        targetType: 'OrgInvite',
        targetId: invite.id,
        metadata: {
          email: invite.email,
          roles: invite.roles,
          acceptedByUserId: user.id,
        },
      },
      trx
    );
  });

  const org = await getOrganizationById(invite.orgId);

  if (!org || !membershipId) {
    throw new Error('ORG_NOT_FOUND');
  }

  return {
    id: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    activeContext: {
      orgId: invite.orgId,
      membershipId,
      kind: org.kind,
      category: org.category,
      roles: invite.roles,
    },
  };
}