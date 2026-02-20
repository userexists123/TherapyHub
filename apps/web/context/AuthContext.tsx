'use client';

import { createContext, useContext, useState } from 'react';
import { apiFetch } from '../lib/api';
import { jwtDecode } from 'jwt-decode';

type User = {
  id: string;
  email: string;
};

type TokenPayload = {
  sub: string;
  email: string;
  exp: number;
};

type AuthContextType = {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName?: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    if (typeof window === 'undefined') return null;

    const token = localStorage.getItem('token');
    if (!token) return null;

    try {
      const decoded = jwtDecode<TokenPayload>(token);

      if (decoded.exp * 1000 < Date.now()) {
        localStorage.clear();
        return null;
      }

      return {
        id: decoded.sub,
        email: decoded.email,
      };
    } catch {
      localStorage.clear();
      return null;
    }
  });

  async function login(email: string, password: string) {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    const token = data.token;
    localStorage.setItem('token', token);

    const decoded = jwtDecode<TokenPayload>(token);

    setUser({
      id: decoded.sub,
      email: decoded.email,
    });
  }

  async function register(email: string, password: string, fullName?: string) {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, fullName }),
    });

    setUser({
      id: data.id,
      email: data.email,
    });
  }

  function logout() {
    localStorage.clear();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside provider');
  return ctx;
}
