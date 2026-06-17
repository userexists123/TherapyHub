import crypto, { randomUUID } from 'crypto';
import type { Knex } from 'knex';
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
  findOrgInviteById,
  findOrgInviteByTokenHash,
  findPendingInviteByOrgAndEmail,
  listOrgInvites,
  listOrgInvitesForOrg,
  markInviteAccepted,
  updateOrgInvite,
  type OrgInvite,
  type OrgInviteListItem,
  type OrgInviteStatus,
} from '../models/orgInvite.model';
import { findUserByEmail, findUserById, createUser } from '../models/user.model';
import {
  createMembership,
  findMembershipByUserAndOrg,
} from '../models/membership.model';
import { hashPassword } from '../utils/password';
import type { User } from '../types/user';
import { writeAuditLog } from './auditLog.service';
import { getMailService } from './mail';
import { publishInviteChanged, publishNotification } from '../realtime/publishers';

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

export type AcceptedInviteMode = 'new_account' | 'existing_account';

export type AcceptedInviteUser = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  emailVerifiedAt?: Date | null;
  activeContext: {
    orgId: string;
    membershipId: string;
    kind: OrganizationKind;
    category: OrganizationCategory;
    roles: OrgRole[];
  } | null;
  acceptanceMode?: AcceptedInviteMode;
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
  revokedAt: Date | null;
  revokedByUserId: string | null;
  lastSentAt: Date | null;
  lastSentByUserId: string | null;
  resendCount: number;
  invitedByUserId: string;
  invitedByEmail?: string | null;
  invitedByFullName?: string | null;
  acceptedByEmail?: string | null;
  acceptedByFullName?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type InviteListResult = {
  invites: InviteListItem[];
  total: number;
  page: number;
  pageSize: number;
};

const INVITE_TTL_DAYS = 7;
const INVITE_TTL_MINUTES = INVITE_TTL_DAYS * 24 * 60;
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
  if (invite.status === 'expired' || invite.expiresAt.getTime() < Date.now()) {
    return 'expired';
  }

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

function assertInviteCanBeResent(invite: OrgInvite): void {
  const lifecycleStatus = deriveInviteLifecycleStatus(invite);

  if (lifecycleStatus === 'accepted') {
    throw new Error('INVITE_ALREADY_ACCEPTED');
  }

  if (lifecycleStatus === 'revoked') {
    throw new Error('INVITE_REVOKED');
  }

  if (lifecycleStatus === 'expired') {
    throw new Error('INVITE_EXPIRED');
  }
}

function assertInviteCanBeRevoked(invite: OrgInvite): void {
  const lifecycleStatus = deriveInviteLifecycleStatus(invite);

  if (lifecycleStatus === 'accepted') {
    throw new Error('INVITE_ALREADY_ACCEPTED');
  }

  if (lifecycleStatus === 'revoked') {
    throw new Error('INVITE_REVOKED');
  }

  if (lifecycleStatus === 'expired') {
    throw new Error('INVITE_EXPIRED');
  }
}

function assertInviteAcceptable(invite: OrgInvite | null): asserts invite is OrgInvite {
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

function mapInviteListItem(invite: OrgInvite | OrgInviteListItem): InviteListItem {
  return {
    id: invite.id,
    email: invite.email,
    roles: invite.roles as InviteableRole[],
    status: deriveInviteLifecycleStatus(invite),
    storedStatus: invite.status,
    expiresAt: invite.expiresAt,
    acceptedAt: invite.acceptedAt,
    acceptedByUserId: invite.acceptedByUserId,
    revokedAt: invite.revokedAt ?? null,
    revokedByUserId: invite.revokedByUserId ?? null,
    lastSentAt: invite.lastSentAt ?? null,
    lastSentByUserId: invite.lastSentByUserId ?? null,
    resendCount: invite.resendCount ?? 0,
    invitedByUserId: invite.invitedByUserId,
    invitedByEmail: 'invitedByEmail' in invite ? invite.invitedByEmail : null,
    invitedByFullName: 'invitedByFullName' in invite ? invite.invitedByFullName : null,
    acceptedByEmail: 'acceptedByEmail' in invite ? invite.acceptedByEmail : null,
    acceptedByFullName: 'acceptedByFullName' in invite ? invite.acceptedByFullName : null,
    createdAt: invite.createdAt,
    updatedAt: invite.updatedAt,
  };
}

function getInviteUrl(token: string): string | null {
  const baseUrl = process.env.WEB_ORIGIN || process.env.APP_BASE_URL;

  if (!baseUrl) {
    return null;
  }

  return `${baseUrl}/invite/${token}`;
}

async function auditInviteEmail(input: {
  orgId: string;
  actorUserId: string | null;
  actorMembershipId: string | null;
  inviteId: string;
  email: string;
  action: 'invite.email_sent' | 'invite.email_failed';
  provider?: string;
  messageId?: string;
  reason?: string;
}) {
  await writeAuditLog({
    orgId: input.orgId,
    actor: {
      userId: input.actorUserId,
      membershipId: input.actorMembershipId,
    },
    action: input.action,
    targetType: 'OrgInvite',
    targetId: input.inviteId,
    metadata: {
      email: input.email,
      provider: input.provider ?? null,
      messageId: input.messageId ?? null,
      reason: input.reason ?? null,
    },
  });
}

async function sendInviteEmailAndAudit(input: {
  invite: OrgInvite;
  inviteToken: string;
  orgName: string;
  actorUserId: string | null;
  actorMembershipId: string | null;
}): Promise<boolean> {
  const inviteUrl = getInviteUrl(input.inviteToken);

  if (!inviteUrl) {
    await auditInviteEmail({
      orgId: input.invite.orgId,
      actorUserId: input.actorUserId,
      actorMembershipId: input.actorMembershipId,
      inviteId: input.invite.id,
      email: input.invite.email,
      action: 'invite.email_failed',
      reason: 'WEB_ORIGIN_OR_APP_BASE_URL_MISSING',
    });

    return false;
  }

  try {
    const result = await getMailService().sendInviteEmail({
      to: {
        email: input.invite.email,
      },
      url: inviteUrl,
      orgName: input.orgName,
      expiresInMinutes: INVITE_TTL_MINUTES,
      metadata: {
        orgId: input.invite.orgId,
        inviteId: input.invite.id,
        roles: input.invite.roles.join(','),
      },
    });

    await auditInviteEmail({
      orgId: input.invite.orgId,
      actorUserId: input.actorUserId,
      actorMembershipId: input.actorMembershipId,
      inviteId: input.invite.id,
      email: input.invite.email,
      action: 'invite.email_sent',
      provider: result.provider,
      messageId: result.messageId,
    });

    return true;
  } catch (err) {
    await auditInviteEmail({
      orgId: input.invite.orgId,
      actorUserId: input.actorUserId,
      actorMembershipId: input.actorMembershipId,
      inviteId: input.invite.id,
      email: input.invite.email,
      action: 'invite.email_failed',
      reason: err instanceof Error ? err.message : 'UNKNOWN_MAIL_ERROR',
    });

    return false;
  }
}

async function createInviteMembershipIfMissing(input: {
  invite: OrgInvite;
  userId: string;
  now: Date;
  trx: Knex.Transaction;
}): Promise<{ membershipId: string; roles: OrgRole[] }> {
  const existingMembership = await findMembershipByUserAndOrg(
    input.userId,
    input.invite.orgId,
    input.trx
  );

  if (existingMembership) {
    return {
      membershipId: existingMembership.id,
      roles: existingMembership.roles,
    };
  }

  const membership = {
    id: randomUUID(),
    orgId: input.invite.orgId,
    userId: input.userId,
    roles: input.invite.roles,
    createdAt: input.now,
    updatedAt: input.now,
  };

  await createMembership(membership, input.trx);

  return {
    membershipId: membership.id,
    roles: membership.roles,
  };
}

async function buildAcceptedInviteUser(input: {
  user: Pick<User, 'id' | 'email' | 'isPlatformAdmin' | 'emailVerifiedAt'>;
  invite: OrgInvite;
  membershipId: string;
  roles: OrgRole[];
  acceptanceMode: AcceptedInviteMode;
}): Promise<AcceptedInviteUser> {
  const org = await getOrganizationById(input.invite.orgId);

  if (!org) {
    throw new Error('ORG_NOT_FOUND');
  }

  return {
    id: input.user.id,
    email: input.user.email,
    isPlatformAdmin: input.user.isPlatformAdmin,
    emailVerifiedAt: input.user.emailVerifiedAt ?? null,
    activeContext: {
      orgId: input.invite.orgId,
      membershipId: input.membershipId,
      kind: org.kind,
      category: org.category,
      roles: input.roles,
    },
    acceptanceMode: input.acceptanceMode,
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
    revokedAt: null,
    revokedByUserId: null,
    lastSentAt: now,
    lastSentByUserId: input.invitedByUserId,
    resendCount: 0,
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

  const emailSent = await sendInviteEmailAndAudit({
    invite,
    inviteToken: rawToken,
    orgName: org.name,
    actorUserId: input.invitedByUserId,
    actorMembershipId: input.invitedByMembershipId ?? null,
  });

  publishInviteChanged({
    orgId: invite.orgId,
    inviteId: invite.id,
    email: invite.email,
    status: deriveInviteLifecycleStatus(invite),
    roles: invite.roles,
    actor: {
      userId: input.invitedByUserId,
      membershipId: input.invitedByMembershipId ?? null,
      orgId: input.orgId,
    },
  });

  publishNotification({
    orgId: invite.orgId,
    title: 'Invite created',
    message: `Invite sent to ${invite.email}.`,
    tone: emailSent ? 'success' : 'warning',
    href: '/invites',
    actor: {
      userId: input.invitedByUserId,
      membershipId: input.invitedByMembershipId ?? null,
      orgId: input.orgId,
    },
  });

  return {
    inviteId: invite.id,
    email: invite.email,
    roles: invite.roles,
    status: deriveInviteLifecycleStatus(invite),
    expiresAt: invite.expiresAt,
    createdAt: invite.createdAt,
    inviteToken: rawToken,
    emailSent,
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

export async function listInvites(input: {
  orgId: string;
  filters?: {
    status?: OrgInviteStatus | 'expired';
    page?: number;
    pageSize?: number;
  };
}): Promise<InviteListResult> {
  const org = await getOrganizationById(input.orgId);
  if (!org) {
    throw new Error('ORG_NOT_FOUND');
  }

  if (!getAllowedInviteRoleSets(org.kind).length) {
    throw new Error('INVITES_DISABLED_FOR_CONTEXT');
  }

  const pagination = clampPagination({
    page: input.filters?.page,
    pageSize: input.filters?.pageSize,
  });

  const result = await listOrgInvitesForOrg(input.orgId, {
    status: input.filters?.status,
    page: pagination.page,
    pageSize: pagination.pageSize,
  });

  return {
    invites: result.invites.map(mapInviteListItem),
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
  };
}

export async function getInvitesForOrg(input: {
  orgId: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  invites: InviteListItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}> {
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

export async function resendInvite(input: {
  orgId: string;
  inviteId: string;
  actorUserId: string;
  actorMembershipId?: string | null;
}) {
  const org = await getOrganizationById(input.orgId);
  if (!org) {
    throw new Error('ORG_NOT_FOUND');
  }

  if (!getAllowedInviteRoleSets(org.kind).length) {
    throw new Error('INVITES_DISABLED_FOR_CONTEXT');
  }

  const invite = await findOrgInviteById(input.inviteId);
  if (!invite || invite.orgId !== input.orgId) {
    throw new Error('INVITE_NOT_FOUND');
  }

  assertInviteCanBeResent(invite);

  const rawToken = generateInviteToken();
  const tokenHash = hashInviteToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

  const resendCount = (invite.resendCount ?? 0) + 1;

  await getDb().transaction(async (trx) => {
    await updateOrgInvite(
      invite.id,
      {
        tokenHash,
        expiresAt,
        status: 'pending',
        lastSentAt: now,
        lastSentByUserId: input.actorUserId,
        resendCount,
      },
      trx
    );

    await writeAuditLog(
      {
        orgId: invite.orgId,
        actor: {
          userId: input.actorUserId,
          membershipId: input.actorMembershipId ?? null,
        },
        action: 'invite.resent',
        targetType: 'OrgInvite',
        targetId: invite.id,
        metadata: {
          email: invite.email,
          roles: invite.roles,
          previousExpiresAt: invite.expiresAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          resendCount,
        },
      },
      trx
    );
  });

  const updatedInvite: OrgInvite = {
    ...invite,
    tokenHash,
    expiresAt,
    status: 'pending',
    lastSentAt: now,
    lastSentByUserId: input.actorUserId,
    resendCount,
    updatedAt: now,
  };

  const emailSent = await sendInviteEmailAndAudit({
    invite: updatedInvite,
    inviteToken: rawToken,
    orgName: org.name,
    actorUserId: input.actorUserId,
    actorMembershipId: input.actorMembershipId ?? null,
  });

  publishInviteChanged({
    orgId: updatedInvite.orgId,
    inviteId: updatedInvite.id,
    email: updatedInvite.email,
    status: deriveInviteLifecycleStatus(updatedInvite),
    roles: updatedInvite.roles,
    actor: {
      userId: input.actorUserId,
      membershipId: input.actorMembershipId ?? null,
      orgId: input.orgId,
    },
  });

  publishNotification({
    orgId: updatedInvite.orgId,
    title: 'Invite resent',
    message: `Invite resent to ${updatedInvite.email}.`,
    tone: emailSent ? 'success' : 'warning',
    href: '/invites',
    actor: {
      userId: input.actorUserId,
      membershipId: input.actorMembershipId ?? null,
      orgId: input.orgId,
    },
  });

  return {
    inviteId: updatedInvite.id,
    email: updatedInvite.email,
    roles: updatedInvite.roles,
    status: deriveInviteLifecycleStatus(updatedInvite),
    expiresAt: updatedInvite.expiresAt,
    inviteToken: rawToken,
    emailSent,
  };
}

export async function revokeInvite(input: {
  orgId: string;
  inviteId: string;
  actorUserId: string;
  actorMembershipId?: string | null;
  reason?: string | null;
}) {
  const org = await getOrganizationById(input.orgId);
  if (!org) {
    throw new Error('ORG_NOT_FOUND');
  }

  if (!getAllowedInviteRoleSets(org.kind).length) {
    throw new Error('INVITES_DISABLED_FOR_CONTEXT');
  }

  const invite = await findOrgInviteById(input.inviteId);
  if (!invite || invite.orgId !== input.orgId) {
    throw new Error('INVITE_NOT_FOUND');
  }

  assertInviteCanBeRevoked(invite);

  const now = new Date();

  await getDb().transaction(async (trx) => {
    await updateOrgInvite(
      invite.id,
      {
        status: 'revoked',
        revokedAt: now,
        revokedByUserId: input.actorUserId,
      },
      trx
    );

    await writeAuditLog(
      {
        orgId: invite.orgId,
        actor: {
          userId: input.actorUserId,
          membershipId: input.actorMembershipId ?? null,
        },
        action: 'invite.revoked',
        targetType: 'OrgInvite',
        targetId: invite.id,
        metadata: {
          email: invite.email,
          roles: invite.roles,
          reason: input.reason?.trim() || null,
        },
      },
      trx
    );
  });

  const revokedInvite: OrgInvite = {
    ...invite,
    status: 'revoked',
    revokedAt: now,
    revokedByUserId: input.actorUserId,
    updatedAt: now,
  };

  publishInviteChanged({
    orgId: revokedInvite.orgId,
    inviteId: revokedInvite.id,
    email: revokedInvite.email,
    status: deriveInviteLifecycleStatus(revokedInvite),
    roles: revokedInvite.roles,
    actor: {
      userId: input.actorUserId,
      membershipId: input.actorMembershipId ?? null,
      orgId: input.orgId,
    },
  });

  publishNotification({
    orgId: revokedInvite.orgId,
    title: 'Invite revoked',
    message: `Invite for ${revokedInvite.email} was revoked.`,
    tone: 'warning',
    href: '/invites',
    actor: {
      userId: input.actorUserId,
      membershipId: input.actorMembershipId ?? null,
      orgId: input.orgId,
    },
  });

  return {
    inviteId: revokedInvite.id,
    email: revokedInvite.email,
    roles: revokedInvite.roles,
    status: deriveInviteLifecycleStatus(revokedInvite),
    expiresAt: revokedInvite.expiresAt,
  };
}

export async function acceptInvite(input: {
  token: string;
  password: string;
  fullName?: string;
}): Promise<AcceptedInviteUser> {
  const tokenHash = hashInviteToken(input.token);
  const invite = await findOrgInviteByTokenHash(tokenHash);

  assertInviteAcceptable(invite);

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
    emailVerifiedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  const acceptedMembership = await getDb().transaction(async (trx) => {
    await createUser(user, trx);

    const membership = await createInviteMembershipIfMissing({
      invite,
      userId: user.id,
      now,
      trx,
    });

    await markInviteAccepted(invite.id, user.id, trx);

    await writeAuditLog(
      {
        orgId: invite.orgId,
        actor: {
          userId: user.id,
          membershipId: membership.membershipId,
        },
        action: 'invite.accepted',
        targetType: 'OrgInvite',
        targetId: invite.id,
        metadata: {
          email: invite.email,
          roles: invite.roles,
          acceptedByUserId: user.id,
          acceptanceMode: 'new_account',
        },
      },
      trx
    );

    return membership;
  });

  publishInviteChanged({
    orgId: invite.orgId,
    inviteId: invite.id,
    email: invite.email,
    status: 'accepted',
    roles: invite.roles,
    actor: {
      userId: user.id,
      membershipId: acceptedMembership.membershipId,
      orgId: invite.orgId,
    },
  });

  publishNotification({
    orgId: invite.orgId,
    userId: user.id,
    title: 'Invite accepted',
    message: `${user.email} joined the organization.`,
    tone: 'success',
    href: '/dashboard',
    actor: {
      userId: user.id,
      membershipId: acceptedMembership.membershipId,
      orgId: invite.orgId,
    },
  });

  return buildAcceptedInviteUser({
    user,
    invite,
    membershipId: acceptedMembership.membershipId,
    roles: acceptedMembership.roles,
    acceptanceMode: 'new_account',
  });
}

export async function acceptInviteForExistingUser(input: {
  token: string;
  userId: string;
}): Promise<AcceptedInviteUser> {
  const tokenHash = hashInviteToken(input.token);
  const invite = await findOrgInviteByTokenHash(tokenHash);

  assertInviteAcceptable(invite);

  const user = await findUserById(input.userId);
  if (!user) {
    throw new Error('AUTHENTICATED_USER_NOT_FOUND');
  }

  if (normalizeEmail(user.email) !== invite.email) {
    throw new Error('INVITE_EMAIL_MISMATCH');
  }

  const now = new Date();

  const acceptedMembership = await getDb().transaction(async (trx) => {
    const membership = await createInviteMembershipIfMissing({
      invite,
      userId: user.id,
      now,
      trx,
    });

    await markInviteAccepted(invite.id, user.id, trx);

    await writeAuditLog(
      {
        orgId: invite.orgId,
        actor: {
          userId: user.id,
          membershipId: membership.membershipId,
        },
        action: 'invite.accepted',
        targetType: 'OrgInvite',
        targetId: invite.id,
        metadata: {
          email: invite.email,
          roles: invite.roles,
          acceptedByUserId: user.id,
          acceptanceMode: 'existing_account',
        },
      },
      trx
    );

    return membership;
  });

  publishInviteChanged({
    orgId: invite.orgId,
    inviteId: invite.id,
    email: invite.email,
    status: 'accepted',
    roles: invite.roles,
    actor: {
      userId: user.id,
      membershipId: acceptedMembership.membershipId,
      orgId: invite.orgId,
    },
  });

  publishNotification({
    orgId: invite.orgId,
    userId: user.id,
    title: 'Invite accepted',
    message: `${user.email} joined the organization.`,
    tone: 'success',
    href: '/dashboard',
    actor: {
      userId: user.id,
      membershipId: acceptedMembership.membershipId,
      orgId: invite.orgId,
    },
  });

  return buildAcceptedInviteUser({
    user,
    invite,
    membershipId: acceptedMembership.membershipId,
    roles: acceptedMembership.roles,
    acceptanceMode: 'existing_account',
  });
}