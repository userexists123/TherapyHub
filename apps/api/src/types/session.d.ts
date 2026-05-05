import 'express-session';
import type { OrgRole } from '../auth/roles';

declare module 'express-session' {
  interface SessionData {
    user?: {
      id: string;
      email: string;
      isPlatformAdmin: boolean;
      orgId: string | null;
      roles: OrgRole[];
      role: OrgRole | null;
      membershipId: string | null;
    };

    csrfToken?: string;
    csrfIssuedAt?: number;

    createdAt?: number;
    lastSeenAt?: number;
  }
}