export type InvitePreviewStatus =
  | 'valid'
  | 'expired'
  | 'used'
  | 'revoked'
  | 'invalid';

export type InviteRole = 'OrgAdmin' | 'Therapist' | 'Member';

export type InviteLifecycleStatus =
  | 'pending'
  | 'accepted'
  | 'expired'
  | 'revoked';

export type InvitePreview = {
  email: string;
  roles: InviteRole[];
  orgId: string;
  orgName: string;
  status: InvitePreviewStatus;
  expiresAt: string | null;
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
  invitedByUserId: string;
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

export type InviteListResponse = {
  ok: boolean;
  invites: InviteListItem[];
  pagination: InvitePagination;
};

export type CreateInviteResponse = {
  ok: boolean;
  invite: {
    id: string;
    email: string;
    roles: InviteRole[];
    status: InviteLifecycleStatus;
    expiresAt: string;
    createdAt: string;
    inviteUrl: string;
  };
};

export type InvitePreviewResponse = {
  ok: boolean;
  invite: InvitePreview;
};