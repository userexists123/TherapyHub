export type InvitePreviewStatus =
  | 'valid'
  | 'expired'
  | 'used'
  | 'revoked'
  | 'invalid';

export type InviteRole = 'OrgAdmin' | 'Therapist' | 'Member';

export type InvitePreview = {
  email: string;
  role: InviteRole;
  orgId: string;
  orgName: string;
  status: InvitePreviewStatus;
  expiresAt: string | null;
};

export type InvitePreviewResponse = {
  ok: boolean;
  invite: InvitePreview;
};

export type CreateInviteResponse = {
  ok: boolean;
  invite: {
    id: string;
    email: string;
    role: InviteRole;
    expiresAt: string;
    inviteUrl: string;
  };
};