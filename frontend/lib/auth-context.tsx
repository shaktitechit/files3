'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getMe } from '@/lib/api';

const TOKEN_KEY = 'fm_token';
const EMAIL_KEY = 'fm_email';

type AuthState = {
  token: string | null;
  email: string | null;
  role: 'admin' | 'member' | null;
  userId: string | null;
  tenantId: string | null;
  hydrated: boolean;
};

type AuthContextValue = AuthState & {
  login: (token: string, email: string) => void;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [role, setRole] = useState<'admin' | 'member' | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setToken(localStorage.getItem(TOKEN_KEY));
    setEmail(localStorage.getItem(EMAIL_KEY));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!token) {
      setRole(null);
      setUserId(null);
      setTenantId(null);
      return;
    }
    let cancelled = false;
    getMe(token)
      .then((me) => {
        if (cancelled) return;
        setRole(me.role);
        setUserId(me.userId);
        setTenantId(me.tenantId);
        if (me.email) setEmail(me.email);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (/unauthorized|401/i.test(msg)) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(EMAIL_KEY);
          setToken(null);
          setEmail(null);
        }
        setRole(null);
        setUserId(null);
        setTenantId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const login = useCallback((t: string, em: string) => {
    localStorage.setItem(TOKEN_KEY, t);
    localStorage.setItem(EMAIL_KEY, em);
    setToken(t);
    setEmail(em);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EMAIL_KEY);
    setToken(null);
    setEmail(null);
    setRole(null);
    setUserId(null);
    setTenantId(null);
  }, []);

  const value = useMemo(
    () => ({ token, email, role, userId, tenantId, hydrated, login, logout }),
    [token, email, role, userId, tenantId, hydrated, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
