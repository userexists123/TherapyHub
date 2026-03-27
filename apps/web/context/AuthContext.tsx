'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { resetCsrfToken } from '@/lib/csrf';
import type { AuthResponse, OrgContext, User } from '@/types/auth';

type AuthContextType = {
  user: User | null;
  orgContext: OrgContext | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [orgContext, setOrgContext] = useState<OrgContext | null>(null);
  const [loading, setLoading] = useState(true);

  async function refreshAuth() {
    try {
      const data = await apiFetch<AuthResponse>('/auth/me');
      setUser(data.user);
      setOrgContext(data.orgContext);
    } catch {
      setUser(null);
      setOrgContext(null);
    }
  }

  useEffect(() => {
    async function bootstrap() {
      try {
        await refreshAuth();
      } finally {
        setLoading(false);
      }
    }

    void bootstrap();
  }, []);

  async function login(email: string, password: string) {
    const data = await apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    resetCsrfToken();
    setUser(data.user);
    setOrgContext(data.orgContext);
  }

  async function register(email: string, password: string, fullName?: string) {
    const data = await apiFetch<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, fullName }),
    });

    resetCsrfToken();
    setUser(data.user);
    setOrgContext(data.orgContext);
  }

  async function logout() {
    await apiFetch<{ ok: boolean }>('/auth/logout', { method: 'POST' });
    resetCsrfToken();
    setUser(null);
    setOrgContext(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, orgContext, loading, login, register, logout, refreshAuth }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside provider');
  return ctx;
}