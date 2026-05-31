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
  listOrgInvites,
  markInviteAccepted,
  type OrgInvite,
  type OrgInviteStatus,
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

export type InviteLifecycleStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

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

export type InviteListItem = {
  id: string;
  email: string;
  roles: InviteableRole[];
  status: InviteLifecycleStatus;
  storedStatus: OrgInviteStatus;
  expiresAt: Date;
  acceptedAt: Date | null;
  acceptedByUserId: string | null;
  invitedByUserId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type InviteListResult = {
  invites: InviteListItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};

const INVITE_TTL_DAYS = 7;
const MIN_PAGE = 1;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

const ALLOWED_INVITE_ROLES: InviteableRole[] = ['OrgAdmin', 'Therapist', 'Member'];

const CONSUMER_ORG_INVITE_ROLE_SETS: readonly InviteableRole[][] = [
  ['Member'],
  ['OrgAdmin', 'Member'],
];

const PROVIDER_ORG_INVITE_ROLE_SETS: readonly InviteableRole[][] = [
  ['Therapist'],
  ['OrgAdmin'],
  ['OrgAdmin', 'Therapist'],
];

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

function sameRoleSet(
  incomingRoles: readonly InviteableRole[],
  allowedRoles: readonly InviteableRole[]
) {
  return (
    incomingRoles.length === allowedRoles.length &&
    allowedRoles.every((role) => incomingRoles.includes(role))
  );
}

function getAllowedInviteRoleSets(kind: OrganizationKind): readonly InviteableRole[][] {
  if (kind === 'consumer_org') {
    return CONSUMER_ORG_INVITE_ROLE_SETS;
  }

  if (kind === 'provider_org') {
    return PROVIDER_ORG_INVITE_ROLE_SETS;
  }

  return [];
}

function normalizeRolesForContext(
  kind: OrganizationKind,
  value: unknown
): InviteableRole[] {
  const roles = normalizeInviteableRoles(value);
  const allowedRoleSets = getAllowedInviteRoleSets(kind);

  if (!allowedRoleSets.length) {
    throw new Error('INVITES_DISABLED_FOR_CONTEXT');
  }

  const matchingRoleSet = allowedRoleSets.find((allowedRoles) =>
    sameRoleSet(roles, allowedRoles)
  );

  if (!matchingRoleSet) {
    throw new Error('INVALID_INVITE_ROLE_COMBINATION');
  }

  return [...matchingRoleSet];
}

function deriveInviteState(invite: OrgInvite | null): InvitePreview['status'] {
  if (!invite) return 'invalid';
  if (invite.status === 'revoked') return 'revoked';
  if (invite.status === 'accepted') return 'used';
  if (invite.status === 'expired' || invite.expiresAt.getTime() < Date.now()) return 'expired';
  return 'valid';
}

function deriveInviteLifecycleStatus(invite: OrgInvite): InviteLifecycleStatus {
  if (invite.status === 'accepted') return 'accepted';
  if (invite.status === 'revoked') return 'revoked';
  if (invite.status === 'expired' || invite.expiresAt.getTime() < Date.now()) {
    return 'expired';
  }

  return 'pending';
}

function clampPagination(input?: {
  page?: number;
  pageSize?: number;
}) {
  const page = Number.isFinite(input?.page)
    ? Math.max(Math.floor(input?.page ?? MIN_PAGE), MIN_PAGE)
    : MIN_PAGE;

  const pageSize = Number.isFinite(input?.pageSize)
    ? Math.min(
        Math.max(Math.floor(input?.pageSize ?? DEFAULT_PAGE_SIZE), 1),
        MAX_PAGE_SIZE
      )
    : DEFAULT_PAGE_SIZE;

  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
  };
}

function mapInviteListItem(invite: OrgInvite): InviteListItem {
  return {
    id: invite.id,
    email: invite.email,
    roles: invite.roles as InviteableRole[],
    status: deriveInviteLifecycleStatus(invite),
    storedStatus: invite.status,
    expiresAt: invite.expiresAt,
    acceptedAt: invite.acceptedAt,
    acceptedByUserId: invite.acceptedByUserId,
    invitedByUserId: invite.invitedByUserId,
    createdAt: invite.createdAt,
    updatedAt: invite.updatedAt,
  };
}

export function getInviteRoleRulesForContext(kind: OrganizationKind) {
  return getAllowedInviteRoleSets(kind).map((roles) => [...roles]);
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

  const org = await getOrganizationById(input.orgId);
  if (!org) {
    throw new Error('ORG_NOT_FOUND');
  }

  const roles = normalizeRolesForContext(org.kind, input.roles ?? input.role);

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
    status: deriveInviteLifecycleStatus(invite),
    expiresAt: invite.expiresAt,
    createdAt: invite.createdAt,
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

export async function getInvitesForOrg(input: {
  orgId: string;
  page?: number;
  pageSize?: number;
}): Promise<InviteListResult> {
  const org = await getOrganizationById(input.orgId);
  if (!org) {
    throw new Error('ORG_NOT_FOUND');
  }

  if (!getAllowedInviteRoleSets(org.kind).length) {
    throw new Error('INVITES_DISABLED_FOR_CONTEXT');
  }

  const pagination = clampPagination({
    page: input.page,
    pageSize: input.pageSize,
  });

  const result = await listOrgInvites({
    orgId: input.orgId,
    limit: pagination.pageSize,
    offset: pagination.offset,
  });

  const totalPages = Math.ceil(result.total / pagination.pageSize);

  return {
    invites: result.invites.map(mapInviteListItem),
    pagination: {
      page: pagination.page,
      pageSize: pagination.pageSize,
      total: result.total,
      totalPages,
      hasNextPage: pagination.page < totalPages,
      hasPreviousPage: pagination.page > 1,
    },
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

  if (invite.status === 'expired' || invite.expiresAt.getTime() < Date.now()) {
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