'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { resetCsrfToken } from '@/lib/csrf';

type User = {
  id: string;
  email: string;
};

type AuthContextType = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName?: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // 🔴 On app boot, ask backend if session exists
  useEffect(() => {
    async function bootstrap() {
      try {
        const data = await apiFetch('/auth/me');
        setUser(data.user);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    bootstrap();
  }, []);

  async function login(email: string, password: string) {
    await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    resetCsrfToken();

    // After login, fetch current user
    const data = await apiFetch('/auth/me');
    setUser(data.user);
  }

  async function register(email: string, password: string, fullName?: string) {
    await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, fullName }),
    });

    resetCsrfToken()

    const data = await apiFetch('/auth/me');
    setUser(data.user);
  }

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' });
    resetCsrfToken();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside provider');
  return ctx;
}
