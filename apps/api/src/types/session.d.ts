import 'express-session';
import type { OrgRole } from '../auth/roles';
import type {
  OrganizationCategory,
  OrganizationKind,
} from '../models/organization.model';

declare module 'express-session' {
  interface SessionData {
    user?: {
      id: string;
      email: string;
      isPlatformAdmin: boolean;
      emailVerifiedAt?: string | null;
    };

    activeContext?: {
      orgId: string;
      membershipId: string;
      kind: OrganizationKind;
      category: OrganizationCategory;
      roles: OrgRole[];
    } | null;

    csrfToken?: string;
    csrfIssuedAt?: number;

    googleOAuth?: {
      state: string;
      createdAt: number;
      returnTo: string;
      intent: 'login' | 'signup';
    };

    createdAt?: number;
    lastSeenAt?: number;
  }
}