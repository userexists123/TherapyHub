export type Role = 'OrgAdmin' | 'Therapist' | 'Member' | 'PlatformAdmin';

export type User = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
};

export type OrgContext = {
  orgId: string | null;
  role: Role | null;
  membershipId: string | null;
};

export type AuthResponse = {
  ok: boolean;
  user: User | null;
  orgContext: OrgContext | null;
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