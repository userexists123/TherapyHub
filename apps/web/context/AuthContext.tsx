// apps/web/context/AuthContext.tsx
'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, ApiError } from '@/lib/api';
import { resetCsrfToken } from '@/lib/csrf';
import type { AuthResponse, OrgContext, User } from '@/types/auth';

type LoginInput = {
  email: string;
  password: string;
};

type RegisterInput = {
  email: string;
  password: string;
  fullName?: string;
};

type AuthContextType = {
  user: User | null;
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [orgContext, setOrgContext] = useState<OrgContext | null>(null);
  const [loading, setLoading] = useState(true);

  const clearAuth = useCallback(() => {
    setUser(null);
    setOrgContext(null);
    resetCsrfToken();
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiFetch<AuthResponse>('/auth/me', {
        method: 'GET',
        skipAuthExpiredEvent: true,
      });

      setUser(data.user);
      setOrgContext(data.orgContext ?? null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearAuth();
        return;
      }

      throw error;
    }
  }, [clearAuth]);

  const login = useCallback(
    async ({ email, password }: LoginInput) => {
      await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      await refreshAuth();
      router.replace('/dashboard');
      router.refresh();
    },
    [refreshAuth, router]
  );

  const register = useCallback(
    async ({ email, password, fullName }: RegisterInput) => {
      await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, fullName }),
      });

      await refreshAuth();
      router.replace('/dashboard');
      router.refresh();
    },
    [refreshAuth, router]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
      });
    } finally {
      clearAuth();
      router.replace('/login?reason=logged-out');
      router.refresh();
    }
  }, [clearAuth, router]);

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
      router.replace('/login?reason=session-expired');
      router.refresh();
    }

    window.addEventListener('auth:expired', handleAuthExpired);
    return () => {
      window.removeEventListener('auth:expired', handleAuthExpired);
    };
  }, [clearAuth, router]);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      orgContext,
      loading,
      isAuthenticated: !!user,
      login,
      register,
      logout,
      refreshAuth,
      clearAuth,
    }),
    [user, orgContext, loading, login, register, logout, refreshAuth, clearAuth]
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