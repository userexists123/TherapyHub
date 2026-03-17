import 'express-session';

declare module 'express-session' {
  interface SessionData {
    user?: {
      id: string;
      email: string;
      isPlatformAdmin: boolean;
      orgId?: string;
      role?: string;
    };

    csrfToken?: string;
    csrfIssuedAt?: number;

    // 🔴 new fields
    createdAt?: number; // absolute timeout tracking
    lastSeenAt?: number; // idle timeout tracking
  }
}
