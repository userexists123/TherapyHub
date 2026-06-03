export type InvitePreviewStatus =
  | 'valid'
  | 'expired'
  | 'used'
  | 'revoked'
  | 'invalid';

export type InviteRole = 'OrgAdmin' | 'Therapist' | 'Member';

export type InviteLifecycleStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

export type InvitePreview = {
  email: string;
  roles: InviteRole[];
  orgId: string;
  orgName: string;
  status: InvitePreviewStatus;
  expiresAt: string | null;
};

export type InvitePreviewResponse = {
  ok: boolean;
  invite: InvitePreview;
};

export type InviteListItem = {
  id: string;
  email: string;
  roles: InviteRole[];
  status: InviteLifecycleStatus;
  storedStatus: InviteLifecycleStatus;
  expiresAt: string;
  acceptedAt: string | null;
  acceptedByUserId: string | null;
  revokedAt: string | null;
  revokedByUserId: string | null;
  lastSentAt: string | null;
  lastSentByUserId: string | null;
  resendCount: number;
  invitedByUserId: string;
  invitedByEmail?: string | null;
  invitedByFullName?: string | null;
  acceptedByEmail?: string | null;
  acceptedByFullName?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InvitePagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type InviteMutationResponse = {
  ok: boolean;
  invite: {
    id: string;
    email: string;
    roles: InviteRole[];
    status: InviteLifecycleStatus;
    expiresAt: string;
    inviteUrl?: string;
    emailSent?: boolean;
  };
};

export type CreateInviteResponse = InviteMutationResponse;
export type ResendInviteResponse = InviteMutationResponse;
export type RevokeInviteResponse = InviteMutationResponse;

export type InviteListResponse = {
  ok: boolean;
  invites: InviteListItem[];
  pagination: InvitePagination;
};