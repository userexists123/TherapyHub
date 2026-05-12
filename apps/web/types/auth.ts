export type Role = 'OrgAdmin' | 'Therapist' | 'Member' | 'PlatformAdmin';

export type OrgRole = Exclude<Role, 'PlatformAdmin'>;

export type OrganizationKind =
  | 'personal_consumer'
  | 'consumer_org'
  | 'provider_org'
  | 'solo_provider';

export type OrganizationCategory =
  | 'company'
  | 'school'
  | 'college'
  | 'clinic'
  | 'group_practice'
  | 'solo'
  | 'individual'
  | 'other';

export type User = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
};

export type ActiveContext = {
  orgId: string;
  membershipId: string;
  kind: OrganizationKind;
  category: OrganizationCategory;
  roles: OrgRole[];
};

export type OrgContext = ActiveContext & {
  /** Temporary compatibility for pages that still read a single active role. */
  role: OrgRole | null;
};

export type UserContext = ActiveContext & {
  orgName: string;
  orgSlug: string;
  isInternal: boolean;
  membershipCreatedAt: string;
  isActive: boolean;
};

export type ContextsResponse = {
  ok: boolean;
  contexts: UserContext[];
};

export type AuthResponse = {
  ok: boolean;
  user: User | null;
  activeContext?: ActiveContext | null;
  orgContext?: OrgContext | null;
};

export type ApiErrorPayload = {
  ok?: false;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
  code?: string;
  message?: string;
  details?: unknown;
};

export type NormalizedApiError = {
  status: number;
  code?: string;
  message: string;
  details?: unknown;
};