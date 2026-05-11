'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { resetCsrfToken } from '@/lib/csrf';
import type {
  ActiveContext,
  AuthResponse,
  OrgContext,
  OrgRole,
  User,
} from '@/types/auth';

type LoginInput = {
  email: string;
  password: string;
};

type RegisterInput = {
  email: string;
  password: string;
  fullName?: string;
  orgSetup?: {
    name: string;
    type: 'solo' | 'clinic' | 'company';
  };
};

type AuthContextType = {
  user: User | null;
  activeContext: ActiveContext | null;
  /** Temporary compatibility for pages/tests that still read orgContext.role. */
  orgContext: OrgContext | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  clearAuth: () => void;
};

const AuthContext = createContext<AuthContextType | null>(null);

function getPrimaryRole(roles: readonly OrgRole[] | null | undefined): OrgRole | null {
  return roles?.[0] ?? null;
}

function toActiveContext(
  activeContext: ActiveContext | null | undefined,
  orgContext: OrgContext | null | undefined
): ActiveContext | null {
  const source = activeContext ?? orgContext ?? null;

  if (!source) {
    return null;
  }

  return {
    orgId: source.orgId,
    membershipId: source.membershipId,
    kind: source.kind,
    category: source.category,
    roles: source.roles,
  };
}

function deriveOrgContext(
  activeContext: ActiveContext | null,
  responseOrgContext?: OrgContext | null
): OrgContext | null {
  if (!activeContext) {
    return null;
  }

  return {
    ...activeContext,
    role: responseOrgContext?.role ?? getPrimaryRole(activeContext.roles),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [activeContext, setActiveContext] = useState<ActiveContext | null>(null);
  const [orgContext, setOrgContext] = useState<OrgContext | null>(null);
  const [loading, setLoading] = useState(true);

  const clearAuth = useCallback(() => {
    setUser(null);
    setActiveContext(null);
    setOrgContext(null);
    resetCsrfToken();
  }, []);

  const applyAuthResponse = useCallback((data: AuthResponse) => {
    const nextActiveContext = toActiveContext(
      data.activeContext ?? null,
      data.orgContext ?? null
    );

    setUser(data.user);
    setActiveContext(nextActiveContext);
    setOrgContext(deriveOrgContext(nextActiveContext, data.orgContext ?? null));
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiFetch<AuthResponse>('/auth/me', {
        method: 'GET',
        skipAuthExpiredEvent: true,
      });

      applyAuthResponse(data);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearAuth();
        return;
      }

      throw error;
    }
  }, [applyAuthResponse, clearAuth]);

  const login = useCallback(
    async ({ email, password }: LoginInput) => {
      await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      resetCsrfToken();
      await refreshAuth();
    },
    [refreshAuth]
  );

  const register = useCallback(
    async ({ email, password, fullName, orgSetup }: RegisterInput) => {
      await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, fullName, orgSetup }),
      });

      resetCsrfToken();
      await refreshAuth();
    },
    [refreshAuth]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
      });
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      try {
        await refreshAuth();
      } catch (error) {
        console.error('Auth bootstrap failed', error);
        clearAuth();
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void bootstrap();

    return () => {
      mounted = false;
    };
  }, [refreshAuth, clearAuth]);

  useEffect(() => {
    function handleAuthExpired() {
      clearAuth();

      const currentPath =
        window.location.pathname + window.location.search + window.location.hash;
      const next = encodeURIComponent(currentPath);

      window.location.replace(`/login?reason=session-expired&next=${next}`);
    }

    window.addEventListener('auth:expired', handleAuthExpired);

    return () => {
      window.removeEventListener('auth:expired', handleAuthExpired);
    };
  }, [clearAuth]);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      activeContext,
      orgContext,
      loading,
      isAuthenticated: !!user,
      login,
      register,
      logout,
      refreshAuth,
      clearAuth,
    }),
    [
      user,
      activeContext,
      orgContext,
      loading,
      login,
      register,
      logout,
      refreshAuth,
      clearAuth,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }

  return ctx;
}