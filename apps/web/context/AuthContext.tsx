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
  CompleteOnboardingInput,
  ContextsResponse,
  OrgContext,
  OrgRole,
  User,
  UserContext,
} from '@/types/auth';

type LoginInput = {
  email: string;
  password: string;
};

type RegisterInput = {
  email: string;
  password: string;
  fullName?: string;
  orgSetup?:
    | {
        type: 'solo';
      }
    | {
        name: string;
        type: 'clinic' | 'company';
        providerFounderIsTherapist?: boolean;
      };
};

type AuthContextType = {
  user: User | null;
  activeContext: ActiveContext | null;
  orgContext: OrgContext | null;
  contexts: UserContext[];
  contextsLoading: boolean;
  loading: boolean;
  isAuthenticated: boolean;
  onboardingRequired: boolean;
  login: (input: LoginInput) => Promise<AuthResponse>;
  register: (input: RegisterInput) => Promise<AuthResponse>;
  completeOnboarding: (
    input: CompleteOnboardingInput
  ) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  refreshContexts: () => Promise<void>;
  switchContext: (membershipId: string) => Promise<void>;
  clearAuth: () => void;
};

const AuthContext = createContext<AuthContextType | null>(null);

function getPrimaryRole(
  roles: readonly OrgRole[] | null | undefined
): OrgRole | null {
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

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [activeContext, setActiveContext] =
    useState<ActiveContext | null>(null);
  const [orgContext, setOrgContext] =
    useState<OrgContext | null>(null);
  const [contexts, setContexts] = useState<UserContext[]>([]);
  const [contextsLoading, setContextsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [onboardingRequired, setOnboardingRequired] = useState(false);

  const clearAuth = useCallback(() => {
    setUser(null);
    setActiveContext(null);
    setOrgContext(null);
    setContexts([]);
    setOnboardingRequired(false);
    resetCsrfToken();
  }, []);

  const applyAuthResponse = useCallback((data: AuthResponse) => {
    const nextActiveContext = toActiveContext(
      data.activeContext ?? null,
      data.orgContext ?? null
    );

    setUser(data.user);
    setActiveContext(nextActiveContext);

    setOrgContext(
      deriveOrgContext(nextActiveContext, data.orgContext ?? null)
    );

    setOnboardingRequired(Boolean(data.user && !nextActiveContext));

    if (!data.user || !nextActiveContext) {
      setContexts([]);
    }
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
      const data = await apiFetch<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      resetCsrfToken();
      applyAuthResponse(data);

      return data;
    },
    [applyAuthResponse]
  );

  const register = useCallback(
    async ({ email, password, fullName, orgSetup }: RegisterInput) => {
      const data = await apiFetch<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          fullName,
          orgSetup,
        }),
      });

      resetCsrfToken();
      applyAuthResponse(data);

      return data;
    },
    [applyAuthResponse]
  );

  const completeOnboarding = useCallback(
    async (input: CompleteOnboardingInput) => {
      const data = await apiFetch<AuthResponse>(
        '/auth/complete-onboarding',
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      );

      applyAuthResponse(data);

      return data;
    },
    [applyAuthResponse]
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

  const refreshContexts = useCallback(async () => {
    if (!user || !activeContext || onboardingRequired) {
      setContexts([]);
      return;
    }

    setContextsLoading(true);

    try {
      const data = await apiFetch<ContextsResponse>(
        '/auth/contexts',
        {
          method: 'GET',
        }
      );

      setContexts(data.contexts);
    } finally {
      setContextsLoading(false);
    }
  }, [activeContext, onboardingRequired, user]);

  const switchContext = useCallback(
    async (membershipId: string) => {
      const data = await apiFetch<AuthResponse>(
        '/auth/switch-context',
        {
          method: 'POST',
          body: JSON.stringify({ membershipId }),
        }
      );

      const nextActiveContext = toActiveContext(
        data.activeContext ?? null,
        data.orgContext ?? null
      );

      // The server must confirm the exact membership selected by the user.
      // Do not reload if the response contains an unexpected context.
      if (
        !nextActiveContext ||
        nextActiveContext.membershipId !== membershipId
      ) {
        throw new Error(
          'The server did not confirm the selected account context.'
        );
      }

      // Update the frontend immediately using the API response.
      applyAuthResponse(data);

      // Update the dropdown's active marker without a second API request.
      // The full page reload will fetch the latest context list again.
      setContexts((currentContexts) =>
        currentContexts.map((context) => ({
          ...context,
          isActive: context.membershipId === membershipId,
        }))
      );
    },
    [applyAuthResponse]
  );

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
    if (!user || !activeContext || onboardingRequired) {
      setContexts([]);
      return;
    }

    void refreshContexts();
  }, [
    user,
    activeContext,
    activeContext?.membershipId,
    onboardingRequired,
    refreshContexts,
  ]);

  useEffect(() => {
    function handleAuthExpired() {
      clearAuth();

      const currentPath =
        window.location.pathname +
        window.location.search +
        window.location.hash;

      const next = encodeURIComponent(currentPath);

      window.location.replace(
        `/login?reason=session-expired&next=${next}`
      );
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
      contexts,
      contextsLoading,
      loading,
      isAuthenticated: !!user,
      onboardingRequired,
      login,
      register,
      completeOnboarding,
      logout,
      refreshAuth,
      refreshContexts,
      switchContext,
      clearAuth,
    }),
    [
      user,
      activeContext,
      orgContext,
      contexts,
      contextsLoading,
      loading,
      onboardingRequired,
      login,
      register,
      completeOnboarding,
      logout,
      refreshAuth,
      refreshContexts,
      switchContext,
      clearAuth,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);

  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return value;
}